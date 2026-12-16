/**
 * 云函数 account —— 账户管理（T2 / PRD 2.2）
 * 功能：增删改查、排序、隐藏、余额调整（生成调整流水）、软删除进回收站。
 * 余额调整通过「生成一条 income/expense 调整流水 + 重算」实现，保证流水与余额永远对账。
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
  withCreateFields,
  withUpdateFields,
  softDelete,
  normalizePaging,
  COLLECTIONS,
  MODULES,
  DEFAULT_CURRENCY,
  money,
  isValidAmount,
  refreshAccountBalance
} = require('../shared')

/** 连通性探测：不访问数据库，用于区分“云函数未部署”和“数据读取失败” */
async function ping(event, uid) {
  return ok({ uid, env: process.env.SCF_NAMESPACE || '', time: Date.now() })
}

/** 数据库集合尚未创建时，count/get 会抛错；此时按空列表返回，避免误判为云未连接 */
function isCollectionMissing(err) {
  const code = err && (err.errCode || err.code)
  const msg = String((err && (err.errMsg || err.message)) || '')
  return code === -502005 || /collection not exists|not exist|集合不存在|collection .* not found/i.test(msg)
}

/** 查询账户列表（按 order 升序，默认含隐藏项由前端过滤） */
async function list(event, uid) {
  const { page, pageSize, offset } = normalizePaging(event)
  const where = { userId: uid, deleted: false }
  if (event.includeHidden === false) where.hidden = false
  let total = 0
  let items = []
  try {
    const collection = db().collection(COLLECTIONS.ACCOUNTS)
    total = (await collection.where(where).count()).total
    const res = await collection
      .where(where)
      .orderBy('order', 'asc')
      .skip(offset)
      .limit(pageSize)
      .get()
    items = res.data
  } catch (err) {
    if (!isCollectionMissing(err)) throw err
  }
  return ok({ items, total, page, pageSize })
}

/** 新建账户：自动补位 order、期初余额与当前余额一致 */
async function create(event, uid) {
  const data = event.data || {}
  requireParams(data, ['name', 'type'])
  const balance = data.balance || '0'
  if (!isValidAmount(balance)) return fail(ERROR_CODE.PARAM_INVALID, '余额格式不正确')
  const now = Date.now()
  const count = (await db().collection(COLLECTIONS.ACCOUNTS).where({ userId: uid, deleted: false }).count()).total
  const doc = withCreateFields(
    Object.assign({}, data, {
      balance,
      openingBalance: balance,
      currency: data.currency || DEFAULT_CURRENCY,
      hidden: false,
      order: typeof data.order === 'number' ? data.order : count
    }),
    uid
  )
  const res = await db().collection(COLLECTIONS.ACCOUNTS).add({ data: doc })
  return ok(Object.assign({ _id: res._id }, doc))
}

/** 更新账户：仅允许改名称/类型/币种/隐藏/排序，余额调整走 adjustBalance */
async function update(event, uid) {
  requireParams(event, ['id'])
  const allowed = ['name', 'type', 'currency', 'hidden', 'order']
  const patch = {}
  for (const key of allowed) {
    if (event.data && event.data[key] !== undefined) patch[key] = event.data[key]
  }
  if (event.data && event.data.name !== undefined && !event.data.name) {
    return fail(ERROR_CODE.PARAM_INVALID, '账户名称不能为空')
  }
  await db()
    .collection(COLLECTIONS.ACCOUNTS)
    .where({ _id: event.id, userId: uid })
    .update({ data: withUpdateFields(patch) })
  return ok({ id: event.id })
}

/** 删除账户：软删除进回收站，并记录关联流水数（供级联还原提示） */
async function remove(event, uid) {
  requireParams(event, ['id'])
  const found = await db().collection(COLLECTIONS.ACCOUNTS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid) {
    return fail(ERROR_CODE.NOT_FOUND, '账户不存在')
  }
  const linked = (await db()
    .collection(COLLECTIONS.BILLS)
    .where({ userId: uid, accountId: event.id, deleted: false })
    .count()).total
  await withTransaction(async (tx) => {
    await softDelete(
      COLLECTIONS.ACCOUNTS,
      event.id,
      found.data,
      uid,
      MODULES.ACCOUNT,
      linked ? `连带 ${linked} 条流水` : undefined,
      tx
    )
  })
  return ok({ id: event.id, linkedBills: linked })
}

/**
 * 余额调整：生成一条调整流水（收入/支出）+ 重算余额。
 * amount 为差额，正数=增加，负数=减少；不允许直接改账户 balance 字段。
 */
async function adjustBalance(event, uid) {
  requireParams(event, ['id', 'amount'])
  const raw = Number(event.amount)
  if (!Number.isFinite(raw) || raw === 0) return fail(ERROR_CODE.PARAM_INVALID, '调整金额必须为非零数字')
  const account = await db().collection(COLLECTIONS.ACCOUNTS).doc(event.id).get()
  if (!account.data || account.data.userId !== uid) {
    return fail(ERROR_CODE.NOT_FOUND, '账户不存在')
  }
  const isIncome = raw > 0
  const amount = money.add(Math.abs(raw).toFixed(2), '0')
  const now = Date.now()
  const billDoc = withCreateFields(
    {
      amount,
      type: isIncome ? 'income' : 'expense',
      accountId: event.id,
      // 调整流水使用系统分类占位，T3 分类模块就绪后指向固定「余额调整」分类
      categoryId: isIncome ? 'SYS_ADJUST_IN' : 'SYS_ADJUST_OUT',
      happenedAt: now,
      note: event.note || '余额调整',
      source: 'system'
    },
    uid
  )
  await withTransaction(async (tx) => {
    await tx.collection(COLLECTIONS.BILLS).add({ data: billDoc })
    await refreshAccountBalance(tx, uid, event.id)
  })
  const updated = await db().collection(COLLECTIONS.ACCOUNTS).doc(event.id).get()
  return ok({ account: updated.data, adjustment: billDoc })
}

exports.main = wrap(async (event) => {
  const uid = requireUid(event)
  switch (event.action) {
    case 'ping':
      return ping(event, uid)
    case 'list':
      return list(event, uid)
    case 'create':
      return create(event, uid)
    case 'update':
      return update(event, uid)
    case 'remove':
      return remove(event, uid)
    case 'adjustBalance':
      return adjustBalance(event, uid)
    default:
      return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
