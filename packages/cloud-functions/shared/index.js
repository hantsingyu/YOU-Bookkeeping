/**
 * cloud-functions/shared —— 云函数公共库统一出口
 * 业务云函数统一 require('../shared')，不各自重复样板代码。
 */
module.exports = {
  ...require('./response'),
  ...require('./context'),
  ...require('./guard'),
  ...require('./db'),
  constants: require('./constants'),
  money: require('./money'),
  ledger: require('./ledger'),
  finance: require('./finance'),
  ...require('./balance')
}
