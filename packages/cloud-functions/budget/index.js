/**
 * 云函数 budget —— 预算管理（PRD 2.6）
 * 功能：预算增删改、流水驱动的进度追踪、超支预警、周期自动续期、软删除进回收站。
 *
 * 列表时按每条预算的分类/项目限定与周期窗口，实时聚合 expense 流水算出
 * used / remaining / percent；云集合缺失时按空处理，不误判为云未连接。
 */
const {
  ok,
  fail,
  ERROR_CODE,
  requireUid,
  requireParams,
  isValidAmount,
  wrap,
  db,
  cmd,
  withCreateFields,
  withUpdateFields,
  softDelete,
  COLLECTIONS,
  MODULES,
  money
} = require('../shared')

const { add, subtract, divide, multiply, isGreater } = money

/** 集合尚未创建时按空处理 */
function isCollectionMissing(err) {
  const code = err && (err.errCode || err.code)
  const msg = String((err && (err.errMsg || err.message)) || '')
  return code === -502005 || /collection not exists|not exist|集合不存在|collection .* not found/i.test(msg)
}

async function querySafe(collectionName, where) {
  try {
    const res = await db().collection(collectionName).where(where).limit(1000).get()
    return res.data || []
  } catch (err) {
    if (isCollectionMissing(err)) return []
    throw err
  }
}

/** 取某预算周期内的支出流水，按分类/项目限定过滤 */
async function usedBills(uid, budget) {
  const _ = cmd()
  const where = {
    userId: uid,
    deleted: false,
    type: 'expense',
    happenedAt: _.gte(budget.startDate).and(_.lte(budget.endDate))
  }
  if (budget.categoryId) where.categoryId = budget.categoryId
  if (budget.projectId) where.projectId = budget.projectId
  return querySafe(COLLECTIONS.BILLS, where)
}

/** 计算派生字段：used / remaining / percent */
async function withProgress(uid, budget) {
  const bills = await usedBills(uid, budget)
  let used = '0'
  for (const b of bills) used = add(used, b.amount || '0')
  const remaining = subtract(budget.amount, used)
  let percent = 0
  if (isGreater(budget.amount, '0')) {
    percent = Math.round(Number(multiply(divide(used, budget.amount), '100')))
  }
  return Object.assign({}, budget, { used, remaining, percent })
}

/** 周期窗口：由类型与基准时间推导 startDate / endDate */
function periodWindow(period, base, customStart, customEnd) {
  const d = new Date(base)
  if (period === 'custom') {
    return {
      startDate: Number(customStart) || d.getTime(),
      endDate: Number(customEnd) || d.getTime()
    }
  }
  if (period === 'year') {
    return {
      startDate: new Date(d.getFullYear(), 0, 1).getTime(),
      endDate: new Date(d.getFullYear(), 11, 31, 23, 59, 59, 999).getTime()
    }
  }
  // 默认月
  return {
    startDate: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    endDate: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999).getTime()
  }
}

/** 列表：实时聚合流水进度 */
async function list(event, uid) {
  const budgets = await querySafe(COLLECTIONS.BUDGETS, { userId: uid, deleted: false })
  budgets.sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt - b.createdAt)
  const withProgressList = []
  for (const b of budgets) withProgressList.push(await withProgress(uid, b))
  return ok(withProgressList)
}

/** 新增预算 */
async function create(event, uid) {
  const data = event.data || {}
  requireParams(data, ['name', 'amount'])
  const name = String(data.name).trim()
  if (!name) return fail(ERROR_CODE.PARAM_INVALID, '预算名称不能为空')
  if (!isValidAmount(data.amount)) return fail(ERROR_CODE.VALIDATION_FAILED, '预算金额不合法')

  const period = data.period || 'month'
  if (['month', 'year', 'custom'].indexOf(period) < 0) {
    return fail(ERROR_CODE.PARAM_INVALID, '周期类型不合法')
  }
  const now = Date.now()
  const window = periodWindow(period, now, data.startDate, data.endDate)
  const peers = await querySafe(COLLECTIONS.BUDGETS, { userId: uid, deleted: false })

  const doc = withCreateFields(
    {
      name,
      period,
      amount: String(data.amount),
      categoryId: data.categoryId || undefined,
      projectId: data.projectId || undefined,
      warnThreshold: typeof data.warnThreshold === 'number' ? data.warnThreshold : 80,
      startDate: window.startDate,
      endDate: window.endDate,
      order: typeof data.order === 'number' ? data.order : peers.length,
      enabled: data.enabled !== false
    },
    uid
  )
  const res = await db().collection(COLLECTIONS.BUDGETS).add({ data: doc })
  return ok(await withProgress(uid, Object.assign({ _id: res._id }, doc)))
}

/** 更新预算（白名单字段） */
async function update(event, uid) {
  requireParams(event, ['id'])
  const d = event.data || {}
  const patch = {}
  if (d.name !== undefined) {
    const name = String(d.name).trim()
    if (!name) return fail(ERROR_CODE.PARAM_INVALID, '预算名称不能为空')
    patch.name = name
  }
  if (d.amount !== undefined) {
    if (!isValidAmount(d.amount)) return fail(ERROR_CODE.VALIDATION_FAILED, '预算金额不合法')
    patch.amount = String(d.amount)
  }
  if (d.period !== undefined) {
    if (['month', 'year', 'custom'].indexOf(d.period) < 0) {
      return fail(ERROR_CODE.PARAM_INVALID, '周期类型不合法')
    }
    patch.period = d.period
    const window = periodWindow(d.period, Date.now(), d.startDate, d.endDate)
    patch.startDate = window.startDate
    patch.endDate = window.endDate
  }
  if (d.categoryId !== undefined) patch.categoryId = d.categoryId || undefined
  if (d.projectId !== undefined) patch.projectId = d.projectId || undefined
  if (d.warnThreshold !== undefined) patch.warnThreshold = Number(d.warnThreshold) || 80
  if (d.enabled !== undefined) patch.enabled = !!d.enabled
  if (typeof d.order === 'number') patch.order = d.order

  if (Object.keys(patch).length === 0) return fail(ERROR_CODE.PARAM_INVALID, '没有可更新的字段')

  const found = await db().collection(COLLECTIONS.BUDGETS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '预算不存在')
  }
  await db()
    .collection(COLLECTIONS.BUDGETS)
    .doc(event.id)
    .update({ data: withUpdateFields(patch) })
  return ok({ id: event.id })
}

/** 周期自动续期：已结束周期的预算顺延到下一个周期 */
async function renew(event, uid) {
  const budgets = await querySafe(COLLECTIONS.BUDGETS, { userId: uid, deleted: false })
  const now = Date.now()
  let renewed = 0
  for (const b of budgets) {
    if (b.endDate >= now) continue
    const base = b.endDate + 1
    const window = periodWindow(b.period || 'month', base, b.startDate, b.endDate)
    await db()
      .collection(COLLECTIONS.BUDGETS)
      .doc(b._id)
      .update({ data: withUpdateFields({ startDate: window.startDate, endDate: window.endDate }) })
    renewed++
  }
  return ok({ renewed })
}

/** 删除：软删除进回收站 */
async function remove(event, uid) {
  requireParams(event, ['id'])
  const found = await db().collection(COLLECTIONS.BUDGETS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '预算不存在')
  }
  await softDelete(COLLECTIONS.BUDGETS, event.id, found.data, uid, MODULES.BUDGET)
  return ok({ id: event.id })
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
    case 'renew':
      return renew(event, uid)
    case 'remove':
      return remove(event, uid)
    default:
      return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
