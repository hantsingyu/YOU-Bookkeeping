/**
 * 账户展示域 —— 四类账户分组与净资产统计
 * 端无关纯逻辑：分类由 AccountType 派生，不新增持久化字段，避免云库迁移。
 * 金额一律字符串 + decimal.js，禁用浮点。
 */
import type { Account, AccountType } from '../types'
import { add, subtract, isLess } from '../utils/money'

/** 四类账户分类 */
export type AccountCategory = 'asset' | 'credit' | 'investment' | 'social'

/** 账户类型中文展示 */
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  cash: '现金',
  debit: '储蓄卡',
  credit: '信用卡',
  investment: '投资',
  social: '社保',
  other: '其他'
}

/** 分类元数据（顺序即展示顺序） */
export interface AccountCategoryMeta {
  key: AccountCategory
  label: string
  /** 极简单字图标 */
  short: string
  types: AccountType[]
}

export const ACCOUNT_CATEGORIES: AccountCategoryMeta[] = [
  { key: 'asset', label: '资产账户', short: '资', types: ['cash', 'debit', 'other'] },
  { key: 'credit', label: '信用账户', short: '信', types: ['credit'] },
  { key: 'investment', label: '投资账户', short: '投', types: ['investment'] },
  { key: 'social', label: '社保账户', short: '社', types: ['social'] }
]

/** 由账户类型派生成四类分类；未知类型归入资产账户 */
export function categoryOf(type: AccountType): AccountCategory {
  for (const c of ACCOUNT_CATEGORIES) {
    if (c.types.indexOf(type) >= 0) return c.key
  }
  return 'asset'
}

export interface CategorySummary {
  count: number
  /** 该分类余额合计（信用账户通常为负） */
  subtotal: string
}

export interface AccountSummary {
  /** 净资产 = 总资产 - 总负债 */
  netAssets: string
  /** 资产合计（资产/投资/社保账户余额之和） */
  totalAsset: string
  /** 负债合计（信用账户欠款绝对值） */
  totalLiability: string
  count: number
  categoryCount: number
  byCategory: Record<AccountCategory, CategorySummary>
}

/** 统计口径：信用账户余额为负表示欠款；总资产不含信用账户；隐藏账户不参与统计 */
export function summarizeAccounts(accounts: Account[]): AccountSummary {
  const byCategory = ACCOUNT_CATEGORIES.reduce((acc, c) => {
    acc[c.key] = { count: 0, subtotal: '0' }
    return acc
  }, {} as Record<AccountCategory, CategorySummary>)

  let totalAsset = '0'
  let creditSubtotal = '0'

  for (const a of accounts) {
    if (a.hidden) continue
    const cat = categoryOf(a.type)
    const bal = a.balance || '0'
    byCategory[cat].count += 1
    byCategory[cat].subtotal = add(byCategory[cat].subtotal, bal)
    if (cat === 'credit') {
      creditSubtotal = add(creditSubtotal, bal)
    } else {
      totalAsset = add(totalAsset, bal)
    }
  }

  let totalLiability = subtract('0', creditSubtotal)
  if (isLess(totalLiability, '0')) totalLiability = '0'
  const netAssets = subtract(totalAsset, totalLiability)

  const categoryCount = ACCOUNT_CATEGORIES.filter((c) => byCategory[c.key].count > 0).length
  return { netAssets, totalAsset, totalLiability, count: accounts.filter((a) => !a.hidden).length, categoryCount, byCategory }
}
