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
  Paginated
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
}

/** 一次性构造全部模块 API，挂到内核实例上 */
export function createModuleApis(client: ApiClient) {
  return {
    account: new AccountApi(client),
    category: new CategoryApi(client),
    bill: new BillApi(client),
    report: new ReportApi(client),
    backup: new BackupApi(client),
    recycle: new RecycleApi(client)
  }
}

export type ModuleApis = ReturnType<typeof createModuleApis>
