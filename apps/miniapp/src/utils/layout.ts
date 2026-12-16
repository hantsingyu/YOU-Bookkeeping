/** 自定义导航栏 needed：读取状态栏高度，失败时回退 20px */
let cachedStatusBar = 20
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const info = require('@tarojs/taro').getSystemInfoSync?.()
  if (info && typeof info.statusBarHeight === 'number' && info.statusBarHeight > 0) {
    cachedStatusBar = info.statusBarHeight
  }
} catch {
  // 忽略：使用默认值
}

export const STATUS_BAR_HEIGHT = cachedStatusBar
