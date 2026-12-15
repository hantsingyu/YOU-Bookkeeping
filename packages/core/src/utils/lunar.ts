/**
 * 农历工具 —— 基于 lunar-javascript（MIT）
 * 供倒数日模块使用，支持闰月、节气（PRD 全局约束）。
 */
import { Lunar } from 'lunar-javascript'

/** 公历日期转农历文本，如「二〇二六年冬月廿八」 */
export function solarToLunarText(date: Date): string {
  return Lunar.fromDate(date).toString()
}

/** 农历转公历（支持闰月：month 为负表示闰月） */
export function lunarToDate(
  year: number,
  month: number,
  day: number
): Date {
  const lunar = Lunar.fromYmd(year, month, day)
  return lunar.getSolar().toDate()
}

/** 获取某日节气名，无节气返回空串 */
export function solarTerm(date: Date): string {
  return Lunar.fromDate(date).getJieQi() || ''
}

/** 判断是否为闰年（公历） */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}
