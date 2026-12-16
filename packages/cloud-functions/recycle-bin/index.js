/**
 * 云函数 recycle-bin —— 回收站（PRD 6 / P1 上线门槛）
 * 一切删除走回收站：业务集合只标记 deleted，完整快照存 recycle_bin。
 * 本函数负责：列出回收项（含剩余天数）、还原（含冲突策略 + 流水余额重算）、
 * 彻底删除、清空。跨模块统一，module → 原集合映射集中在此。
 */
const {
  ok,
  fail,
  ERROR_CODE,
  requireUid,
  requireParams,
  wrap,
  db,
  withTransaction,
  withUpdateFields,
  refreshAccountBalance,
  COLLECTIONS,
  MODULES,
  DAY_MS
} = require('../shared')

/** 回收项 module → 原业务集合；未列出的模块（如票夹暂未建集合）不支持还原 */
const MODULE_COLLECTION = {
  [MODULES.ACCOUNT]: COLLECTIONS.ACCOUNTS,
  [MODULES.CATEGORY]: COLLECTIONS.CATEGORIES,
  [MODULES.BILL]: COLLECTIONS.BILLS,
  [MODULES.BUDGET]: COLLECTIONS.BUDGETS,
  [MODULES.PROJECT]: COLLECTIONS.PROJECTS,
  [MODULES.FINANCE]: COLLECTIONS.FINANCE_PRODUCTS,
  [MODULES.INSURANCE]: COLLECTIONS.FINANCE_PRODUCTS,
  [MODULES.FINANCE_CATEGORY]: COLLECTIONS.FINANCE_CATEGORIES
}

/** 集合尚未创建时按空/不存在处理 */
function isCollectionMissing(err) {
  const code = err && (err.errCode || err.code)
  const msg = String((err && (err.errMsg || err.message)) || '')
  return code === -502005 || /collection not exists|not exist|集合不存在|collection .* not found/i.test(msg)
}

async function getDocSafe(collectionName, id) {
  try {
    const res = await db().collection(collectionName).doc(id).get()
    return res.data || null
  } catch (err) {
    if (isCollectionMissing(err)) return null
    throw err
  }
}

/**
 * 列表：按用户隔离，默认只列未还原项；附加 daysRemaining / expired 派生字段。
 * 支持 module 过滤，按删除时间倒序。
 */
async function list(event, uid) {
  const where = { userId: uid }
  if (event.module) where.module = event.module
  if (!event.includeRestored) where.restoreState = 'pending'
  let rows = []
  try {
    const res = await db()
      .collection(COLLECTIONS.RECYCLE_BIN)
      .where(where)
      .orderBy('deletedAt', 'desc')
      .limit(500)
      .get()
    rows = res.data || []
  } catch (err) {
    if (!isCollectionMissing(err)) throw err
  }
  const now = Date.now()
  const items = rows.map((r) => ({
    ...r,
    daysRemaining: Math.max(0, Math.floor(((r.expiresAt || now) - now) / DAY_MS)),
    expired: now >= (r.expiresAt || 0)
  }))
  return ok(items)
}

/**
 * 还原：从 snapshot 写回原集合并标记回收项为 restored，事务内完成。
 * 冲突策略（原记录已 active）：cancel=拒绝 / overwrite=覆盖 / rename=改名新增。
 * 流水还原后重算涉及账户（含转账两端）余额，与 bill.remove 对称。
 */
async function restore(event, uid) {
  requireParams(event, ['id'])
  const item = await getDocSafe(COLLECTIONS.RECYCLE_BIN, event.id)
  if (!item || item.userId !== uid) {
    return fail(ERROR_CODE.NOT_FOUND, '回收项不存在')
  }
  if (item.restoreState === 'restored') {
    return fail(ERROR_CODE.CONFLICT, '该项已还原')
  }
  const collection = MODULE_COLLECTION[item.module]
  if (!collection) {
    return fail(ERROR_CODE.PARAM_INVALID, '该模块暂不支持还原')
  }

  let snapshot
  try {
    snapshot = typeof item.snapshot === 'string' ? JSON.parse(item.snapshot) : item.snapshot
  } catch (err) {
    return fail(ERROR_CODE.INTERNAL, '快照数据损坏，无法还原')
  }
  if (!snapshot) return fail(ERROR_CODE.INTERNAL, '快照数据为空')

  const strategy = event.strategy || 'cancel'
  if (['overwrite', 'rename', 'cancel'].indexOf(strategy) < 0) {
    return fail(ERROR_CODE.PARAM_INVALID, '还原策略不合法')
  }

  // 冲突须在事务外判定，避免把业务失败当异常回滚成 500
  const existing = await getDocSafe(collection, item.originalId)
  const hasActive = !!(existing && existing.deleted === false)
  if (hasActive && strategy === 'cancel') {
    return fail(ERROR_CODE.CONFLICT, '原记录已存在，请选择覆盖或改名还原')
  }

  const restoreDoc = Object.assign({}, snapshot)
  delete restoreDoc._id
  delete restoreDoc.deletedAt
  delete restoreDoc.expiresAt
  delete restoreDoc.deleteSource
  delete restoreDoc.relatedImpact
  delete restoreDoc.restoreState
  delete restoreDoc.module
  delete restoreDoc.originalId
  delete restoreDoc.snapshot
  delete restoreDoc.summary
  restoreDoc.deleted = false
  restoreDoc.updatedAt = Date.now()

  await withTransaction(async (tx) => {
    if (hasActive && strategy === 'rename') {
      const label = snapshot.name || snapshot.note || snapshot.summary || '记录'
      restoreDoc.name = `${label}（还原）`
      const added = await tx.collection(collection).add({ data: restoreDoc })
      restoreDoc._id = added._id
    } else if (existing) {
      // 软删除的原记录仍在集合里（deleted:true）：原地复活并恢复字段
      await tx.collection(collection).doc(item.originalId).update({ data: restoreDoc })
      restoreDoc._id = item.originalId
    } else {
      // 原记录已被物理清除：按原 ID 重新插入
      await tx.collection(collection).add({ data: Object.assign({ _id: item.originalId }, restoreDoc) })
      restoreDoc._id = item.originalId
    }

    // 流水还原：重算账户余额（与 bill.remove 对称）
    if (item.module === MODULES.BILL) {
      if (snapshot.accountId) await refreshAccountBalance(tx, uid, snapshot.accountId)
      if (snapshot.type === 'transfer' && snapshot.toAccountId) {
        await refreshAccountBalance(tx, uid, snapshot.toAccountId)
      }
    }

    await tx
      .collection(COLLECTIONS.RECYCLE_BIN)
      .doc(event.id)
      .update({ data: withUpdateFields({ restoreState: 'restored' }) })
  })

  return ok({ id: item.originalId, module: item.module, restoredId: restoreDoc._id, strategy })
}

/** 彻底删除：物理移除单条回收项（不可恢复） */
async function purge(event, uid) {
  requireParams(event, ['id'])
  const item = await getDocSafe(COLLECTIONS.RECYCLE_BIN, event.id)
  if (!item || item.userId !== uid) {
    return fail(ERROR_CODE.NOT_FOUND, '回收项不存在')
  }
  await db().collection(COLLECTIONS.RECYCLE_BIN).doc(event.id).remove()
  return ok({ id: event.id })
}

/** 清空回收站：物理移除当前用户全部回收项 */
async function empty(event, uid) {
  let removed = 0
  try {
    const res = await db()
      .collection(COLLECTIONS.RECYCLE_BIN)
      .where({ userId: uid })
      .remove()
    removed = (res && res.stats && res.stats.removed) || 0
  } catch (err) {
    if (!isCollectionMissing(err)) throw err
  }
  return ok({ removed })
}

exports.main = wrap(async (event) => {
  const uid = requireUid(event)
  switch (event.action) {
    case 'list':
      return list(event, uid)
    case 'restore':
      return restore(event, uid)
    case 'purge':
      return purge(event, uid)
    case 'empty':
      return empty(event, uid)
    default:
      return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
