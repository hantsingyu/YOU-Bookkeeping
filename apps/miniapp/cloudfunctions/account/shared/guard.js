/**
 * 云函数守卫 —— 登录校验 / 参数校验 / 统一异常处理
 * 业务云函数用 wrap(handler) 包裹即可，无需各自 try-catch。
 */
const { ok, fail, fromError, ERROR_CODE } = require('./response')
const { resolveUid } = require('./context')
const core = require('@youzhang/core')

/** 要求已登录，未登录抛错 */
function requireUid(event) {
  const uid = resolveUid(event)
  if (!uid) {
    const err = new Error('未登录')
    err.code = ERROR_CODE.UNAUTHORIZED
    throw err
  }
  return uid
}

/** 检查必填参数，缺失抛错 */
function requireParams(event, keys) {
  const missing = keys.filter(
    (k) => event[k] === undefined || event[k] === null || event[k] === ''
  )
  if (missing.length) {
    const err = new Error(`缺少参数：${missing.join(', ')}`)
    err.code = ERROR_CODE.PARAM_INVALID
    throw err
  }
}

/**
 * 包裹业务处理器：
 * - 解析 uid 注入 event._uid
 * - 统一 try-catch，正常值透传（约定 handler 已返回 ok/fail 结构）
 * - 异常按 err.code 映射为统一失败结构
 */
function wrap(handler) {
  return async function (event = {}) {
    try {
      event._uid = resolveUid(event)
      return await handler(event)
    } catch (err) {
      const code = err && typeof err.code === 'number' ? err.code : ERROR_CODE.INTERNAL
      return fromError(err, code)
    }
  }
}

/** 金额格式校验：从内核透出，端云同一套规则 */
const isValidAmount = core.isValidAmount

module.exports = { requireUid, requireParams, wrap, isValidAmount }
