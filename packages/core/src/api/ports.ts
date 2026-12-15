/**
 * 平台抽象层（Ports）—— 依赖倒置的核心
 *
 * 内核不引用任何 wx.* / Taro.* / @ohos.* 平台 API。
 * 两端各自实现下列接口，在启动时注入到 kernel，内核逻辑 100% 复用。
 */

/** 平台提供的网络能力：调用云函数 */
export interface CloudPort {
  callFunction<T = unknown>(
    name: string,
    data: Record<string, unknown>
  ): Promise<T>
}

/** 平台提供的本地存储能力 */
export interface StoragePort {
  get<T>(key: string): Promise<T | null>
  set(key: string, value: unknown): Promise<void>
  remove(key: string): Promise<void>
}

/** 平台提供的登录能力：返回可用于换取 Ticket 的凭据 */
export interface AuthPort {
  getLoginCredential(): Promise<{ provider: 'weapp' | 'harmony'; token: string }>
}

/** UI 提示能力（可选，端层实现） */
export interface ToastPort {
  show(message: string, type?: 'info' | 'success' | 'error'): void
}

/** 注入给内核的全部平台能力 */
export interface PlatformPorts {
  cloud: CloudPort
  storage: StoragePort
  auth: AuthPort
  toast?: ToastPort
}
