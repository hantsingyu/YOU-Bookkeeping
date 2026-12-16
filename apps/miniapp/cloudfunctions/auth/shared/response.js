/**
 * 云函数统一返回结构（Node.js / CommonJS）
 * 与 core 的 CloudResult 与 ERROR_CODE 对齐，端层 ApiClient 可直接解析。
 */
const ERROR_CODE = {
  OK: 0,
  PARAM_INVALID: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_FAILED: 422,
  INTERNAL: 500
}

/** 成功返回 */
function ok(data = null, message = 'ok') {
  return { code: ERROR_CODE.OK, message, data }
}

/** 失败返回 */
function fail(code, message, data = null) {
  return { code, message, data }
}

/** 把异常映射为统一失败结构 */
function fromError(err, code = ERROR_CODE.INTERNAL) {
  const message = err && err.message ? err.message : '服务内部错误'
  return fail(code, message)
}

module.exports = { ERROR_CODE, ok, fail, fromError }
