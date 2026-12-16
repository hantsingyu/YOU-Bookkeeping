/**
 * 软删除领域服务 —— 端无关纯函数
 * 一切删除走回收站（PRD 全局约束）：业务记录标记 deleted，
 * 同时生成一份完整快照写入回收站集合。
 * 本文件只负责「算」，数据库读写在云函数 shared/db.js。
 */
import { DAY_MS } from '../config/constants'
import type { BaseEntity, RecycleItem } from '../types'
import type { ModuleKey } from '../config/constants'

/** 构造回收站快照选项 */
export interface SnapshotOptions {
  module: ModuleKey
  /** 删除来源 */
  deleteSource?: 'manual' | 'cascade' | 'system'
  /** 关联影响说明 */
  relatedImpact?: string
  /** 保留天数，缺省用全局默认（生成时由调用方传入 RETAIN_DAYS） */
  retainDays?: number
  /** 可注入当前时间，便于测试 */
  now?: number
  /** 可注入 ID 生成器，便于测试 */
  idFactory?: () => string
}

/** 从实体中提取列表摘要（优先 name / note / amount / _id） */
function extractSummary(entity: BaseEntity): string {
  const e = entity as BaseEntity & Record<string, unknown>
  if (typeof e.name === 'string' && e.name) return e.name
  if (typeof e.note === 'string' && e.note) return e.note
  if (typeof e.amount === 'string') return `¥${e.amount}`
  return entity._id
}

/**
 * 由一条业务实体生成回收项快照。
 * 不修改原实体，快照的 userId/deleted 等字段自洽。
 */
export function buildRecycleSnapshot<T extends BaseEntity>(
  entity: T,
  options: SnapshotOptions
): RecycleItem {
  const now = options.now ?? Date.now()
  const retainDays = options.retainDays ?? 30
  const makeId = options.idFactory ?? (() => `rc_${now}_${Math.random().toString(36).slice(2, 10)}`)
  return {
    _id: makeId(),
    userId: entity.userId,
    createdAt: entity.createdAt ?? now,
    updatedAt: now,
    deleted: true,
    module: options.module,
    originalId: entity._id,
    snapshot: JSON.stringify(entity),
    summary: extractSummary(entity),
    deletedAt: now,
    expiresAt: now + retainDays * DAY_MS,
    deleteSource: options.deleteSource ?? 'manual',
    relatedImpact: options.relatedImpact,
    restoreState: 'pending'
  }
}

/** 从回收项还原出原始实体（不改变快照本身） */
export function restoreFromSnapshot<T extends BaseEntity>(item: RecycleItem): T {
  return JSON.parse(item.snapshot) as T
}

/** 判断回收项是否已过期 */
export function isExpired(item: RecycleItem, now: number = Date.now()): boolean {
  return now >= item.expiresAt
}

/** 计算剩余天数（向下取整，最小 0） */
export function daysRemaining(item: RecycleItem, now: number = Date.now()): number {
  return Math.max(0, Math.floor((item.expiresAt - now) / DAY_MS))
}

/**
 * 还原冲突判定：原记录 ID 已存在且未被删除时为冲突。
 * 返回建议策略：overwrite 覆盖 / rename 重命名 / cancel 取消。
 */
export function resolveRestoreConflict(
  existsActive: boolean,
  strategy: 'overwrite' | 'rename' | 'cancel' = 'cancel'
): 'overwrite' | 'rename' | 'cancel' {
  return existsActive ? strategy : 'overwrite'
}
