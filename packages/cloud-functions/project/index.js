/**
 * 云函数 project —— 项目管理（PRD 2.5）
 * 功能：项目增删改、流水归集（按 projectId 聚合）、进度追踪、归档、软删除进回收站。
 *
 * 列表时按每条项目的 projectId 归集 expense 流水算出 spent / billCount，
 * 并由起止日期与 archived 派生 status；云集合缺失时按空处理。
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

/** 派生状态：归档优先，其次按起止日期与当下比较 */
function deriveStatus(project, now) {
  if (project.archived) return 'archived'
  if (project.startDate > now) return 'upcoming'
  if (project.endDate < now) return 'overdue'
  return 'active'
}

/** 计算派生字段：spent / billCount / status */
async function withProgress(project, now) {
  const bills = await querySafe(COLLECTIONS.BILLS, {
    userId: project.userId,
    deleted: false,
    projectId: project._id
  })
  let spent = '0'
  for (const b of bills) {
    if (b.type === 'expense') spent = add(spent, b.amount || '0')
  }
  return Object.assign({}, project, {
    spent,
    remaining: subtract(project.budget, spent),
    billCount: bills.length,
    status: deriveStatus(project, now)
  })
}

/** 列表：实时归集流水，可按 status 分段过滤（active 含 upcoming/overdue） */
async function list(event, uid) {
  const now = Date.now()
  const projects = await querySafe(COLLECTIONS.PROJECTS, { userId: uid, deleted: false })
  projects.sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt - b.createdAt)
  const enriched = []
  for (const p of projects) enriched.push(await withProgress(p, now))

  const filter = event.status
  let result = enriched
  if (filter === 'active') {
    result = enriched.filter((p) => p.status !== 'archived')
  } else if (filter === 'archived') {
    result = enriched.filter((p) => p.status === 'archived')
  }
  return ok(result)
}

/** 新增项目 */
async function create(event, uid) {
  const data = event.data || {}
  requireParams(data, ['name'])
  const name = String(data.name).trim()
  if (!name) return fail(ERROR_CODE.PARAM_INVALID, '项目名称不能为空')
  const budget = data.budget === undefined || data.budget === '' ? '0' : String(data.budget)
  if (!isValidAmount(budget)) return fail(ERROR_CODE.VALIDATION_FAILED, '项目预算不合法')

  const now = Date.now()
  const startDate = Number(data.startDate) || now
  const endDate = Number(data.endDate) || startDate + 30 * 24 * 3600 * 1000
  const peers = await querySafe(COLLECTIONS.PROJECTS, { userId: uid, deleted: false })

  const doc = withCreateFields(
    {
      name,
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      budget,
      accountIds: Array.isArray(data.accountIds) ? data.accountIds : [],
      archived: false,
      order: typeof data.order === 'number' ? data.order : peers.length
    },
    uid
  )
  const res = await db().collection(COLLECTIONS.PROJECTS).add({ data: doc })
  return ok(await withProgress(Object.assign({ _id: res._id }, doc), now))
}

/** 更新项目（白名单字段） */
async function update(event, uid) {
  requireParams(event, ['id'])
  const d = event.data || {}
  const patch = {}
  if (d.name !== undefined) {
    const name = String(d.name).trim()
    if (!name) return fail(ERROR_CODE.PARAM_INVALID, '项目名称不能为空')
    patch.name = name
  }
  if (d.budget !== undefined) {
    const budget = String(d.budget)
    if (!isValidAmount(budget)) return fail(ERROR_CODE.VALIDATION_FAILED, '项目预算不合法')
    patch.budget = budget
  }
  if (d.startDate !== undefined) patch.startDate = Number(d.startDate)
  if (d.endDate !== undefined) patch.endDate = Number(d.endDate)
  if (Array.isArray(d.accountIds)) patch.accountIds = d.accountIds
  if (typeof d.order === 'number') patch.order = d.order

  if (Object.keys(patch).length === 0) return fail(ERROR_CODE.PARAM_INVALID, '没有可更新的字段')

  const found = await db().collection(COLLECTIONS.PROJECTS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '项目不存在')
  }
  await db()
    .collection(COLLECTIONS.PROJECTS)
    .doc(event.id)
    .update({ data: withUpdateFields(patch) })
  return ok({ id: event.id })
}

/** 归档 / 取消归档 */
async function archive(event, uid) {
  requireParams(event, ['id'])
  const found = await db().collection(COLLECTIONS.PROJECTS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '项目不存在')
  }
  const archived = event.archived === undefined ? true : !!event.archived
  await db()
    .collection(COLLECTIONS.PROJECTS)
    .doc(event.id)
    .update({ data: withUpdateFields({ archived }) })
  return ok(await withProgress(Object.assign({}, found.data, { archived }), Date.now()))
}

/** 删除：软删除进回收站（归集流水不删除，仅失去项目归属展示） */
async function remove(event, uid) {
  requireParams(event, ['id'])
  const found = await db().collection(COLLECTIONS.PROJECTS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '项目不存在')
  }
  await softDelete(COLLECTIONS.PROJECTS, event.id, found.data, uid, MODULES.PROJECT)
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
    case 'archive':
      return archive(event, uid)
    case 'remove':
      return remove(event, uid)
    default:
      return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
