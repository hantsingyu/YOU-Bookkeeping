/**
 * 理财保险演示数据 —— 云未连接时页面回退使用。
 * 与定稿设计稿数据一致；金额一律字符串。
 */
import type { FinanceProduct, FinanceCategory, HoldingUpdate } from '@youzhang/core'

const now = Date.now()
const DAY = 24 * 60 * 60 * 1000

function base(id: string, over: Partial<FinanceProduct>): FinanceProduct {
  return {
    _id: id,
    userId: 'demo',
    createdAt: now,
    updatedAt: now,
    deleted: false,
    kind: 'investment',
    name: '',
    categoryId: '',
    platform: '',
    initialAmount: '0',
    currentAmount: '0',
    buyDate: now,
    status: 'holding',
    order: 0,
    currency: 'CNY',
    ...over
  }
}

/** 理财类别种子（含 _id，便于产品引用） */
export const DEMO_FINANCE_CATEGORIES: FinanceCategory[] = [
  '定期存款', '大额存单', '余额宝', '国债', '银行理财', '基金', '股票', '黄金'
].map((name, i) => ({
  _id: `demo_fin_${i + 1}`,
  userId: 'demo', createdAt: now, updatedAt: now, deleted: false,
  name, scope: 'finance' as const, order: i, enabled: true, system: true,
  sysId: `SYS_FIN_${String(i + 1).padStart(3, '0')}`
}))

/** 险种种子 */
export const DEMO_INSURANCE_TYPES: FinanceCategory[] = [
  '健康险', '意外险', '车险', '寿险', '财产险'
].map((name, i) => ({
  _id: `demo_ins_${i + 1}`,
  userId: 'demo', createdAt: now, updatedAt: now, deleted: false,
  name, scope: 'insurance' as const, order: i, enabled: true, system: true,
  sysId: `SYS_INS_${String(i + 1).padStart(3, '0')}`
}))

/** 理财产品（固定收益型 + 基本信息型） */
export const DEMO_INVESTMENTS: FinanceProduct[] = [
  base('demo_inv_1', {
    name: '3 年期定期存款', categoryId: 'demo_fin_1', platform: '招商银行',
    initialAmount: '50000', currentAmount: '50000', annualRate: '2.85', termMonths: 36,
    maturityDate: now + 300 * DAY, yieldMethod: 'simple', order: 5
  }),
  base('demo_inv_2', {
    name: '大额存单', categoryId: 'demo_fin_2', platform: '工商银行',
    initialAmount: '30000', currentAmount: '30000', annualRate: '3.10', termMonths: 24,
    maturityDate: now + 22 * DAY, yieldMethod: 'simple', order: 4
  }),
  base('demo_inv_3', {
    name: '余额宝', categoryId: 'demo_fin_3', platform: '支付宝',
    initialAmount: '8000', currentAmount: '8642.50', annualRate: '1.75', yieldMethod: 'simple', order: 3
  }),
  base('demo_inv_4', {
    name: '易方达蓝筹精选', categoryId: 'demo_fin_6', platform: '天天基金',
    code: '005827', initialAmount: '20000', currentAmount: '22400', order: 2
  }),
  base('demo_inv_5', {
    name: '贵州茅台', categoryId: 'demo_fin_7', platform: '华泰证券',
    code: '600519', initialAmount: '15000', currentAmount: '14200', order: 1
  }),
  base('demo_inv_6', {
    name: '积存金', categoryId: 'demo_fin_8', platform: '工商银行',
    initialAmount: '10000', currentAmount: '11400', order: 0
  })
]

/** 保单 */
export const DEMO_POLICIES: FinanceProduct[] = [
  base('demo_pol_1', {
    kind: 'insurance', name: '百万医疗险', categoryId: 'demo_ins_1', platform: '平安健康保险',
    initialAmount: '9600', currentAmount: '9600', coverage: '3000000', premium: '9600',
    payDay: '06-15', insured: '本人', expiryDate: now + 3000 * DAY,
    beneficiaries: ['配偶 · 小明', '母亲 · 王女士'], status: 'holding', order: 3,
    claims: [
      { date: now - 90 * DAY, text: '住院治疗，已提交理赔申请，等待审核' },
      { date: now - 72 * DAY, text: '审核通过，理赔款 ¥8,600 已到账' }
    ],
    attachments: [
      { name: '电子保单.pdf', fileId: 'demo://policy1.pdf', size: 2516582, ext: 'PDF', uploadedAt: now - 10 * DAY }
    ]
  }),
  base('demo_pol_2', {
    kind: 'insurance', name: '综合意外险', categoryId: 'demo_ins_2', platform: '中国人保',
    initialAmount: '1040', currentAmount: '1040', coverage: '500000', premium: '1040',
    payDay: '03-08', insured: '本人', expiryDate: now + 500 * DAY, status: 'holding', order: 2
  }),
  base('demo_pol_3', {
    kind: 'insurance', name: '机动车保险', categoryId: 'demo_ins_3', platform: '太平洋保险',
    initialAmount: '3200', currentAmount: '3200', coverage: '1000000', premium: '3200',
    payDay: '07-05', insured: '本人', expiryDate: now + 12 * DAY, status: 'holding', order: 1
  }),
  base('demo_pol_4', {
    kind: 'insurance', name: '定期寿险', categoryId: 'demo_ins_4', platform: '中国人寿',
    initialAmount: '4800', currentAmount: '4800', coverage: '1000000', premium: '4800',
    insured: '本人', expiryDate: now + 2000 * DAY, status: 'holding', order: 0
  })
]

/** 持仓更新历史（理财详情收益走势） */
export const DEMO_UPDATES: HoldingUpdate[] = [
  { _id: 'u1', userId: 'demo', createdAt: now, updatedAt: now, deleted: false, productId: 'demo_inv_1', amount: '50000', happenedAt: now - 30 * DAY, note: '定期结息后更新' },
  { _id: 'u2', userId: 'demo', createdAt: now, updatedAt: now, deleted: false, productId: 'demo_inv_1', amount: '48550', happenedAt: now - 200 * DAY, note: '年度复核' },
  { _id: 'u3', userId: 'demo', createdAt: now, updatedAt: now, deleted: false, productId: 'demo_inv_1', amount: '50000', happenedAt: now - 400 * DAY, note: '初始买入' }
]

export function findDemoCategory(id: string): string {
  const all = [...DEMO_FINANCE_CATEGORIES, ...DEMO_INSURANCE_TYPES]
  return all.find((c) => c._id === id)?.name || '未分类'
}
