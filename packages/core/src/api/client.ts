/**
 * 云函数客户端 —— 基于注入的 CloudPort，端无关
 * 统一处理 code 校验与错误抛出。
 */
import type { CloudPort } from './ports'
import type { CloudResult } from '../types'
import { ERROR_CODE } from '../config/constants'

export class ApiError extends Error {
  constructor(
    public code: number,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export class ApiClient {
  constructor(private cloud: CloudPort) {}

  async call<T>(
    name: string,
    data: Record<string, unknown> = {}
  ): Promise<T> {
    const res = await this.cloud.callFunction<CloudResult<T>>(name, data)
    if (!res || typeof res.code !== 'number') {
      throw new ApiError(ERROR_CODE.INTERNAL, '云函数返回格式异常')
    }
    if (res.code !== ERROR_CODE.OK) {
      throw new ApiError(res.code, res.message || '请求失败')
    }
    return res.data
  }
}
