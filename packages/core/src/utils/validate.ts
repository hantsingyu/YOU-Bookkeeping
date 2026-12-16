/**
 * 通用校验工具 —— 端云共用（纯函数）
 */

/** 金额格式：非负、最多两位小数。如 0 / 12 / 12.3 / 12.34 */
export function isValidAmount(value: unknown): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false
  return /^\d+(\.\d{1,2})?$/.test(String(value))
}

/** 金额格式（允许负号），用于余额等可为负的场景 */
export function isValidSignedAmount(value: unknown): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false
  return /^-?\d+(\.\d{1,2})?$/.test(String(value))
}

/** 非空字符串 */
export function isNonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
