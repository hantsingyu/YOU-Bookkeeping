/**
 * 打包云函数到小程序工程，供微信开发者工具直接「上传并部署」。
 *
 * 微信云函数上传时只打包函数自身目录，因此：
 *  1. 把 packages/cloud-functions/shared 实体复制进每个云函数的 ./shared
 *  2. 把 index.js 里的 require('../shared') 改写为 require('./shared')
 *  3. 把 core/dist 复制进每个云函数的 ./shared/core，并把公共库里的
 *     require('@youzhang/core') 改写为 require('./core')
 *
 * 这样云函数唯一的外部依赖只有 package.json 中的 wx-server-sdk，
 * 上传时用「云端安装依赖」即可，不会被云端 npm install 清掉本地内核副本。
 *
 * 产物目录：apps/miniapp/dist/cloudfunctions/<name>/
 * 微信开发者工具导入的是 dist 目录，cloudfunctionRoot: "cloudfunctions/" 指向此处。
 * dist 每次 build 会被清空，因此本脚本需在 build 之后运行（已接入 miniapp 的 build）。
 *
 * 用法：node scripts/pack-cloudfunctions.js
 */
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const srcCf = path.join(root, 'packages', 'cloud-functions')
const sharedDir = path.join(srcCf, 'shared')
const coreDist = path.join(root, 'packages', 'core', 'dist')
const outRoot = path.join(root, 'apps', 'miniapp', 'dist', 'cloudfunctions')

if (!fs.existsSync(coreDist)) {
  console.error('[pack] 未找到 packages/core/dist，请先执行 pnpm --filter @youzhang/core build')
  process.exit(1)
}

// 需要部署的业务云函数（shared 不是独立云函数，仅作为公共库被打包进去）
const functions = ['auth', 'bill', 'account', 'category', 'budget', 'project', 'finance', 'recycle-bin']

function copyDir(src, dest) {
  if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true })
  fs.mkdirSync(dest, { recursive: true })
  fs.cpSync(src, dest, { recursive: true })
}

let packed = 0
for (const name of functions) {
  const src = path.join(srcCf, name)
  const indexSrc = path.join(src, 'index.js')
  const pkgSrc = path.join(src, 'package.json')
  if (!fs.existsSync(indexSrc) || !fs.existsSync(pkgSrc)) {
    console.warn(`[pack] 跳过 ${name}：缺少 index.js 或 package.json`)
    continue
  }

  const dest = path.join(outRoot, name)
  fs.mkdirSync(dest, { recursive: true })

  // 1. index.js：改写公共库引用路径 ../shared -> ./shared
  let code = fs.readFileSync(indexSrc, 'utf8')
  code = code.replace(/require\(['"]\.\.\/shared['"]\)/g, "require('./shared')")
  fs.writeFileSync(path.join(dest, 'index.js'), code)

  // 2. package.json 原样复制（仅 wx-server-sdk 一个外部依赖）
  fs.copyFileSync(pkgSrc, path.join(dest, 'package.json'))

  // 3. 公共库实体（清掉旧构建遗留的 shared/node_modules 副本）
  const sharedDest = path.join(dest, 'shared')
  copyDir(sharedDir, sharedDest)
  const staleSharedModules = path.join(sharedDest, 'node_modules')
  if (fs.existsSync(staleSharedModules)) {
    fs.rmSync(staleSharedModules, { recursive: true, force: true })
  }

  // 4. 内核实体随函数上传：放在 shared/core（不是 node_modules），
  //    避免云端 npm install 覆盖；同时清理旧的 node_modules 副本。
  const coreDest = path.join(sharedDest, 'core')
  copyDir(coreDist, coreDest)
  fs.writeFileSync(
    path.join(coreDest, 'package.json'),
    JSON.stringify({ name: '@youzhang/core', version: '0.1.0', main: 'index.js' }, null, 2)
  )
  const staleModules = path.join(dest, 'node_modules')
  if (fs.existsSync(staleModules)) fs.rmSync(staleModules, { recursive: true, force: true })

  // 5. 公共库内 @youzhang/core 的引用改为本地 shared/core
  for (const file of fs.readdirSync(sharedDest)) {
    if (!file.endsWith('.js')) continue
    const fileDest = path.join(sharedDest, file)
    const srcText = fs.readFileSync(fileDest, 'utf8')
    const rewritten = srcText.replace(
      /require\(['"]@youzhang\/core['"]\)/g,
      "require('./core')"
    )
    if (rewritten !== srcText) fs.writeFileSync(fileDest, rewritten)
  }

  packed++
  console.log(`[pack] ${path.relative(root, dest)}`)
}

console.log(`[pack] 完成，已打包 ${packed} 个云函数到 ${path.relative(root, outRoot)}`)
