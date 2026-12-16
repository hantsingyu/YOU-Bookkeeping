/**
 * 常量适配层 —— 从 @youzhang/core 透出，端云同源
 * 云函数部署时由构建脚本把 core/dist 复制进 node_modules/@youzhang/core。
 */
const core = require('@youzhang/core')

module.exports = {
  ERROR_CODE: core.ERROR_CODE,
  COLLECTIONS: core.COLLECTIONS,
  MODULES: core.MODULES,
  RETAIN_DAYS: core.RETAIN_DAYS,
  DAY_MS: core.DAY_MS,
  DEFAULT_CURRENCY: core.DEFAULT_CURRENCY,
  DEFAULT_CATEGORIES: core.DEFAULT_CATEGORIES,
  DEFAULT_FINANCE_CATEGORIES: core.DEFAULT_FINANCE_CATEGORIES,
  DEFAULT_INSURANCE_TYPES: core.DEFAULT_INSURANCE_TYPES,
  FIXED_INCOME_CATEGORIES: core.FIXED_INCOME_CATEGORIES
}
