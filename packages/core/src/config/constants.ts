/** 全局常量（端无关） */

export const ERROR_CODE = {
  OK: 0,
  PARAM_INVALID: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL: 500
} as const

export const RETAIN_DAYS = 30

export const MONEY_DIGITS = 2

export const DEFAULT_CURRENCY = 'CNY'
