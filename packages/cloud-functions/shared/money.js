/**
 * 金额适配层 —— 从 @youzhang/core 透出 decimal 计算能力
 * 云函数与端层共用同一套金额逻辑，确保精度与规则一致。
 */
const core = require('@youzhang/core')

module.exports = {
  add: core.add,
  subtract: core.subtract,
  multiply: core.multiply,
  divide: core.divide,
  isGreater: core.isGreater,
  isLess: core.isLess,
  isEqual: core.isEqual,
  toFixed: core.toFixed,
  format: core.format,
  ZERO: core.ZERO
}
