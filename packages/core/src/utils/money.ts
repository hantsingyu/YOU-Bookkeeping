/**
 * 金额工具 —— 基于 decimal.js，规避浮点误差（PRD 全局约束）
 * 对外一律以「字符串」传递金额，避免 JS number 精度丢失。
 * 开源依赖：decimal.js（MIT），见 THIRD_PARTY_NOTICES.md
 */
import Decimal from 'decimal.js'

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

export function add(a: string, b: string): string {
  return new Decimal(a).plus(b).toString()
}

export function subtract(a: string, b: string): string {
  return new Decimal(a).minus(b).toString()
}

export function multiply(a: string, b: string): string {
  return new Decimal(a).times(b).toString()
}

export function divide(a: string, b: string): string {
  return new Decimal(a).div(b).toString()
}

export function isGreater(a: string, b: string): boolean {
  return new Decimal(a).gt(b)
}

export function isLess(a: string, b: string): boolean {
  return new Decimal(a).lt(b)
}

export function isEqual(a: string, b: string): boolean {
  return new Decimal(a).eq(b)
}

/** 保留指定小数位，金额展示统一调用 */
export function toFixed(a: string, digits = 2): string {
  return new Decimal(a).toFixed(digits)
}

/** 格式化为带千分位的展示字符串 */
export function format(a: string, digits = 2): string {
  return new Decimal(a).toFixed(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** 零值常量 */
export const ZERO = '0'
