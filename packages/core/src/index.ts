/**
 * @youzhang/core —— YOU账共享内核
 * 小程序与鸿蒙端共用的纯 TS 逻辑。
 * 不含任何平台 API，平台能力通过 PlatformPorts 注入。
 */

export * from './types'
export * from './utils/money'
export * from './utils/date'
export * from './utils/lunar'
export * from './utils/validate'
export * from './config/constants'
export * from './config/categories'
export * from './api/ports'
export * from './api/client'
export * from './domain/ledger'
export * from './domain/account'
export * from './domain/soft-delete'
export * from './domain/report'
export * from './domain/finance'

import type { PlatformPorts } from './api/ports'
import { ApiClient, createModuleApis, type ModuleApis } from './api/client'

let ports: PlatformPorts | null = null
let api: ApiClient | null = null
let moduleApis: ModuleApis | null = null

/** 端启动时注入平台能力 */
export function initKernel(p: PlatformPorts): void {
  ports = p
  api = new ApiClient(p.cloud)
  moduleApis = createModuleApis(api)
}

/** 获取已初始化的 ApiClient（须先 initKernel） */
export function getApi(): ApiClient {
  if (!api) throw new Error('[core] 请先调用 initKernel 注入平台能力')
  return api
}

/** 获取分模块强类型 API（须先 initKernel） */
export function getModules(): ModuleApis {
  if (!moduleApis) throw new Error('[core] 请先调用 initKernel 注入平台能力')
  return moduleApis
}

/** 获取平台能力 */
export function getPorts(): PlatformPorts {
  if (!ports) throw new Error('[core] 请先调用 initKernel 注入平台能力')
  return ports
}
