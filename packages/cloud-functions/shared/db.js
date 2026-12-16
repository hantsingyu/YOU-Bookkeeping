/**
 * 云数据库访问封装 —— 注入公共字段、软删除、事务
 * 所有集合写入统一带 userId / createdAt / updatedAt / deleted。
 */
const { db, cmd } = require('./context')
const { COLLECTIONS, MODULES, RETAIN_DAYS, DAY_MS } = require('./constants')

/** 写入前注入审计字段 */
function withCreateFields(data, uid) {
  const now = Date.now()
  return Object.assign({}, data, {
    userId: uid,
    createdAt: now,
    updatedAt: now,
    deleted: false
  })
}

/** 更新前注入 updatedAt */
function withUpdateFields(data) {
  return Object.assign({}, data, { updatedAt: Date.now() })
}

/**
 * 软删除：标记 deleted + 写入回收站快照。
 * @param {object} [tx] 事务对象，传入则两步都在事务内（回滚时一起撤销）
 * @param {string} [relatedImpact] 关联影响说明（如「连带 3 条流水」）
 */
async function softDelete(collectionName, id, snapshotDoc, uid, moduleKey, relatedImpact, tx) {
  const store = tx || db()
  await store.collection(collectionName).doc(id).update({
    data: withUpdateFields({ deleted: true })
  })
  const now = Date.now()
  const item = Object.assign({}, snapshotDoc, {
    _id: undefined,
    userId: uid,
    module: moduleKey,
    originalId: id,
    snapshot: JSON.stringify(snapshotDoc),
    summary: snapshotDoc.name || snapshotDoc.note || id,
    deletedAt: now,
    expiresAt: now + RETAIN_DAYS * DAY_MS,
    deleteSource: 'manual',
    relatedImpact: relatedImpact || undefined,
    restoreState: 'pending',
    createdAt: snapshotDoc.createdAt || now,
    updatedAt: now,
    deleted: true
  })
  delete item._id
  await store.collection(COLLECTIONS.RECYCLE_BIN).add({ data: item })
  return item
}

/**
 * 事务封装。微信云数据库事务：transaction = await db.startTransaction()
 * 回调内用 transaction.collection(...)，成功 commit，异常 rollback。
 */
async function withTransaction(handler) {
  const transaction = await db().startTransaction()
  try {
    const result = await handler(transaction)
    await transaction.commit()
    return result
  } catch (err) {
    await transaction.rollback()
    throw err
  }
}

/** 分页参数归一化 */
function normalizePaging(query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

module.exports = {
  COLLECTIONS,
  MODULES,
  RETAIN_DAYS,
  DAY_MS,
  db,
  cmd,
  withCreateFields,
  withUpdateFields,
  softDelete,
  withTransaction,
  normalizePaging
}
