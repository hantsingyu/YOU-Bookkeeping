/**
 * 记账领域逻辑 —— 端无关纯函数，余额重算主链路
 * 所有金额走 utils/money（decimal.js），杜绝浮点误差。
 * 约定：调用方传入的 bills 均为「未删除」流水（deleted === false）。
 */
import { add, subtract, ZERO } from '../utils/money'
import type { Account, Bill, BillType } from '../types'

/** 根据账户当前余额与一笔流水，计算变动后的余额（单账户视角） */
export function applyBillToBalance(
  currentBalance: string,
  bill: Pick<Bill, 'type' | 'amount'>
): string {
  switch (bill.type) {
    case 'income':
      return add(currentBalance, bill.amount)
    case 'expense':
      return subtract(currentBalance, bill.amount)
    default:
      return currentBalance
  }
}

/** 判断流水对账户余额是增还是减（转账对本人账户为 0，双账户另行处理） */
export function balanceDelta(bill: Pick<Bill, 'type' | 'amount'>): string {
  const type: BillType = bill.type
  if (type === 'income') return bill.amount
  if (type === 'expense') return subtract(ZERO, bill.amount)
  return ZERO
}

/** 单账户余额变动：income 加、expense 减、transfer 按方向判定 */
export function deltaForAccount(bill: Bill, accountId: string): string {
  if (bill.accountId === accountId) {
    if (bill.type === 'income') return bill.amount
    if (bill.type === 'expense') return subtract(ZERO, bill.amount)
    if (bill.type === 'transfer') return subtract(ZERO, bill.amount)
  }
  // 转账的收款方
  if (bill.type === 'transfer' && bill.toAccountId === accountId) {
    return bill.amount
  }
  return ZERO
}

/**
 * 全量重算单个账户余额：期初 + 所有流水变动。
 * 幂等——给定相同的账户与流水集合，结果恒定。
 */
export function recalcAccountBalance(
  account: Pick<Account, '_id' | 'openingBalance' | 'balance'>,
  bills: Bill[]
): string {
  const opening = account.openingBalance ?? account.balance
  return bills.reduce(
    (balance, bill) => add(balance, deltaForAccount(bill, account._id)),
    opening
  )
}

/** 批量重算所有账户余额，返回 accountId -> 新余额（不修改入参） */
export function recalcAllBalances(
  accounts: Pick<Account, '_id' | 'openingBalance' | 'balance'>[],
  bills: Bill[]
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const account of accounts) {
    result[account._id] = recalcAccountBalance(account, bills)
  }
  return result
}

/**
 * 删除/回滚一笔流水时，计算账户余额的逆向变动。
 * 用于删除流水后立即回退余额，无需全量重算（全量仍以 recalcAccountBalance 为准）。
 */
export function reverseBillOnBalance(
  currentBalance: string,
  bill: Bill,
  accountId: string
): string {
  return subtract(currentBalance, deltaForAccount(bill, accountId))
}

/** 校验账户余额是否与实际流水一致，返回差额（0 表示平衡） */
export function checkBalance(
  account: Pick<Account, '_id' | 'openingBalance' | 'balance'>,
  bills: Bill[]
): string {
  return subtract(account.balance, recalcAccountBalance(account, bills))
}
