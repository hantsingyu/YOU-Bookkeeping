/**
 * 云函数 category —— 分类管理（T3 / PRD 2.3）
 * 功能：系统默认分类落库、自定义增删改、排序、启用/停用、防关联删除进回收站。
 *
 * ID 约定：系统默认分类的 _id 以 uid 命名空间前缀 + 原始 SYS_E_001 形式存储，
 * 避免不同用户在同一集合里的 _id 冲突；原始系统 ID 保存在 sysId 字段。
 * 自定义分类由云数据库自动生成 _id。父子关系在落库时同步重映射。
 */
const {
  ok,
  fail,
  ERROR_CODE,
  requireUid,
  requireParams,
  wrap,
  db,
  cmd,
  withTransaction,
  withCreateFields,
  withUpdateFields,
  softDelete,
  COLLECTIONS,
  MODULES,
  constants
} = require('../shared')

const { DEFAULT_CATEGORIES } = constants

/** 数据库集合尚未创建时按空处理，避免误判为云未连接 */
function isCollectionMissing(err) {
  const code = err && (err.errCode || err.code)
  const msg = String((err && (err.errMsg || err.message)) || '')
  return code === -502005 || /collection not exists|not exist|集合不存在|collection .* not found/i.test(msg)
}

/** 由 uid 生成安全、确定性的命名空间前缀 */
function scopeKey(uid) {
  return String(uid).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 32)
}

/** 系统分类在本用户下的实际 _id */
function scopedId(uid, sysId) {
  return `${scopeKey(uid)}__${sysId}`
}

/** 取当前用户的全部分类（未删除） */
async function allForUser(uid) {
  try {
    const res = await db()
      .collection(COLLECTIONS.CATEGORIES)
      .where({ userId: uid, deleted: false })
      .orderBy('order', 'asc')
      .limit(500)
      .get()
    return res.data
  } catch (err) {
    if (isCollectionMissing(err)) return []
    throw err
  }
}

/** 首次使用：把系统默认分类复制进当前用户空间（幂等） */
async function ensureDefaults(uid) {
  const existing = await allForUser(uid)
  if (existing.length > 0) return { items: existing, created: 0 }

  const now = Date.now()
  const docs = DEFAULT_CATEGORIES.map((cat) => {
    const sysId = cat._id
    return withCreateFields(
      {
        _id: scopedId(uid, sysId),
        sysId,
        name: cat.name,
        type: cat.type,
        parentId: cat.parentId ? scopedId(uid, cat.parentId) : null,
        order: cat.order,
        enabled: true,
        system: true
      },
      uid
    )
  })

  // 逐条写入（首次约 90 条，分批串行避免并发限制）
  for (const doc of docs) {
    await db().collection(COLLECTIONS.CATEGORIES).add({ data: doc })
  }
  return { items: docs, created: docs.length }
}

/** 列表：确保默认已初始化，可按 type 过滤，返回扁平数组（前端构建树） */
async function list(event, uid) {
  const { items } = await ensureDefaults(uid)
  const filtered = event.type ? items.filter((c) => c.type === event.type) : items
  return ok(filtered)
}

/** 显式初始化（幂等），返回实际新建条数 */
async function initDefaults(event, uid) {
  const { created } = await ensureDefaults(uid)
  return ok(created)
}

/** 新增自定义分类 */
async function create(event, uid) {
  const data = event.data || {}
  requireParams(data, ['name', 'type'])
  if (data.type !== 'expense' && data.type !== 'income') {
    return fail(ERROR_CODE.PARAM_INVALID, '分类类型不合法')
  }
  const name = String(data.name).trim()
  if (!name) return fail(ERROR_CODE.PARAM_INVALID, '分类名称不能为空')

  await ensureDefaults(uid)
  const siblings = await allForUser(uid)
  const parentId = data.parentId || null
  const order =
    typeof data.order === 'number'
      ? data.order
      : siblings.filter((c) => c.parentId === parentId).length

  // 父级须存在且同类型
  if (parentId) {
    const parent = siblings.find((c) => c._id === parentId)
    if (!parent || parent.parentId !== null || parent.type !== data.type) {
      return fail(ERROR_CODE.PARAM_INVALID, '父级分类不存在或类型不匹配')
    }
  }

  const doc = withCreateFields(
    {
      name,
      type: data.type,
      parentId,
      order,
      enabled: data.enabled !== false,
      system: false
    },
    uid
  )
  const res = await db().collection(COLLECTIONS.CATEGORIES).add({ data: doc })
  return ok(Object.assign({ _id: res._id }, doc))
}

/** 更新：仅名称/启用/排序/父级，系统分类同样可改名与启停 */
async function update(event, uid) {
  requireParams(event, ['id'])
  const patch = {}
  const d = event.data || {}
  if (d.name !== undefined) {
    const name = String(d.name).trim()
    if (!name) return fail(ERROR_CODE.PARAM_INVALID, '分类名称不能为空')
    patch.name = name
  }
  if (d.enabled !== undefined) patch.enabled = !!d.enabled
  if (typeof d.order === 'number') patch.order = d.order
  if (d.parentId !== undefined) patch.parentId = d.parentId || null

  if (Object.keys(patch).length === 0) return fail(ERROR_CODE.PARAM_INVALID, '没有可更新的字段')

  const found = await db().collection(COLLECTIONS.CATEGORIES).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '分类不存在')
  }
  await db()
    .collection(COLLECTIONS.CATEGORIES)
    .doc(event.id)
    .update({ data: withUpdateFields(patch) })
  return ok({ id: event.id })
}

/** 批量排序：接收 [{id, order}]，事务内更新 */
async function reorder(event, uid) {
  const items = event.items
  if (!Array.isArray(items) || items.length === 0) {
    return fail(ERROR_CODE.PARAM_INVALID, '排序内容为空')
  }
  await withTransaction(async (tx) => {
    for (const it of items) {
      if (!it || !it.id || typeof it.order !== 'number') continue
      await tx
        .collection(COLLECTIONS.CATEGORIES)
        .where({ _id: it.id, userId: uid })
        .update({ data: withUpdateFields({ order: it.order }) })
    }
  })
  return ok({ updated: items.length })
}

/** 取某分类及其所有后代的 _id（父级删除需连带子级） */
function collectIdsWithChildren(all, rootId) {
  const ids = [rootId]
  let changed = true
  while (changed) {
    changed = false
    for (const c of all) {
      if (c.parentId && ids.indexOf(c.parentId) >= 0 && ids.indexOf(c._id) < 0) {
        ids.push(c._id)
        changed = true
      }
    }
  }
  return ids
}

/**
 * 删除：先查关联流水（含子分类），有关联则拒绝并提示迁移；
 * 无关联则软删除该分类及其子分类进回收站（事务内）。
 */
async function remove(event, uid) {
  requireParams(event, ['id'])
  const all = await allForUser(uid)
  const target = all.find((c) => c._id === event.id)
  if (!target) return fail(ERROR_CODE.NOT_FOUND, '分类不存在')

  const ids = collectIdsWithChildren(all, event.id)
  // 兼容两种 categoryId 形态：本模块落库后的命名空间 ID（uid__SYS_E_001），
  // 以及记账页直接写入的原始系统 ID（SYS_E_001）。两者都算作关联引用。
  const matchIds = ids.slice()
  for (const id of ids) {
    const doc = all.find((c) => c._id === id)
    if (doc && doc.sysId && matchIds.indexOf(doc.sysId) < 0) matchIds.push(doc.sysId)
  }
  const _ = cmd()
  let linked = 0
  try {
    linked = (
      await db()
        .collection(COLLECTIONS.BILLS)
        .where({ userId: uid, deleted: false, categoryId: _.in(matchIds) })
        .count()
    ).total
  } catch (err) {
    if (!isCollectionMissing(err)) throw err
  }
  if (linked > 0) {
    return fail(
      ERROR_CODE.CONFLICT,
      `该分类已被 ${linked} 条流水使用，请先迁移流水再删除`
    )
  }

  await withTransaction(async (tx) => {
    for (const id of ids) {
      const doc = all.find((c) => c._id === id)
      if (!doc) continue
      await softDelete(
        COLLECTIONS.CATEGORIES,
        id,
        doc,
        uid,
        MODULES.CATEGORY,
        ids.length > 1 ? `连带 ${ids.length - 1} 个子分类` : undefined,
        tx
      )
    }
  })
  return ok({ id: event.id, deletedIds: ids })
}

exports.main = wrap(async (event) => {
  const uid = requireUid(event)
  switch (event.action) {
    case 'list':
      return list(event, uid)
    case 'initDefaults':
      return initDefaults(event, uid)
    case 'create':
      return create(event, uid)
    case 'update':
      return update(event, uid)
    case 'reorder':
      return reorder(event, uid)
    case 'remove':
      return remove(event, uid)
    default:
      return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
