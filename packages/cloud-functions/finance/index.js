/**
 * 云函数 finance —— 理财保险中心（PRD 2.9）
 * 统一管理：理财产品/保单 + 类别/险种（默认种子+自定义）+ 持仓更新历史 + 收益测算。
 * 约定：理财与保险共用一张 products 表（kind 区分），类别共用一张 categories 表（scope 区分）。
 * 联动：买入/缴费/赎回转流水；一切删除走回收站（软删除）。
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
  DEFAULT_CURRENCY,
  constants,
  money,
  finance,
  refreshAccountBalance
} = require('../shared')

const { DEFAULT_FINANCE_CATEGORIES, DEFAULT_INSURANCE_TYPES } = constants

/** 集合未创建时按空处理，避免误判云未连接 */
function isCollectionMissing(err) {
  const code = err && (err.errCode || err.code)
  const msg = String((err && (err.errMsg || err.message)) || '')
  return code === -502005 || /collection not exists|not exist|集合不存在|collection .* not found/i.test(msg)
}

function scopeKey(uid) {
  return String(uid).replace(/[^A-Za-z0-9_]/g, '_').slice(0, 32)
}
function seededId(uid, prefix, idx) {
  return `${scopeKey(uid)}__${prefix}_${String(idx + 1).padStart(3, '0')}`
}

/** ==================== 类别 / 险种 ==================== */

async function allCategories(uid, scope) {
  try {
    const where = { userId: uid, deleted: false }
    if (scope) where.scope = scope
    const res = await db()
      .collection(COLLECTIONS.FINANCE_CATEGORIES)
      .where(where)
      .orderBy('order', 'asc')
      .limit(500)
      .get()
    return res.data
  } catch (err) {
    if (isCollectionMissing(err)) return []
    throw err
  }
}

/** 首次使用写入两类默认种子（幂等：任一类别已存在则跳过对应 scope） */
async function ensureDefaults(uid) {
  let created = 0
  const now = Date.now()
  const seeds = [
    { scope: 'finance', prefix: 'SYS_FIN', names: DEFAULT_FINANCE_CATEGORIES },
    { scope: 'insurance', prefix: 'SYS_INS', names: DEFAULT_INSURANCE_TYPES }
  ]
  for (const seed of seeds) {
    const existing = await allCategories(uid, seed.scope)
    if (existing.length > 0) continue
    for (let i = 0; i < seed.names.length; i++) {
      const sysId = `${seed.prefix}_${String(i + 1).padStart(3, '0')}`
      const doc = withCreateFields(
        {
          _id: seededId(uid, seed.prefix, i),
          sysId,
          name: seed.names[i],
          scope: seed.scope,
          order: i,
          enabled: true,
          system: true
        },
        uid
      )
      await db().collection(COLLECTIONS.FINANCE_CATEGORIES).add({ data: doc })
      created++
    }
  }
  return { created }
}

async function categoryList(event, uid) {
  let ensured = false
  let items = await allCategories(uid, event.scope)
  if (items.length === 0) {
    await ensureDefaults(uid)
    items = await allCategories(uid, event.scope)
    ensured = true
  }
  return ok({ items, initialized: ensured })
}

async function initDefaults(event, uid) {
  const res = await ensureDefaults(uid)
  return ok(res)
}

async function categoryCreate(event, uid) {
  const data = event.data || {}
  requireParams(data, ['name', 'scope'])
  const name = String(data.name).trim()
  if (!name) return fail(ERROR_CODE.PARAM_INVALID, '类别名称不能为空')
  if (data.scope !== 'finance' && data.scope !== 'insurance') {
    return fail(ERROR_CODE.PARAM_INVALID, '类别 scope 不合法')
  }
  const siblings = await allCategories(uid, data.scope)
  const doc = withCreateFields(
    {
      name,
      scope: data.scope,
      order: typeof data.order === 'number' ? data.order : siblings.length,
      enabled: data.enabled !== false,
      system: false
    },
    uid
  )
  const res = await db().collection(COLLECTIONS.FINANCE_CATEGORIES).add({ data: doc })
  return ok(Object.assign({ _id: res._id }, doc))
}

async function categoryUpdate(event, uid) {
  requireParams(event, ['id'])
  const d = event.data || {}
  const patch = {}
  if (d.name !== undefined) {
    const name = String(d.name).trim()
    if (!name) return fail(ERROR_CODE.PARAM_INVALID, '类别名称不能为空')
    patch.name = name
  }
  if (d.enabled !== undefined) patch.enabled = !!d.enabled
  if (typeof d.order === 'number') patch.order = d.order
  if (Object.keys(patch).length === 0) return fail(ERROR_CODE.PARAM_INVALID, '没有可更新的字段')
  const found = await db().collection(COLLECTIONS.FINANCE_CATEGORIES).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '类别不存在')
  }
  await db()
    .collection(COLLECTIONS.FINANCE_CATEGORIES)
    .doc(event.id)
    .update({ data: withUpdateFields(patch) })
  return ok({ id: event.id })
}

async function categoryReorder(event, uid) {
  const items = event.items
  if (!Array.isArray(items) || items.length === 0) {
    return fail(ERROR_CODE.PARAM_INVALID, '排序内容为空')
  }
  await withTransaction(async (tx) => {
    for (const it of items) {
      if (!it || !it.id || typeof it.order !== 'number') continue
      await tx
        .collection(COLLECTIONS.FINANCE_CATEGORIES)
        .where({ _id: it.id, userId: uid })
        .update({ data: withUpdateFields({ order: it.order }) })
    }
  })
  return ok({ updated: items.length })
}

/** 删除类别：有产品引用则拒绝迁移；否则软删除进回收站 */
async function categoryRemove(event, uid) {
  requireParams(event, ['id'])
  const found = await db().collection(COLLECTIONS.FINANCE_CATEGORIES).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '类别不存在')
  }
  const matchIds = [found.data._id]
  if (found.data.sysId) matchIds.push(found.data.sysId)
  const _ = cmd()
  let linked = 0
  try {
    linked = (
      await db()
        .collection(COLLECTIONS.FINANCE_PRODUCTS)
        .where({ userId: uid, deleted: false, categoryId: _.in(matchIds) })
        .count()
    ).total
  } catch (err) {
    if (!isCollectionMissing(err)) throw err
  }
  if (linked > 0) {
    return fail(ERROR_CODE.CONFLICT, `该类别已被 ${linked} 个产品使用，请先迁移产品再删除`)
  }
  await softDelete(
    COLLECTIONS.FINANCE_CATEGORIES,
    event.id,
    found.data,
    uid,
    MODULES.FINANCE_CATEGORY
  )
  return ok({ id: event.id })
}

/** ==================== 产品 / 保单 ==================== */

async function allProducts(uid, kind) {
  try {
    const where = { userId: uid, deleted: false }
    if (kind) where.kind = kind
    const res = await db()
      .collection(COLLECTIONS.FINANCE_PRODUCTS)
      .where(where)
      .orderBy('order', 'desc')
      .limit(500)
      .get()
    return res.data
  } catch (err) {
    if (isCollectionMissing(err)) return []
    throw err
  }
}

async function list(event, uid) {
  const items = await allProducts(uid, event.kind)
  return ok(items)
}

/** 生成一笔流水（买入支出 / 收益到账收入 / 缴费支出），不重算余额由 bill 云函数负责；
 *  这里直接写 bills 集合并置 source='system'、note 标记来源。 */
async function createLinkedBill(tx, uid, product, type, amount, note) {
  if (!amount || Number(amount) === 0 || !product.accountId) return
  const doc = withCreateFields(
    {
      amount: money.add(amount, '0'),
      type, // expense / income
      accountId: product.accountId,
      categoryId: product.categoryId || 'SYS_FIN_DEFAULT',
      happenedAt: Date.now(),
      note: note || `理财保险·${product.name}`,
      source: 'system'
    },
    uid
  )
  await tx.collection(COLLECTIONS.BILLS).add({ data: doc })
  await refreshAccountBalance(tx, uid, product.accountId)
}

async function create(event, uid) {
  const data = event.data || {}
  requireParams(data, ['name', 'kind'])
  if (data.kind !== 'investment' && data.kind !== 'insurance') {
    return fail(ERROR_CODE.PARAM_INVALID, '产品类型不合法')
  }
  const initialAmount = money.add(String(data.initialAmount || '0'), '0')
  const siblings = await allProducts(uid, data.kind)
  const doc = withCreateFields(
    Object.assign({}, data, {
      name: String(data.name).trim(),
      kind: data.kind,
      initialAmount,
      currentAmount: data.currentAmount !== undefined ? money.add(String(data.currentAmount), '0') : initialAmount,
      currency: data.currency || DEFAULT_CURRENCY,
      buyDate: data.buyDate || Date.now(),
      status: data.status || 'holding',
      order: typeof data.order === 'number' ? data.order : siblings.length,
      beneficiaries: Array.isArray(data.beneficiaries) ? data.beneficiaries : [],
      claims: Array.isArray(data.claims) ? data.claims : [],
      attachments: Array.isArray(data.attachments) ? data.attachments : []
    }),
    uid
  )
  await db().collection(COLLECTIONS.FINANCE_PRODUCTS).add({ data: doc })

  // 买入/缴费生成流水：data.createBill=true 且带 accountId
  if (data.createBill && data.accountId) {
    await withTransaction(async (tx) => {
      await createLinkedBill(tx, uid, doc, 'expense', initialAmount, `买入·${doc.name}`)
    })
  }
  return ok(doc)
}

async function update(event, uid) {
  requireParams(event, ['id'])
  const d = event.data || {}
  const found = await db().collection(COLLECTIONS.FINANCE_PRODUCTS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '产品不存在')
  }
  const patch = {}
  const copyKeys = [
    'name', 'categoryId', 'platform', 'currentAmount', 'buyDate', 'status', 'note',
    'annualRate', 'termMonths', 'maturityDate', 'yieldMethod', 'code',
    'insured', 'coverage', 'premium', 'payDay', 'expiryDate',
    'beneficiaries', 'claims', 'attachments', 'accountId'
  ]
  for (const k of copyKeys) if (d[k] !== undefined) patch[k] = d[k]
  if (d.initialAmount !== undefined) patch.initialAmount = money.add(String(d.initialAmount), '0')
  if (Object.keys(patch).length === 0) return fail(ERROR_CODE.PARAM_INVALID, '没有可更新的字段')
  await db()
    .collection(COLLECTIONS.FINANCE_PRODUCTS)
    .doc(event.id)
    .update({ data: withUpdateFields(patch) })
  return ok({ id: event.id })
}

/** 删除产品：软删除进回收站，同时移除其持仓历史（软删） */
async function remove(event, uid) {
  requireParams(event, ['id'])
  const found = await db().collection(COLLECTIONS.FINANCE_PRODUCTS).doc(event.id).get()
  if (!found.data || found.data.userId !== uid || found.data.deleted) {
    return fail(ERROR_CODE.NOT_FOUND, '产品不存在')
  }
  await withTransaction(async (tx) => {
    await softDelete(COLLECTIONS.FINANCE_PRODUCTS, event.id, found.data, uid, MODULES.FINANCE, undefined, tx)
  })
  return ok({ id: event.id })
}

/** 汇总统计（Hero） */
async function summary(event, uid) {
  const kind = event.kind === 'insurance' ? 'insurance' : 'investment'
  const [products, categories] = await Promise.all([
    allProducts(uid, kind),
    allCategories(uid, kind === 'insurance' ? 'insurance' : 'finance')
  ])
  const result = finance.summarize(products, kind, Date.now())
  // 附带类别占比，供保费构成 / 持仓结构
  const byCategory = finance.groupByCategory(
    products,
    categories,
    (p) => (kind === 'insurance' ? p.premium || '0' : p.currentAmount || '0')
  )
  return ok(Object.assign({}, result, { byCategory }))
}

/** ==================== 持仓更新历史 ==================== */

async function updateList(event, uid) {
  requireParams(event, ['productId'])
  try {
    const res = await db()
      .collection(COLLECTIONS.HOLDING_UPDATES)
      .where({ userId: uid, deleted: false, productId: event.productId })
      .orderBy('happenedAt', 'desc')
      .limit(200)
      .get()
    return ok(res.data)
  } catch (err) {
    if (isCollectionMissing(err)) return ok([])
    throw err
  }
}

async function updateAdd(event, uid) {
  const data = event.data || {}
  requireParams(data, ['productId', 'amount'])
  const amount = money.add(String(data.amount), '0')
  const doc = withCreateFields(
    {
      productId: data.productId,
      amount,
      note: data.note || '',
      happenedAt: data.happenedAt || Date.now()
    },
    uid
  )
  await withTransaction(async (tx) => {
    await tx.collection(COLLECTIONS.HOLDING_UPDATES).add({ data: doc })
    await tx
      .collection(COLLECTIONS.FINANCE_PRODUCTS)
      .doc(data.productId)
      .update({ data: withUpdateFields({ currentAmount: amount }) })
  })
  return ok(doc)
}

/** 收益测算（云侧复用内核，端侧也可本地算） */
async function projectYieldAction(event, uid) {
  return ok(
    finance.projectYield(
      String(event.principal || '0'),
      String(event.annualRate || '0'),
      Number(event.years) || 0,
      event.method || 'simple'
    )
  )
}

exports.main = wrap(async (event) => {
  const uid = requireUid(event)
  switch (event.action) {
    case 'initDefaults': return initDefaults(event, uid)
    case 'categoryList': return categoryList(event, uid)
    case 'categoryCreate': return categoryCreate(event, uid)
    case 'categoryUpdate': return categoryUpdate(event, uid)
    case 'categoryReorder': return categoryReorder(event, uid)
    case 'categoryRemove': return categoryRemove(event, uid)
    case 'list': return list(event, uid)
    case 'create': return create(event, uid)
    case 'update': return update(event, uid)
    case 'remove': return remove(event, uid)
    case 'summary': return summary(event, uid)
    case 'updateList': return updateList(event, uid)
    case 'updateAdd': return updateAdd(event, uid)
    case 'projectYield': return projectYieldAction(event, uid)
    default: return fail(ERROR_CODE.PARAM_INVALID, '未知 action')
  }
})
