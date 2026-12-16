/**
 * 云函数上下文 —— 统一解析用户身份
 * 小程序走 OPENID；鸿蒙端走自定义登录 Ticket 映射的 uid（P4）。
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

/** 获取微信上下文（缓存一次调用内的结果） */
function getWXContext() {
  return cloud.getWXContext()
}

/**
 * 解析当前用户 ID。
 * 优先 event.uid（鸿蒙 Ticket 打通后由客户端传入），否则用 OPENID。
 * 返回 null 表示未登录。
 */
function resolveUid(event = {}) {
  const { OPENID } = getWXContext()
  if (event.uid) return String(event.uid)
  if (OPENID) return `weapp:${OPENID}`
  return null
}

/** 获取数据库实例（各云函数共享同一环境） */
function db() {
  return cloud.database()
}

/** 数据库命令集（gt/lt/in/and 等） */
function cmd() {
  return cloud.database().command
}

module.exports = { cloud, getWXContext, resolveUid, db, cmd }
