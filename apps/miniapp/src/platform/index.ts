/**
 * 微信小程序平台适配层
 * 实现 core 定义的 PlatformPorts，把 wx.* 能力注入内核。
 * 鸿蒙端将实现同名接口，内核代码无需改动。
 */
import Taro from '@tarojs/taro'
import {
  initKernel,
  type CloudPort,
  type StoragePort,
  type AuthPort,
  type ToastPort,
  type CloudResult
} from '@youzhang/core'
import { CLOUD_ENV } from '../config/cloud'

const cloudPort: CloudPort = {
  async callFunction<T>(name: string, data: Record<string, unknown>): Promise<T> {
    const res = await Taro.cloud.callFunction({ name, data })
    return res.result as T
  }
}

const storagePort: StoragePort = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const res = await Taro.getStorage({ key })
      return res.data as T
    } catch {
      return null
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    await Taro.setStorage({ key, data: value })
  },
  async remove(key: string): Promise<void> {
    await Taro.removeStorage({ key })
  }
}

const authPort: AuthPort = {
  async getLoginCredential() {
    const res = await Taro.login()
    return { provider: 'weapp' as const, token: res.code }
  }
}

const toastPort: ToastPort = {
  show(message: string, type = 'info') {
    Taro.showToast({ title: message, icon: type === 'error' ? 'error' : 'success' })
  }
}

export function setupPlatform(): void {
  // 指定环境 ID；留空则使用默认环境。开通云开发后填 config/cloud.ts 的 CLOUD_ENV。
  if (CLOUD_ENV) {
    Taro.cloud.init({ env: CLOUD_ENV, traceUser: true })
  } else {
    Taro.cloud.init({ traceUser: true })
  }
  initKernel({
    cloud: cloudPort,
    storage: storagePort,
    auth: authPort,
    toast: toastPort
  })
}

export type { CloudResult }
