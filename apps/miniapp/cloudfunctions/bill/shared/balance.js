/**
 * 账户余额刷新（事务内调用，bill 与 account 云函数共用）
 * 读取账户全部未删除流水（含转账收款），用内核 ledger 重算后写回。
 */
const { db } = require('./context')
const { COLLECTIONS, withUpdateFields } = require('./db')
const ledger = require('./ledger')

/**
 * @param {object} tx 事务对象（transaction.collection）
 * @param {string} uid 用户 ID
 * @param {string} accountId 账户 _id
 */
async function refreshAccountBalance(tx, uid, accountId) {
  if (!accountId) return null
  const accDoc = await tx.collection(COLLECTIONS.ACCOUNTS).doc(accountId).get()
  if (!accDoc.data || accDoc.data.userId !== uid) return null

  const billsRes = await tx
    .collection(COLLECTIONS.BILLS)
    .where({ userId: uid, accountId, deleted: false })
    .get()
  const inboundRes = await tx
    .collection(COLLECTIONS.BILLS)
    .where({ userId: uid, toAccountId: accountId, deleted: false, type: 'transfer' })
    .get()

  const balance = ledger.recalcAccountBalance(accDoc.data, billsRes.data.concat(inboundRes.data))
  await tx.collection(COLLECTIONS.ACCOUNTS).doc(accountId).update({
    data: withUpdateFields({ balance })
  })
  return balance
}

module.exports = { refreshAccountBalance }
