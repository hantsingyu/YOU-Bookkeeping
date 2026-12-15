/**
 * 云函数 bill —— 流水增删改查骨架（P1 补全）
 * 记账主链路：写入 → 余额重算 → 预算进度 → 回收站软删除。
 * P0 仅提供结构占位与参数校验，确保云函数可部署。
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { action } = event
  const { OPENID } = cloud.getWXContext()

  if (!OPENID) {
    return { code: 401, message: '未登录', data: null }
  }

  switch (action) {
    case 'list':
      return { code: 0, message: 'ok', data: [] }
    case 'create':
    case 'update':
    case 'remove':
      // TODO(P1): 事务内落预备份快照 → 写入流水 → 重算账户余额 → 更新预算进度
      return {
        code: 0,
        message: 'ok（P0 骨架，逻辑待 P1 实现）',
        data: null
      }
    default:
      return { code: 400, message: '未知 action', data: null }
  }
}
