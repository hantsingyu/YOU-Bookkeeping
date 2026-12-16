/**
 * 理财保险领域适配层 —— 从 @youzhang/core 透出，端云共用同一套测算/汇总逻辑
 */
const core = require('@youzhang/core')

module.exports = {
  projectYield: core.projectYield,
  summarize: core.summarize,
  groupByCategory: core.groupByCategory,
  isFixedIncome: core.isFixedIncome,
  floatingGain: core.floatingGain,
  gainPercent: core.gainPercent,
  daysUntil: core.daysUntil,
  MATURING_SOON_DAYS: core.MATURING_SOON_DAYS
}
