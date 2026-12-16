/**
 * 云函数客户端 —— 基于注入的 CloudPort，端无关
 * 统一处理 code 校验与错误抛出，并提供分模块强类型 API。
 */
import type { CloudPort } from './ports'
import type {
  CloudResult,
  Account,
  Bill,
  Category,
  RecycleItem,
  BackupRecord,
  ReportSummary,
  ListQuery,
  Paginated,
  Budget,
  Project,
  FinanceProduct,
  FinanceCategory,
  FinanceSummary,
  HoldingUpdate,
  YieldProjection,
  YieldMethod
} from '../types'
import { ERROR_CODE } from '../config/constants'
import type { TrendGranularity } from '../domain/report'

export class ApiError extends Error {
  constructor(
    public code: number,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** 通用云函数调用（返回 data 部分，code 非 0 自动抛 ApiError） */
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

/** 统一约定：所有云函数以 action 字段分发，data 为业务参数 */
type Action = Record<string, unknown> & { action: string }

export class AccountApi {
  constructor(private client: ApiClient) {}
  /** 连通性探测：不访问数据库，用于区分云函数未部署与数据读取失败 */
  ping(): Promise<{ uid: string; env: string; time: number }> {
    return this.client.call('account', { action: 'ping' } as Action)
  }
  list(query: ListQuery = {}): Promise<Paginated<Account>> {
    return this.client.call('account', { action: 'list', ...query } as Action)
  }
  create(data: Partial<Account>): Promise<Account> {
    return this.client.call('account', { action: 'create', data } as Action)
  }
  update(id: string, data: Partial<Account>): Promise<Account> {
    return this.client.call('account', { action: 'update', id, data } as Action)
  }
  remove(id: string): Promise<void> {
    return this.client.call('account', { action: 'remove', id } as Action)
  }
  adjustBalance(id: string, amount: string, note?: string): Promise<Account> {
    return this.client.call('account', {
      action: 'adjustBalance', id, amount, note
    } as Action)
  }
}

export class CategoryApi {
  constructor(private client: ApiClient) {}
  list(query: ListQuery = {}): Promise<Category[]> {
    return this.client.call('category', { action: 'list', ...query } as Action)
  }
  initDefaults(): Promise<number> {
    return this.client.call('category', { action: 'initDefaults' } as Action)
  }
  create(data: Partial<Category>): Promise<Category> {
    return this.client.call('category', { action: 'create', data } as Action)
  }
  update(id: string, data: Partial<Category>): Promise<Category> {
    return this.client.call('category', { action: 'update', id, data } as Action)
  }
  remove(id: string): Promise<void> {
    return this.client.call('category', { action: 'remove', id } as Action)
  }
  /** 批量排序：items 为 [{id, order}] */
  reorder(items: { id: string; order: number }[]): Promise<{ updated: number }> {
    return this.client.call('category', { action: 'reorder', items } as Action)
  }
}

export class BillApi {
  constructor(private client: ApiClient) {}
  list(query: ListQuery = {}): Promise<Paginated<Bill>> {
    return this.client.call('bill', { action: 'list', ...query } as Action)
  }
  create(data: Partial<Bill>): Promise<Bill> {
    return this.client.call('bill', { action: 'create', data } as Action)
  }
  update(id: string, data: Partial<Bill>): Promise<Bill> {
    return this.client.call('bill', { action: 'update', id, data } as Action)
  }
  remove(id: string): Promise<void> {
    return this.client.call('bill', { action: 'remove', id } as Action)
  }
}

export class BudgetApi {
  constructor(private client: ApiClient) {}
  /** 列表：云函数按流水实时计算 used/remaining/percent */
  list(query: ListQuery = {}): Promise<Budget[]> {
    return this.client.call('budget', { action: 'list', ...query } as Action)
  }
  create(data: Partial<Budget>): Promise<Budget> {
    return this.client.call('budget', { action: 'create', data } as Action)
  }
  update(id: string, data: Partial<Budget>): Promise<Budget> {
    return this.client.call('budget', { action: 'update', id, data } as Action)
  }
  remove(id: string): Promise<void> {
    return this.client.call('budget', { action: 'remove', id } as Action)
  }
  /** 周期自动续期：把已结束的周期顺延到下一个周期 */
  renew(): Promise<{ renewed: number }> {
    return this.client.call('budget', { action: 'renew' } as Action)
  }
}

export class ProjectApi {
  constructor(private client: ApiClient) {}
  /** 列表：云函数按归集流水实时计算 spent/billCount/status */
  list(query: ListQuery = {}): Promise<Project[]> {
    return this.client.call('project', { action: 'list', ...query } as Action)
  }
  create(data: Partial<Project>): Promise<Project> {
    return this.client.call('project', { action: 'create', data } as Action)
  }
  update(id: string, data: Partial<Project>): Promise<Project> {
    return this.client.call('project', { action: 'update', id, data } as Action)
  }
  remove(id: string): Promise<void> {
    return this.client.call('project', { action: 'remove', id } as Action)
  }
  /** 归档（软归档，仍可查报表） */
  archive(id: string, archived = true): Promise<Project> {
    return this.client.call('project', { action: 'archive', id, archived } as Action)
  }
}

/** 理财保险中心 API（产品/保单 + 类别/险种 + 持仓历史） */
export class FinanceApi {
  constructor(private client: ApiClient) {}

  /** 初始化默认类别种子（理财类别 + 险种），幂等 */
  initDefaults(): Promise<{ created: number }> {
    return this.client.call('finance', { action: 'initDefaults' } as Action)
  }

  /** 类别/险种列表：scope='finance' 理财类别，'insurance' 险种 */
  listCategories(scope?: 'finance' | 'insurance'): Promise<FinanceCategory[]> {
    return this.client.call('finance', { action: 'categoryList', scope } as Action)
  }
  createCategory(data: Partial<FinanceCategory>): Promise<FinanceCategory> {
    return this.client.call('finance', { action: 'categoryCreate', data } as Action)
  }
  updateCategory(id: string, data: Partial<FinanceCategory>): Promise<FinanceCategory> {
    return this.client.call('finance', { action: 'categoryUpdate', id, data } as Action)
  }
  reorderCategories(items: { id: string; order: number }[]): Promise<{ updated: number }> {
    return this.client.call('finance', { action: 'categoryReorder', items } as Action)
  }
  removeCategory(id: string): Promise<void> {
    return this.client.call('finance', { action: 'categoryRemove', id } as Action)
  }

  /** 产品/保单列表：kind='investment' 理财，'insurance' 保单 */
  list(query: ListQuery = {}): Promise<FinanceProduct[]> {
    return this.client.call('finance', { action: 'list', ...query } as Action)
  }
  create(data: Partial<FinanceProduct>): Promise<FinanceProduct> {
    return this.client.call('finance', { action: 'create', data } as Action)
  }
  update(id: string, data: Partial<FinanceProduct>): Promise<FinanceProduct> {
    return this.client.call('finance', { action: 'update', id, data } as Action)
  }
  remove(id: string): Promise<void> {
    return this.client.call('finance', { action: 'remove', id } as Action)
  }

  /** 汇总统计（Hero）：按 kind */
  summary(kind: 'investment' | 'insurance'): Promise<FinanceSummary> {
    return this.client.call('finance', { action: 'summary', kind } as Action)
  }

  /** 持仓金额变动历史 */
  listUpdates(productId: string): Promise<HoldingUpdate[]> {
    return this.client.call('finance', { action: 'updateList', productId } as Action)
  }
  addUpdate(data: Partial<HoldingUpdate>): Promise<HoldingUpdate> {
    return this.client.call('finance', { action: 'updateAdd', data } as Action)
  }

  /** 收益测算（多口径），端侧也可直接用内核 projectYield；此处供云侧复用 */
  projectYield(
    principal: string,
    annualRate: string,
    years: number,
    method: YieldMethod
  ): Promise<YieldProjection> {
    return this.client.call('finance', {
      action: 'projectYield', principal, annualRate, years, method
    } as Action)
  }
}

export class ReportApi {
  constructor(private client: ApiClient) {}
  summary(from: number, to: number, granularity: TrendGranularity = 'day'): Promise<ReportSummary> {
    return this.client.call('report', { action: 'summary', from, to, granularity } as Action)
  }
}

export class BackupApi {
  constructor(private client: ApiClient) {}
  list(): Promise<BackupRecord[]> {
    return this.client.call('data-manager', { action: 'backupList' } as Action)
  }
  create(type: 'auto' | 'manual' | 'pre-change' = 'manual'): Promise<BackupRecord> {
    return this.client.call('data-manager', { action: 'backupCreate', type } as Action)
  }
  restore(backupId: string): Promise<void> {
    return this.client.call('data-manager', { action: 'restore', backupId } as Action)
  }
}

export class RecycleApi {
  constructor(private client: ApiClient) {}
  list(module?: string): Promise<RecycleItem[]> {
    return this.client.call('recycle-bin', { action: 'list', module } as Action)
  }
  restore(id: string, strategy?: 'overwrite' | 'rename' | 'cancel'): Promise<void> {
    return this.client.call('recycle-bin', { action: 'restore', id, strategy } as Action)
  }
  purge(id: string): Promise<void> {
    return this.client.call('recycle-bin', { action: 'purge', id } as Action)
  }
  /** 清空回收站：物理移除当前用户全部回收项 */
  empty(): Promise<{ removed: number }> {
    return this.client.call('recycle-bin', { action: 'empty' } as Action)
  }
}

/** 一次性构造全部模块 API，挂到内核实例上 */
export function createModuleApis(client: ApiClient) {
  return {
    account: new AccountApi(client),
    category: new CategoryApi(client),
    bill: new BillApi(client),
    budget: new BudgetApi(client),
    project: new ProjectApi(client),
    finance: new FinanceApi(client),
    report: new ReportApi(client),
    backup: new BackupApi(client),
    recycle: new RecycleApi(client)
  }
}

export type ModuleApis = ReturnType<typeof createModuleApis>
