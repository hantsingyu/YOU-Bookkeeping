# YOU账

记账小程序 + 鸿蒙 App 工程。一套共享内核，两端复用。

## 技术栈
Taro 4 (React 18 + TypeScript) · pnpm Monorepo · Turborepo · 腾讯云开发 CloudBase

## 目录结构
```
packages/
  core/               @youzhang/core —— 纯 TS 共享内核（金额/日期/农历/类型/API 抽象/领域逻辑：余额重算/软删除/报表聚合）
  cloud-functions/
    shared/           云函数公共库（response/context/guard/db/constants/money/ledger）
    auth/             登录票据
    bill/             流水 CRUD（T1 样板，已接公共库）
scripts/
  sync-core.js        构建后把 core/dist 实体复制进各云函数 node_modules
apps/
  miniapp/            微信小程序（Taro）
docs/                 规划文档
```

## 快速开始
```bash
corepack enable
pnpm install
pnpm build                       # 构建全部（先 core，再 miniapp）
pnpm build:cloud                 # 构建 core 并同步到各云函数（部署云函数前执行）
pnpm --filter @youzhang/miniapp dev:weapp   # 小程序开发模式监听
```

编译完成后，用微信开发者工具打开 `apps/miniapp/dist` 即可预览。

## 设计原则
- **内核纯 TS**：`packages/core` 不含任何平台 API。网络/存储/登录能力通过 `PlatformPorts` 注入。
- **两端复用**：小程序已在 `apps/miniapp/src/platform` 实现端口注入；鸿蒙端在 P4 实现同名端口即可复用全部内核逻辑。
- **金额安全**：金额一律用字符串传递，`decimal.js` 计算，杜绝浮点误差。
- **开源合规**：所有第三方组件登记于 `THIRD_PARTY_NOTICES.md`。

## 验证状态（2026-12-16）
- `pnpm build`：通过（2/2 任务，core → miniapp 编排正确）
- `pnpm typecheck`：通过（3/3 任务）
- `pnpm build:cloud`：通过，core/dist 递归同步到 auth/bill/shared 共 3 处
- 运行时冒烟：余额重算、30 天回收站快照、decimal 占比、bill.list(code=0) 均正确
- 小程序产物：`apps/miniapp/dist/`（app.js / app.json / app.wxss / pages/index/* 齐全）
- 仅剩 vendors.js 体积警告（383 KiB，含 decimal/dayjs/lunar），非错误

> 云函数本地 `require('wx-server-sdk')` 会报 MODULE_NOT_FOUND 属正常——该 SDK 由微信云函数运行时提供，本地未安装。`node --check` 语法检查全部通过。

## 在微信开发者工具中预览
1. 用开发者工具「导入项目」，目录选择 `apps/miniapp/dist`。
2. AppID 可先用测试号；正式开发填自己的 AppID 并在云开发控制台创建环境。
3. 云环境 ID 配置见 `.env.example`。

## 阶段进度
- [x] P0 基础工程（已完成并验证通过）
- [x] P1-T1 内核底座与云函数公共库（已完成并验证通过）
- [x] P1-T2 账户管理（已完成并验证通过）
- [ ] P1 MVP 闭环：账户/分类/流水/报表/备份/回收站（进行中：账户✓）
- [ ] P2 进阶：预算/项目/票夹
- [ ] P3 完整：倒数日/信用/社保/理财/会员/导入导出
- [ ] P4 鸿蒙适配

详见 `YOU账-开发规划与排期.md`。
