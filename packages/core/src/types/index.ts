/**
 * YOU账全局类型定义
 * 对齐 PRD 14 模块，所有实体共享基础字段。
 * 纯类型，无运行时依赖。
 */

/** 所有数据实体的公共字段 */
export interface BaseEntity {
  _id: string
  userId: string
  createdAt: number
  updatedAt: number
  /** 软删除标记，一切删除走回收站 */
  deleted: boolean
}

/** 收支类型 */
export type BillType = 'expense' | 'income' | 'transfer'

/** 账户类型 */
export type AccountType =
  | 'cash'
  | 'debit'
  | 'credit'
  | 'investment'
  | 'other'

/** 流水（PRD 2.1） */
export interface Bill extends BaseEntity {
  amount: string
  type: BillType
  accountId: string
  /** 转账时为目标账户 */
  toAccountId?: string
  categoryId: string
  projectId?: string
  happenedAt: number
  note?: string
  source?: 'manual' | 'import' | 'system'
}

/** 账户（PRD 2.2） */
export interface Account extends BaseEntity {
  name: string
  type: AccountType
  /** 金额一律以字符串存储，配合 decimal 精确计算 */
  balance: string
  /** 期初余额，余额重算的基准；缺省时按 0 处理 */
  openingBalance?: string
  currency: string
  hidden: boolean
  order: number
}

/** 分类（PRD 2.3） */
export interface Category extends BaseEntity {
  name: string
  type: 'expense' | 'income'
  parentId: string | null
  order: number
  enabled: boolean
  /** 系统内置分类 ID 形如 SYS_E_001 */
  system: boolean
}

/** 用户（由自定义登录 Ticket 映射两端 UID） */
export interface UserProfile {
  uid: string
  nickname?: string
  avatarUrl?: string
  createdAt: number
}

/** 云函数统一返回结构 */
export interface CloudResult<T = unknown> {
  code: number
  message: string
  data: T
}

/** 回收项（PRD 6：一切删除统一进回收站） */
export interface RecycleItem extends BaseEntity {
  /** 原模块标识，如 account / bill / category */
  module: string
  /** 原记录在业务集合中的 _id */
  originalId: string
  /** 删除时的完整数据快照（JSON 字符串） */
  snapshot: string
  /** 列表摘要信息 */
  summary: string
  deletedAt: number
  expiresAt: number
  /** 删除来源：手动 / 级联 / 系统清理 */
  deleteSource?: 'manual' | 'cascade' | 'system'
  /** 关联影响说明（如「连带 3 条流水」） */
  relatedImpact?: string
  restoreState: 'pending' | 'restored'
}

/** 备份记录（PRD 5.2） */
export interface BackupRecord extends BaseEntity {
  /** 自动 / 手动 / 批量变更前的预备份 */
  type: 'auto' | 'manual' | 'pre-change'
  /** 存储位置（云存储 fileID） */
  location: string
  /** 加密方式，none 表示未加密 */
  encryption: 'none' | 'password'
  /** 数据校验和（SHA-256） */
  checksum: string
  /** 覆盖的集合范围 */
  collections: string[]
  itemCount: number
  sizeBytes: number
}

/** 列表查询通用参数（端云共用） */
export interface ListQuery {
  page?: number
  pageSize?: number
  keyword?: string
  from?: number
  to?: number
  accountId?: string
  categoryId?: string
  includeDeleted?: boolean
}

/** 分页结果 */
export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** 分类占比（报表 T5） */
export interface CategoryShare {
  categoryId: string
  categoryName: string
  amount: string
  /** 百分比，形如 "35.20" */
  percentage: string
}

/** 收支趋势点 */
export interface TrendPoint {
  /** 时间桶键：按日为 YYYY-MM-DD，按月为 YYYY-MM */
  key: string
  income: string
  expense: string
  /** 净额 = 收入 - 支出 */
  net: string
}

/** 账户分布点 */
export interface AccountShare {
  accountId: string
  accountName: string
  balance: string
}

/** 报表聚合结果 */
export interface ReportSummary {
  totalIncome: string
  totalExpense: string
  net: string
  byCategory: CategoryShare[]
  trend: TrendPoint[]
  byAccount: AccountShare[]
}
