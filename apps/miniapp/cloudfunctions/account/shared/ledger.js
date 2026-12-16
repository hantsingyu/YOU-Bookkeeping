/**
 * 余额领域适配层 —— 从 @youzhang/core 透出，云函数与端层共用同一套重算逻辑
 */
const core = require('@youzhang/core')

module.exports = {
  recalcAccountBalance: core.recalcAccountBalance,
  recalcAllBalances: core.recalcAllBalances,
  deltaForAccount: core.deltaForAccount,
  reverseBillOnBalance: core.reverseBillOnBalance,
  checkBalance: core.checkBalance
}
