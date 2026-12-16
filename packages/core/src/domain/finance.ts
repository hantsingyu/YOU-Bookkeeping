/**
 * 理财保险领域服务 —— 端无关纯函数
 * 负责收益测算（单利/复利/到期还本付息）、浮盈亏、汇总统计。
 * 金额一律字符串 + decimal.js（PRD 全局约束），云函数复用其 CommonJS 产物。
 */
import Decimal from 'decimal.js'
import { add, multiply, subtract } from '../utils/money'
import type {
  FinanceProduct,
  FinanceSummary,
  HoldingUpdate,
  YieldMethod,
  YieldProjection,
  FinanceCategory
} from '../types'

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

/** 默认险种种子（PRD 保险：健康/意外/车险/寿险/财产） */
export const DEFAULT_INSURANCE_TYPES = ['健康险', '意外险', '车险', '寿险', '财产险']

/** 默认理财类别种子（用户锁定：定期/大额存单/余额宝/国债/银行理财/基金/股票/黄金） */
export const DEFAULT_FINANCE_CATEGORIES = [
  '定期存款',
  '大额存单',
  '余额宝',
  '国债',
  '银行理财',
  '基金',
  '股票',
  '黄金'
]

/** 固定收益型类别：这些类别重点关注预期年化与到期 */
export const FIXED_INCOME_CATEGORIES = ['定期存款', '大额存单', '余额宝', '国债', '银行理财']

/** 判断产品是否为固定收益型（按类别名或是否配置了年化） */
export function isFixedIncome(product: FinanceProduct, categories: FinanceCategory[] = []): boolean {
  if (product.annualRate) return true
  const cat = categories.find((c) => c._id === product.categoryId)
  const name = cat ? cat.name : ''
  return FIXED_INCOME_CATEGORIES.indexOf(name) >= 0
}

/**
 * 收益测算（多口径）
 * @param principal 本金（字符串）
 * @param annualRatePct 年化百分比，如 "2.85"
 * @param years 年数（可由存期月数换算）
 * @param method 口径：simple 单利 / compound 复利 / maturity 到期还本付息
 */
export function projectYield(
  principal: string,
  annualRatePct: string,
  years: number,
  method: YieldMethod
): YieldProjection {
  const p = new Decimal(principal || '0')
  const r = new Decimal(annualRatePct || '0').div(100)
  const y = new Decimal(years > 0 ? years : 0)
  let interest: Decimal
  if (method === 'compound') {
    // 复利：本金 × ((1+r)^n − 1)
    interest = p.times(new Decimal(1).plus(r).pow(y.toNumber()).minus(1))
  } else {
    // 单利 / 到期还本付息：本金 × r × 年数
    interest = p.times(r).times(y)
  }
  const interestStr = interest.toFixed(2)
  return {
    method,
    interest: interestStr,
    total: add(principal || '0', interestStr)
  }
}

/** 存期月数换算年数 */
export function monthsToYears(termMonths?: number): number {
  if (!termMonths || termMonths <= 0) return 0
  return termMonths / 12
}

/** 浮盈亏 = 当前持仓 - 初始买入 */
export function floatingGain(product: FinanceProduct): string {
  return subtract(product.currentAmount || '0', product.initialAmount || '0')
}

/** 收益率百分比（浮盈亏 / 初始买入 × 100），返回形如 "12.68" / "-3.24" */
export function gainPercent(product: FinanceProduct): string {
  const base = new Decimal(product.initialAmount || '0')
  if (base.isZero()) return '0'
  return new Decimal(floatingGain(product)).div(base).times(100).toFixed(2)
}

/** 距离到期/among now 的天数，负数表示已过期 */
export function daysUntil(timestamp: number | undefined, now = Date.now()): number {
  if (!timestamp) return Number.MAX_SAFE_INTEGER
  return Math.floor((timestamp - now) / (24 * 60 * 60 * 1000))
}

/** 即将到期阈值（天） */
export const MATURING_SOON_DAYS = 60

/** 汇总统计：kind='investment' 算持仓市值，kind='insurance' 算保额/保费 */
export function summarize(products: FinanceProduct[], kind: 'investment' | 'insurance', now = Date.now()): FinanceSummary {
  const list = products.filter((p) => p.kind === kind && p.status !== 'archived')
  const amountOf = (p: FinanceProduct) => (kind === 'insurance' ? p.coverage || '0' : p.currentAmount || '0')
  const total = list.reduce((s, p) => add(s, amountOf(p)), '0')
  const invested = list.reduce((s, p) => add(s, p.initialAmount || '0'), '0')
  const maturingCount = list.filter((p) => {
    const d = daysUntil(p.maturityDate || p.expiryDate, now)
    return d >= 0 && d <= MATURING_SOON_DAYS
  }).length
  const base: FinanceSummary = {
    total,
    invested: kind === 'insurance' ? '0' : invested,
    gain: kind === 'insurance' ? '0' : subtract(total, invested),
    count: list.length,
    maturingCount
  }
  if (kind === 'investment') {
    return {
      ...base,
      fixedCount: list.filter((p) => !!p.annualRate).length,
      basicCount: list.filter((p) => !p.annualRate).length
    }
  }
  const premium = list.reduce((s, p) => add(s, p.premium || '0'), '0')
  return {
    ...base,
    annualPremium: premium,
    pendingCount: list.filter((p) => p.status === 'holding' && !p.payDay).length
  }
}

/** 按类别聚合金额（保费构成/持仓结构），返回 [{categoryId, name, amount, percent}] */
export function groupByCategory(
  products: FinanceProduct[],
  categories: FinanceCategory[],
  amountOf: (p: FinanceProduct) => string = (p) => p.currentAmount || '0'
): { categoryId: string; name: string; amount: string; percent: string }[] {
  const total = products.reduce((s, p) => add(s, amountOf(p)), '0')
  const totalDec = new Decimal(total)
  const map = new Map<string, string>()
  for (const p of products) {
    const id = p.categoryId
    map.set(id, add(map.get(id) || '0', amountOf(p)))
  }
  return Array.from(map.entries())
    .map(([categoryId, amount]) => {
      const name = categories.find((c) => c._id === categoryId)?.name || '未分类'
      const percent = totalDec.isZero()
        ? '0'
        : new Decimal(amount).div(totalDec).times(100).toFixed(0)
      return { categoryId, name, amount, percent }
    })
    .sort((a, b) => new Decimal(b.amount).comparedTo(a.amount))
}

/** 从持仓更新历史生成走势点（供收益走势曲线用） */
export function holdingTrend(updates: HoldingUpdate[]): { date: number; amount: string }[] {
  return updates
    .slice()
    .sort((a, b) => a.happenedAt - b.happenedAt)
    .map((u) => ({ date: u.happenedAt, amount: u.amount }))
}

/** 千分位格式化（金额展示） */
export function money(amount: string): string {
  return new Decimal(amount || '0').toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
