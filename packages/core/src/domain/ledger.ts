/**
 * 记账领域逻辑 —— 端无关，P0 提供余额重算的纯函数骨架
 * P1 阶段在此补全完整记账链路。
 */
import { add, subtract, ZERO } from '../utils/money'
import type { Bill, BillType } from '../types'

/** 根据账户当前余额与一笔流水，计算变动后的余额 */
export function applyBillToBalance(
  currentBalance: string,
  bill: Pick<Bill, 'type' | 'amount'>
): string {
  switch (bill.type) {
    case 'income':
      return add(currentBalance, bill.amount)
    case 'expense':
      return subtract(currentBalance, bill.amount)
    case 'transfer':
      return currentBalance
    default:
      return currentBalance
  }
}

/** 判断流水对账户余额是增还是减 */
export function balanceDelta(bill: Pick<Bill, 'type' | 'amount'>): string {
  const type: BillType = bill.type
  if (type === 'income') return bill.amount
  if (type === 'expense') return subtract(ZERO, bill.amount)
  return ZERO
}
