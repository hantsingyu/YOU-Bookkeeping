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
