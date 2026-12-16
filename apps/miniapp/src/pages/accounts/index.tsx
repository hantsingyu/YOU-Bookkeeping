import { useDidShow, showToast, showModal, navigateTo } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  getPorts,
  format,
  DEFAULT_CURRENCY,
  type Account,
  type AccountType
} from '@youzhang/core'
import './index.scss'

/** 账户类型展示映射 */
const TYPE_LABEL: Record<AccountType, string> = {
  cash: '现金',
  debit: '储蓄卡',
  credit: '信用卡',
  investment: '投资',
  other: '其他'
}

/** 无云环境时的演示数据，确保界面可见可验收 */
const DEMO_ACCOUNTS: Account[] = [
  {
    _id: 'demo_cash',
    userId: 'demo',
    createdAt: 1,
    updatedAt: 1,
    deleted: false,
    name: '现金',
    type: 'cash',
    balance: '328.50',
    openingBalance: '200',
    currency: DEFAULT_CURRENCY,
    hidden: false,
    order: 0
  },
  {
    _id: 'demo_debit',
    userId: 'demo',
    createdAt: 2,
    updatedAt: 2,
    deleted: false,
    name: '招商银行',
    type: 'debit',
    balance: '12450.00',
    openingBalance: '10000',
    currency: DEFAULT_CURRENCY,
    hidden: false,
    order: 1
  },
  {
    _id: 'demo_credit',
    userId: 'demo',
    createdAt: 3,
    updatedAt: 3,
    deleted: false,
    name: '信用卡',
    type: 'credit',
    balance: '-860.30',
    openingBalance: '0',
    currency: DEFAULT_CURRENCY,
    hidden: false,
    order: 2
  }
]

export default function Accounts() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [demo, setDemo] = useState(false)
  const [demoReason, setDemoReason] = useState('')
  const [total, setTotal] = useState('0')

  const load = async () => {
    try {
      const res = await getModules().account.list({ pageSize: 100 })
      setDemo(false)
      setDemoReason('')
      applyAccounts(res.items)
    } catch (e) {
      // 云环境未就绪时用演示数据，并给出真实原因，便于在开发者工具里定位
      const detail = e instanceof Error ? e.message : String(e)
      let reason = detail
      try {
        await getModules().account.ping()
        reason = `云服务已连接，但读取账户失败：${detail}`
      } catch {
        reason = `云函数未连接：${detail}`
      }
      console.warn('[账户] 云服务不可用', detail)
      setDemo(true)
      setDemoReason(reason)
      applyAccounts(DEMO_ACCOUNTS)
    }
  }

  const applyAccounts = (list: Account[]) => {
    const visible = list.filter((a) => !a.hidden)
    setAccounts(visible)
    const sum = visible
      .filter((a) => a.type !== 'credit')
      .reduce((acc, a) => {
        // 用内核 format 无法累加，这里仅做展示合计；精确累加由云函数负责
        return acc + Number(a.balance || '0')
      }, 0)
    setTotal(sum.toFixed(2))
  }

  useDidShow(() => {
    load()
  })

  const goForm = (id?: string) => {
    navigateTo({ url: `/pages/account-form/index${id ? `?id=${id}` : ''}` })
  }

  const toggleHide = async (account: Account) => {
    if (demo) {
      showToast({ title: '演示模式不可修改', icon: 'none' })
      return
    }
    try {
      await getModules().account.update(account._id, { hidden: !account.hidden })
      showToast({ title: '已更新', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '操作失败', icon: 'none' })
      console.error('[账户] 隐藏失败', e)
    }
  }

  const remove = async (account: Account) => {
    if (demo) {
      showToast({ title: '演示模式不可删除', icon: 'none' })
      return
    }
    const confirm = await showModal({
      title: '删除账户',
      content: `确定删除「${account.name}」？记录将移入回收站，30 天内可还原。`
    })
    if (!confirm.confirm) return
    try {
      await getModules().account.remove(account._id)
      showToast({ title: '已移入回收站', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '删除失败', icon: 'none' })
      console.error('[账户] 删除失败', e)
    }
  }

  return (
    <View className='page'>
      {demo && (
        <View className='demo-tip'>
          <Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text>
          {demoReason ? (
            <Text className='demo-tip-reason'>{demoReason.slice(0, 90)}</Text>
          ) : null}
        </View>
      )}
      <View className='summary'>
        <Text className='summary-label'>净资产合计</Text>
        <Text className='summary-value'>¥ {format(total)}</Text>
        <Text className='summary-sub'>共 {accounts.length} 个账户</Text>
      </View>

      <View className='list'>
        {accounts.map((a) => (
          <View className='acc-card' key={a._id}>
            <View className='acc-main' onClick={() => goForm(a._id)}>
              <View className='acc-icon'>
                <Text className='acc-icon-text'>{TYPE_LABEL[a.type].slice(0, 1)}</Text>
              </View>
              <View className='acc-info'>
                <Text className='acc-name'>{a.name}</Text>
                <Text className='acc-type'>{TYPE_LABEL[a.type]}</Text>
              </View>
              <Text className={`acc-balance ${a.balance.startsWith('-') ? 'negative' : ''}`}>
                ¥ {format(a.balance)}
              </Text>
            </View>
            <View className='acc-actions'>
              <Text className='action' onClick={() => goForm(a._id)}>编辑</Text>
              <Text className='action' onClick={() => toggleHide(a)}>隐藏</Text>
              <Text className='action danger' onClick={() => remove(a)}>删除</Text>
            </View>
          </View>
        ))}
        {accounts.length === 0 && (
          <View className='empty'>
            <Text className='empty-text'>还没有账户，点击下方按钮添加</Text>
          </View>
        )}
      </View>

      <View className='add-btn' onClick={() => goForm()}>
        <Text className='add-btn-text'>+ 新增账户</Text>
      </View>
    </View>
  )
}
