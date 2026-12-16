/**
 * 把 @youzhang/core 的构建产物实体复制进各云函数的 node_modules。
 *
 * 背景：微信云函数上传时只打包函数自身目录，pnpm 的软链与 file: 依赖
 * 在云端安装会失效。因此在 build 之后、部署之前，把 core/dist 以实体
 * 目录形式放进每个云函数的 node_modules/@youzhang/core。
 *
 * 用法：node scripts/sync-core.js
 */
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const coreDist = path.join(root, 'packages', 'core', 'dist')
const cfDir = path.join(root, 'packages', 'cloud-functions')

if (!fs.existsSync(coreDist)) {
  console.error('[sync-core] 未找到 packages/core/dist，请先执行 pnpm --filter @youzhang/core build')
  process.exit(1)
}

// 需要内核的云函数目录（含 shared 适配层）
const targets = fs
  .readdirSync(cfDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(cfDir, entry.name, 'index.js')))
  .map((entry) => path.join(cfDir, entry.name))

let copied = 0
for (const target of targets) {
  const dest = path.join(target, 'node_modules', '@youzhang', 'core')
  // 先清空旧副本，再递归复制整个 dist（含 types/utils/config/api/domain 子目录）
  if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true })
  fs.cpSync(coreDist, dest, { recursive: true })
  // 写一个最小 package.json，确保 Node 以 CommonJS 解析 dist/index.js
  fs.writeFileSync(
    path.join(dest, 'package.json'),
    JSON.stringify({ name: '@youzhang/core', version: '0.1.0', main: 'index.js' }, null, 2)
  )
  copied++
  console.log(`[sync-core] ${path.relative(root, dest)}`)
}

console.log(`[sync-core] 完成，已同步 ${copied} 个云函数`)
