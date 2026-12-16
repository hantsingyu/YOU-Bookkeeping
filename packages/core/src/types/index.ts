/**
 * YOU账全局类型定义
 * 对齐 PRD 14 模块，所有实体共享基础字段。
 * 纯类型，无运行时依赖。
 */

/** 所有数据实体的公共字段 */
export interface BaseEntity {
  _id: string
  userId: string
  createdAt: number
  updatedAt: number
  /** 软删除标记，一切删除走回收站 */
  deleted: boolean
}

/** 收支类型 */
export type BillType = 'expense' | 'income' | 'transfer'

/** 账户类型 */
export type AccountType =
  | 'cash'
  | 'debit'
  | 'credit'
  | 'investment'
  | 'social'
  | 'other'

/** 流水（PRD 2.1） */
export interface Bill extends BaseEntity {
  amount: string
  type: BillType
  accountId: string
  /** 转账时为目标账户 */
  toAccountId?: string
  categoryId: string
  projectId?: string
  happenedAt: number
  note?: string
  source?: 'manual' | 'import' | 'system'
}

/** 账户（PRD 2.2） */
export interface Account extends BaseEntity {
  name: string
  type: AccountType
  /** 金额一律以字符串存储，配合 decimal 精确计算 */
  balance: string
  /** 期初余额，余额重算的基准；缺省时按 0 处理 */
  openingBalance?: string
  currency: string
  hidden: boolean
  order: number
}

/** 分类（PRD 2.3） */
export interface Category extends BaseEntity {
  name: string
  type: 'expense' | 'income'
  parentId: string | null
  order: number
  enabled: boolean
  /** 系统内置分类 ID 形如 SYS_E_001 */
  system: boolean
}

/** 预算周期（PRD 2.6） */
export type BudgetPeriod = 'month' | 'year' | 'custom'

/** 预算（PRD 2.6）：流水支出驱动进度，删除进回收站 */
export interface Budget extends BaseEntity {
  name: string
  period: BudgetPeriod
  /** 预算金额（字符串 + decimal） */
  amount: string
  /** 限定分类（可选，存分类 ID） */
  categoryId?: string
  /** 限定项目（可选，存项目 ID） */
  projectId?: string
  /** 预警阈值百分比，达到即「接近上限」，默认 80 */
  warnThreshold: number
  /** 周期起止时间戳 */
  startDate: number
  endDate: number
  order: number
  enabled: boolean
  /** 以下为 cloud list 时按流水实时计算的派生字段，演示数据可直接携带 */
  used?: string
  remaining?: string
  /** 执行率，如 72 表示 72% */
  percent?: number
}

/** 项目状态（由起止日期与归档标记派生） */
export type ProjectStatus = 'active' | 'upcoming' | 'overdue' | 'archived'

/** 项目（PRD 2.5）：流水归集、进度追踪、归档 */
export interface Project extends BaseEntity {
  name: string
  startDate: number
  endDate: number
  /** 预算总额（字符串 + decimal） */
  budget: string
  /** 参与账户 ID 列表 */
  accountIds: string[]
  archived: boolean
  order: number
  /** 以下为 cloud list 时按流水实时计算的派生字段 */
  spent?: string
  remaining?: string
  billCount?: number
  status?: ProjectStatus
}

/* ============ 理财保险中心（PRD 2.9） ============ */

/** 收益测算口径：单利 / 复利 / 到期一次性还本付息 */
export type YieldMethod = 'simple' | 'compound' | 'maturity'

/** 理财/险种类别 scope：finance=理财产品类别，insurance=险种 */
export type FinanceCategoryScope = 'finance' | 'insurance'

/**
 * 理财保险类别（默认种子 + 自定义），对齐分类管理的增删改排序启停。
 * 理财类别与险种共用一张表，用 scope 区分。
 */
export interface FinanceCategory extends BaseEntity {
  name: string
  scope: FinanceCategoryScope
  order: number
  enabled: boolean
  /** 系统默认种子 ID，形如 SYS_FIN_001 / SYS_INS_001 */
  system: boolean
  sysId?: string
}

/**
 * 理财产品 / 保单（统一实体，用 kind 区分）。
 * 固定收益型有 annualRate/termMonths/maturityDate；基本信息型仅记买入信息。
 * 保单额外有 insured/coverage/premium/payDay/beneficiaries/claims/attachments。
 */
export type FinanceKind = 'investment' | 'insurance'
/** 产品状态：持有中 / 已到期 / 已赎回 / 已退保 / 已归档 */
export type FinanceStatus = 'holding' | 'matured' | 'redeemed' | 'surrendered' | 'archived'

export interface FinanceProduct extends BaseEntity {
  kind: FinanceKind
  /** 产品名称 / 项目名称 / 保单名称 */
  name: string
  /** 类别 ID（理财类别或险种） */
  categoryId: string
  /** 买入平台 / 保险公司 / 销售渠道 */
  platform: string
  /** 初始买入金额（字符串 + decimal） */
  initialAmount: string
  /** 当前持仓金额（手动更新，字符串） */
  currentAmount: string
  /** 买入日期时间戳 */
  buyDate: number
  status: FinanceStatus
  order: number
  currency: string
  note?: string

  /* —— 固定收益型专属（预期收益基本固定的产品）—— */
  /** 预期年化收益率，如 "2.85" 表示 2.85% */
  annualRate?: string
  /** 存期（月），如 36 表示 3 年 */
  termMonths?: number
  /** 到期日时间戳 */
  maturityDate?: number
  /** 收益测算口径；到期还本付息类产品默认 maturity */
  yieldMethod?: YieldMethod

  /* —— 基本信息型专属 —— */
  /** 买入平台细项（股票代码/基金代码等），如 600519 */
  code?: string

  /* —— 保单专属（PRD 保险）—— */
  /** 被保人 */
  insured?: string
  /** 保额 */
  coverage?: string
  /** 年度保费 */
  premium?: string
  /** 缴费日，如 "06-15" */
  payDay?: string
  /** 保障到期日时间戳 */
  expiryDate?: number
  /** 受益人标签（一个受益人一个文字标签） */
  beneficiaries?: string[]
  /** 理赔流程文字记录 */
  claims?: FinanceClaim[]
  /** 保单附件（云存储 fileID） */
  attachments?: FinanceAttachment[]
}

/** 理赔文字流程记录 */
export interface FinanceClaim {
  date: number
  text: string
}

/** 保单附件（走云存储） */
export interface FinanceAttachment {
  name: string
  /** 云存储 fileID 或临时链接 */
  fileId: string
  /** 文件大小字节 */
  size?: number
  /** 后缀：PDF / JPG 等 */
  ext?: string
  uploadedAt: number
}

/** 持仓金额变动历史（每次手动更新记一条） */
export interface HoldingUpdate extends BaseEntity {
  productId: string
  /** 更新后的持仓金额 */
  amount: string
  /** 更新说明 */
  note?: string
  happenedAt: number
}

/** 汇总统计（理财主页 / 保险主页 Hero） */
export interface FinanceSummary {
  /** 当前持仓总市值 / 累计保额 */
  total: string
  /** 累计投入本金 */
  invested: string
  /** 累计收益/浮盈（total - invested） */
  gain: string
  /** 产品总数 */
  count: number
  /** 即将到期（含到期提醒）数量 */
  maturingCount: number
  /** 固定收益型数量（理财用） */
  fixedCount?: number
  /** 基本信息型数量（理财用） */
  basicCount?: number
  /** 待缴费数量（保单用） */
  pendingCount?: number
  /** 本年度保费合计（保单用） */
  annualPremium?: string
}

/** 收益测算结果（多口径） */
export interface YieldProjection {
  method: YieldMethod
  /** 预估收益金额 */
  interest: string
  /** 预估到期本息合计 */
  total: string
}

/** 用户（由自定义登录 Ticket 映射两端 UID） */
export interface UserProfile {
  uid: string
  nickname?: string
  avatarUrl?: string
  createdAt: number
}

/** 云函数统一返回结构 */
export interface CloudResult<T = unknown> {
  code: number
  message: string
  data: T
}

/** 回收项（PRD 6：一切删除统一进回收站） */
export interface RecycleItem extends BaseEntity {
  /** 原模块标识，如 account / bill / category */
  module: string
  /** 原记录在业务集合中的 _id */
  originalId: string
  /** 删除时的完整数据快照（JSON 字符串） */
  snapshot: string
  /** 列表摘要信息 */
  summary: string
  deletedAt: number
  expiresAt: number
  /** 删除来源：手动 / 级联 / 系统清理 */
  deleteSource?: 'manual' | 'cascade' | 'system'
  /** 关联影响说明（如「连带 3 条流水」） */
  relatedImpact?: string
  restoreState: 'pending' | 'restored'
}

/** 备份记录（PRD 5.2） */
export interface BackupRecord extends BaseEntity {
  /** 自动 / 手动 / 批量变更前的预备份 */
  type: 'auto' | 'manual' | 'pre-change'
  /** 存储位置（云存储 fileID） */
  location: string
  /** 加密方式，none 表示未加密 */
  encryption: 'none' | 'password'
  /** 数据校验和（SHA-256） */
  checksum: string
  /** 覆盖的集合范围 */
  collections: string[]
  itemCount: number
  sizeBytes: number
}

/** 列表查询通用参数（端云共用） */
export interface ListQuery {
  page?: number
  pageSize?: number
  keyword?: string
  from?: number
  to?: number
  accountId?: string
  categoryId?: string
  /** 分类列表按收支类型过滤（category.list 使用） */
  type?: 'expense' | 'income'
  /** 项目列表按状态分段过滤（project.list 使用） */
  status?: 'active' | 'archived' | 'all'
  /** 理财保险：产品类型过滤 investment/insurance */
  kind?: FinanceKind
  /** 理财保险：类别 scope 过滤 finance/insurance */
  scope?: FinanceCategoryScope
  includeDeleted?: boolean
}

/** 分页结果 */
export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/** 分类占比（报表 T5） */
export interface CategoryShare {
  categoryId: string
  categoryName: string
  amount: string
  /** 百分比，形如 "35.20" */
  percentage: string
}

/** 收支趋势点 */
export interface TrendPoint {
  /** 时间桶键：按日为 YYYY-MM-DD，按月为 YYYY-MM */
  key: string
  income: string
  expense: string
  /** 净额 = 收入 - 支出 */
  net: string
}

/** 账户分布点 */
export interface AccountShare {
  accountId: string
  accountName: string
  balance: string
}

/** 报表聚合结果 */
export interface ReportSummary {
  totalIncome: string
  totalExpense: string
  net: string
  byCategory: CategoryShare[]
  trend: TrendPoint[]
  byAccount: AccountShare[]
}
