/** 全局常量（端无关） */

export const ERROR_CODE = {
  OK: 0,
  PARAM_INVALID: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  /** 数据校验失败（余额不平、校验和不一致等） */
  VALIDATION_FAILED: 422,
  INTERNAL: 500
} as const

export const RETAIN_DAYS = 30

export const MONEY_DIGITS = 2

export const DEFAULT_CURRENCY = 'CNY'

/** 云数据库集合名，端云统一引用，避免各处硬编码 */
export const COLLECTIONS = {
  USERS: 'users',
  ACCOUNTS: 'accounts',
  CATEGORIES: 'categories',
  BILLS: 'bills',
  BUDGETS: 'budgets',
  PROJECTS: 'projects',
  /** 理财保险中心：产品/保单 */
  FINANCE_PRODUCTS: 'finance_products',
  /** 理财保险中心：类别（含理财类别与险种，按 scope 区分） */
  FINANCE_CATEGORIES: 'finance_categories',
  /** 理财保险中心：持仓金额变动历史 */
  HOLDING_UPDATES: 'holding_updates',
  RECYCLE_BIN: 'recycle_bin',
  BACKUPS: 'backups',
  REPORTS: 'reports'
} as const

/** 业务模块标识，回收站按此分组 */
export const MODULES = {
  ACCOUNT: 'account',
  CATEGORY: 'category',
  BILL: 'bill',
  BUDGET: 'budget',
  PROJECT: 'project',
  FINANCE: 'finance',
  INSURANCE: 'insurance',
  FINANCE_CATEGORY: 'finance_category',
  RECEIPT: 'receipt'
} as const

export type ModuleKey = (typeof MODULES)[keyof typeof MODULES]

/** 一天的毫秒数，回收站过期时间计算用 */
export const DAY_MS = 24 * 60 * 60 * 1000
