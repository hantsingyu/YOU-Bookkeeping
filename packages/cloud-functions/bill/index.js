/**
 * 云函数 bill —— 流水增删改查
 * 记账主链路：写入 → 余额重算 → 回收站软删除，均在事务内完成。
 * 余额重算复用 shared/refreshAccountBalance（与 account 云函数同源）。
 */
const {
  ok,
  fail,
  ERROR_CODE,
  requireUid,
  wrap,
  db,
  cmd,
  withTransaction,
  withCreateFields,
  withUpdateFields,
  softDelete,
  normalizePaging,
  COLLECTIONS,
  MODULES,
  money,
  refreshAccountBalance
} = require('../shared')

/** 查询流水列表（按用户隔离、默认排除软删除） */
async function list(event, uid) {
  const { page, pageSize, offset } = normalizePaging(event)
  const where = { userId: uid, deleted: false }
  if (event.accountId) where.accountId = event.accountId
  if (event.categoryId) where.categoryId = event.categoryId
  if (event.from || event.to) {
    const _ = cmd()
    if (event.from && event.to) where.happenedAt = _.gte(event.from).and(_.lte(event.to))
    else if (event.from) where.happenedAt = _.gte(event.from)
    else where.happenedAt = _.lte(event.to)
  }
  const collection = db().collection(COLLECTIONS.BILLS)
  const total = (await collection.where(where).count()).total
  const items = await collection
    .where(where)
    .orderBy('happenedAt', 'desc')
    .skip(offset)
    .limit(pageSize)
    .get()
  return ok({ items: items.data, total, page, pageSize })
}

/** 新建流水：事务内写入 + 重算账户余额 */
async function create(event, uid) {
  requireUid(event)
  const data = event.data || {}
  if (!data.accountId || !data.categoryId || !data.amount || !data.type) {
    return fail(ERROR_CODE.PARAM_INVALID, '缺少账户/分类/金额/类型')
  }
  const doc = withCreateFields(
    Object.assign({}, data, {
      type: data.type,
      amount: money.add(data.amount, '0'),
      happenedAt: data.happenedAt || Date.now(),
      source: data.source || 'manual'
    }),
    uid
  )
  await withTransaction(async (tx) => {
    await tx.collection(COLLECTIONS.BILLS).add({ data: doc })
    await refreshAccountBalance(tx, uid, data.accountId)
    if (data.type === 'transfer' && data.toAccountId) {
      await refreshAccountBalance(tx, uid, data.toAccountId)
    }
  })
  return ok(doc)
}

/** 更新流水：事务内改记录 + 重算涉及的账户（含转账两端） */
async function update(event, uid) {
  const { id, data = {} } = event
  if (!id) return fail(ERROR_CODE.PARAM_INVALID, '缺少流水 id')
  const old = await db().collection(COLLECTIONS.BILLS).doc(id).get()
  if (!old.data || old.data.userId !== uid) {
    return fail(ERROR_CODE.NOT_FOUND, '流水不存在')
  }
  await withTransaction(async (tx) => {
    await tx.collection(COLLECTIONS.BILLS).doc(id).update({ data: withUpdateFields(data) })
    const accounts = new Set([old.data.accountId, data.accountId])
    if (old.data.type === 'transfer' && old.data.toAccountId) accounts.add(old.data.toAccountId)
    if (data.type === 'transfer' && data.toAccountId) accounts.add(data.toAccountId)
    for (const accId of accounts) {
      if (accId) await refreshAccountBalance(tx, uid, accId)
    }
  })
  return ok({ id })
}

/** 删除流水：软删除进回收站 + 重算余额（事务内） */
async function remove(event, uid) {
  const { id } = event
  if (!id) return fail(ERROR_CODE.PARAM_INVALID, '缺少流水 id')
  const found = await db().collection(COLLECTIONS.BILLS).doc(id).get()
  if (!found.data || found.data.userId !== uid) {
    return fail(ERROR_CODE.NOT_FOUND, '流水不存在')
  }
  await withTransaction(async (tx) => {
    await softDelete(COLLECTIONS.BILLS, id, found.data, uid, MODULES.BILL, undefined, tx)
    await refreshAccountBalance(tx, uid, found.data.accountId)
    if (found.data.type === 'transfer' && found.data.toAccountId) {
      await refreshAccountBalance(tx, uid, found.data.toAccountId)
    }
  })
  return ok({ id })
}

exports.main = wrap(async (event) => {
  const uid = requireUid(event)
  switch (event.action) {
    case 'list':
      return list(event, uid)
    case 'create':
      return create(event, uid)
    case 'update':
      return update(event, uid)
    case 'remove':
      return remove(event, uid)
    default:
      return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
