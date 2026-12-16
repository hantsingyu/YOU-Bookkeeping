/**
 * 报表聚合领域逻辑 —— 端无关纯函数（PRD 2.4）
 * 输入流水/账户/分类，输出可直接渲染的聚合结构。
 * 金额与百分比全程 decimal.js，输出为字符串。
 */
import { add, subtract, multiply, divide, isGreater, ZERO, toFixed } from '../utils/money'
import { formatDate } from '../utils/date'
import type {
  Account,
  Bill,
  Category,
  CategoryShare,
  TrendPoint,
  AccountShare,
  ReportSummary
} from '../types'

/** 趋势粒度 */
export type TrendGranularity = 'day' | 'month'

/** 收入/支出两类报表，转账不计入收支统计 */
function isCountable(bill: Bill): boolean {
  return !bill.deleted && (bill.type === 'income' || bill.type === 'expense')
}

/** 按分类聚合金额与占比 */
export function aggregateByCategory(
  bills: Bill[],
  categories: Category[],
  type: 'income' | 'expense' = 'expense'
): CategoryShare[] {
  const nameOf = new Map(categories.map((c) => [c._id, c.name]))
  const sums = new Map<string, string>()
  let total = ZERO

  for (const bill of bills) {
    if (!isCountable(bill) || bill.type !== type) continue
    const id = bill.categoryId || 'uncategorized'
    sums.set(id, add(sums.get(id) ?? ZERO, bill.amount))
    total = add(total, bill.amount)
  }

  const result: CategoryShare[] = []
  for (const [id, amount] of sums) {
    const pct =
      total === ZERO
        ? '0'
        : toFixed(divide(multiply(amount, '100'), total), 2)
    result.push({
      categoryId: id,
      categoryName: nameOf.get(id) ?? '未分类',
      amount,
      percentage: pct
    })
  }
  return result.sort((a, b) => (isGreater(a.amount, b.amount) ? -1 : 1))
}

/**
 * 按时间桶聚合收支趋势。
 * 空桶由调用方按需补齐（前端渲染更平滑），此处只返回有数据的桶。
 */
export function aggregateTrend(
  bills: Bill[],
  granularity: TrendGranularity = 'day'
): TrendPoint[] {
  const buckets = new Map<string, { income: string; expense: string }>()
  const pattern = granularity === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM'

  for (const bill of bills) {
    if (!isCountable(bill)) continue
    const key = formatDate(bill.happenedAt, pattern)
    const bucket = buckets.get(key) ?? { income: ZERO, expense: ZERO }
    if (bill.type === 'income') {
      bucket.income = add(bucket.income, bill.amount)
    } else {
      bucket.expense = add(bucket.expense, bill.amount)
    }
    buckets.set(key, bucket)
  }

  const result: TrendPoint[] = []
  for (const [key, b] of buckets) {
    result.push({
      key,
      income: b.income,
      expense: b.expense,
      net: subtract(b.income, b.expense)
    })
  }
  return result.sort((a, b) => a.key.localeCompare(b.key))
}

/** 账户余额分布（直接读账户当前余额，不重复计算流水） */
export function aggregateByAccount(accounts: Account[]): AccountShare[] {
  return accounts
    .filter((a) => !a.deleted && !a.hidden)
    .map((a) => ({ accountId: a._id, accountName: a.name, balance: a.balance }))
    .sort((a, b) => Number(b.balance) - Number(a.balance))
}

/** 汇总：总收入 / 总支出 / 净额 + 三类明细 */
export function buildReportSummary(
  bills: Bill[],
  accounts: Account[],
  categories: Category[],
  granularity: TrendGranularity = 'day'
): ReportSummary {
  let totalIncome = ZERO
  let totalExpense = ZERO
  for (const bill of bills) {
    if (!isCountable(bill)) continue
    if (bill.type === 'income') totalIncome = add(totalIncome, bill.amount)
    else totalExpense = add(totalExpense, bill.amount)
  }
  return {
    totalIncome,
    totalExpense,
    net: subtract(totalIncome, totalExpense),
    byCategory: aggregateByCategory(bills, categories, 'expense'),
    trend: aggregateTrend(bills, granularity),
    byAccount: aggregateByAccount(accounts)
  }
}
