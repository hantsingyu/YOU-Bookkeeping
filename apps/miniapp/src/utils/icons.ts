/**
 * 极简线性图标工具
 * 微信 WXSS 不支持内联 <svg>，但支持 data:image/svg+xml 作为 background-image。
 * 这里把设计稿里的线性 SVG 转成 data URI，供 View 的 backgroundImage 使用。
 * 颜色由调用方传入（遵循 UI 规范：单色线性、不用多彩底色）。
 */

const svg = (body: string, color: string, strokeWidth = 1.8) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

/** 生成可直接放进 style.backgroundImage 的 data URI */
export function iconUri(raw: string): string {
  // Taro/小程序内联 style 里 url(...) 不能带双引号包裹的空格问题：用 encodeURIComponent 之后再反转义少量字符
  const encoded = encodeURIComponent(raw)
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
  return `url("data:image/svg+xml,${encoded}")`
}

const cache = new Map<string, string>()
function build(key: string, make: () => string): string {
  let v = cache.get(key)
  if (!v) {
    v = iconUri(make())
    cache.set(key, v)
  }
  return v
}

// —— TabBar 图标（线性，描边随选中态换色）——
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  report: '<path d="M5 20V11M12 20V4M19 20V8"/><path d="M3 20h18"/>',
  mine: '<circle cx="12" cy="8" r="3.5"/><path d="M5.5 20c0-3.4 3.1-5.6 6.5-5.6s6.5 2.2 6.5 5.6"/>'
}

export const tabIcon = (name: keyof typeof P, color: string) =>
  build(`tab-${name}-${color}`, () => svg(P[name], color, 2))

// —— 通用小图标 ——
export const ICONS = {
  bell: (c: string) => svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>', c),
  setting: (c: string) => svg('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2.8 2.8-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21h-4v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1L4.2 17l.1-.1a1.6 1.6 0 0 0 .3-1.8A1.6 1.6 0 0 0 3 14H3v-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8L4.3 7 7.1 4.2l.1.1a1.6 1.6 0 0 0 1.8.3A1.6 1.6 0 0 0 10 3.1V3h4v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1L19.7 7l-.1.1a1.6 1.6 0 0 0-.3 1.8 1.6 1.6 0 0 0 1.5 1h.2v4h-.2a1.6 1.6 0 0 0-1.4 1Z"/>', c),
  home: (c: string) => svg('<path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/>', c),
  star: (c: string) => svg('<path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.2l5.9-.9L12 3Z"/>', c),
  card: (c: string) => svg('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/>', c),
  flash: (c: string) => svg('<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>', c),
  credit: (c: string) => svg('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>', c),
  plus: (c: string) => svg('<path d="M4 12h16M12 4v16"/>', c, 2),
  wallet: (c: string) => svg('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>', c),
  train: (c: string) => svg('<path d="M5 17h14M7 17l2-8h6l2 8M9 9V6h6v3"/>', c),
  funnel: (c: string) => svg('<path d="M3 5h18l-7 8v6l-4 2v-8L3 5z"/>', c, 2),
  clock: (c: string) => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', c),
  pen: (c: string) => svg('<path d="M4 20h4l10-10-4-4L4 16v4ZM14 6l4 4"/>', c)
}

// —— 记一笔分类图标（极简线性，跟随选中态换色）——
const CAT_ICONS: Record<string, string> = {
  food: '<path d="M6 3v7a2.5 2.5 0 0 0 5 0V3M8.5 12v9M17 3c-2 2-2.5 5-2.5 8h5c0-3-.5-6-2.5-8M17 11v10"/>',
  bus: '<path d="M5 16h14M7 16l2-7h6l2 7M9 9V6h6v3"/>',
  bag: '<path d="M6 8h12l1 12H5L6 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
  home: '<path d="M3 11 12 4l9 7M5 10v10h14V10"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/>',
  medical: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 7v10M7 12h10"/>',
  wallet: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M16 14h2"/>',
  edu: '<path d="M3 8 12 4l9 4-9 4-9-4ZM6 10v6c0 1 3 3 6 3s6-2 6-3v-6"/>',
  more: '<circle cx="6" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="18" cy="18" r="1.6"/>'
}

export const catIcon = (name: string, color: string): string =>
  build(`cat-${name}-${color}`, () => svg(CAT_ICONS[name] || CAT_ICONS.more, color))

export function uiIcon(name: keyof typeof ICONS, color: string): string {
  return build(`ui-${name}-${color}`, () => ICONS[name](color))
}
