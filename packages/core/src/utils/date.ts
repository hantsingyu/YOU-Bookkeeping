/**
 * 日期工具 —— 基于 dayjs（MIT）
 * 纯逻辑，端无关。时间戳统一为毫秒。
 */
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import relativeTime from 'dayjs/plugin/relativeTime'
import isoWeek from 'dayjs/plugin/isoWeek'

dayjs.extend(relativeTime)
dayjs.extend(isoWeek)
dayjs.locale('zh-cn')

export function now(): number {
  return Date.now()
}

export function formatDate(ts: number, pattern = 'YYYY-MM-DD'): string {
  return dayjs(ts).format(pattern)
}

export function startOfMonth(ts: number): number {
  return dayjs(ts).startOf('month').valueOf()
}

export function endOfMonth(ts: number): number {
  return dayjs(ts).endOf('month').valueOf()
}

export function startOfDay(ts: number): number {
  return dayjs(ts).startOf('day').valueOf()
}

export function diffDays(from: number, to: number): number {
  return dayjs(to).startOf('day').diff(dayjs(from).startOf('day'), 'day')
}

export { dayjs }
