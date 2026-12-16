import {
  useDidShow,
  showToast,
  showModal,
  showActionSheet,
  navigateTo,
  navigateBack
} from '@tarojs/taro'
import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  format,
  add,
  divide,
  multiply,
  DEFAULT_CURRENCY,
  ACCOUNT_CATEGORIES,
  ACCOUNT_TYPE_LABEL,
  categoryOf,
  summarizeAccounts,
  type Account,
  type AccountCategory
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

/** 演示数据：四类账户齐全，便于无云环境验收；含 1 个隐藏账户 */
const DEMO_ACCOUNTS: Account[] = [
  ['demo_bank', '招商银行', 'debit', '12450.00', 0, false],
  ['demo_wechat', '微信零钱', 'cash', '1280.00', 1, false],
  ['demo_alipay', '支付宝', 'cash', '2116.00', 2, false],
  ['demo_cash', '现金', 'cash', '328.50', 3, false],
  ['demo_credit', '信用卡', 'credit', '-860.30', 4, false],
  ['demo_huabei', '花呗', 'credit', '-1240.00', 5, false],
  ['demo_fund', '基金账户', 'investment', '8642.50', 6, false],
  ['demo_stock', '证券账户', 'investment', '5300.00', 7, false],
  ['demo_medical', '医疗保险', 'social', '3680.00', 8, false],
  ['demo_housing', '住房公积金', 'social', '12600.00', 9, false],
  ['demo_spare', '备用卡', 'debit', '500.00', 10, true]
].map((row, i) => ({
  _id: row[0] as string,
  userId: 'demo',
  createdAt: i + 1,
  updatedAt: i + 1,
  deleted: false,
  name: row[1] as string,
  type: row[2] as Account['type'],
  balance: row[3] as string,
  openingBalance: row[3] as string,
  currency: DEFAULT_CURRENCY,
  hidden: row[5] as boolean,
  order: row[4] as number
}))

/** 负号前置的金额文本：-¥2,100.30 / ¥12,450.00 */
function moneyText(v: string): string {
  const neg = v.startsWith('-')
  const abs = neg ? v.slice(1) : v
  return `${neg ? '-' : ''}¥${format(abs)}`
}

export default function Accounts() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [demo, setDemo] = useState(false)
  const [demoReason, setDemoReason] = useState('')
  const [editing, setEditing] = useState(false)
  const [filter, setFilter] = useState<AccountCategory | 'all'>('all')
  const [showHidden, setShowHidden] = useState(false)

  const load = async () => {
    try {
      const res = await getModules().account.list({ pageSize: 100 })
      setDemo(false)
      setDemoReason('')
      setAccounts(res.items)
    } catch (e) {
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
      setAccounts(DEMO_ACCOUNTS)
    }
  }

  useDidShow(() => {
    load()
  })

  const summary = summarizeAccounts(accounts)
  const hiddenCount = accounts.filter((a) => a.hidden).length
  const shown = accounts.filter((a) => showHidden || !a.hidden)
  const ratio = (() => {
    const total = add(summary.totalAsset, summary.totalLiability)
    if (Number(total) <= 0) return 0
    const pct = multiply(divide(summary.totalAsset, total), '100')
    return Math.max(0, Math.min(100, Number(pct)))
  })()

  const groups = ACCOUNT_CATEGORIES.map((meta) => {
    const items = shown
      .filter((a) => categoryOf(a.type) === meta.key)
      .sort((a, b) => a.order - b.order)
    const subtotal = items.reduce((s, a) => add(s, a.balance || '0'), '0')
    return { meta, items, subtotal }
  }).filter((g) => filter === 'all' || g.meta.key === filter)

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
      showToast({ title: account.hidden ? '已显示' : '已隐藏', icon: 'success' })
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

  /** 复用项目既有的「拖动」交互：点击手柄弹出动作面板，上下移动交换 order */
  const onDrag = async (account: Account, list: Account[], index: number) => {
    if (demo) {
      showToast({ title: '演示模式不可调整顺序', icon: 'none' })
      return
    }
    const res = await showActionSheet({
      itemList: ['上移一位', '下移一位', account.hidden ? '取消隐藏' : '隐藏账户', '删除账户']
    })
    const tap = res.tapIndex
    if (tap === undefined) return
    if (tap === 2) return toggleHide(account)
    if (tap === 3) return remove(account)
    const target = tap === 0 ? list[index - 1] : list[index + 1]
    if (!target) return
    try {
      await Promise.all([
        getModules().account.update(account._id, { order: target.order }),
        getModules().account.update(target._id, { order: account.order })
      ])
      showToast({ title: '顺序已更新', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '排序失败', icon: 'none' })
      console.error('[账户] 排序失败', e)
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

      {/* 自定义顶部栏 */}
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='a-top'>
          <Text className='back' onClick={() => navigateBack()}>‹</Text>
          <Text className='ttl'>{editing ? '管理账户' : '账户管理'}</Text>
          <Text
            className={`op ${editing ? 'solid' : ''}`}
            onClick={() => setEditing(!editing)}
          >
            {editing ? '完成' : '编辑'}
          </Text>
        </View>
      </View>

      {/* 净资产概览 */}
      <View className='a-hero'>
        <View className='a-hero-top'>
          <View>
            <Text className='a-lbl'>净资产合计</Text>
            <View className='a-big'>{moneyText(summary.netAssets)}</View>
          </View>
          <View className='a-hero-right'>
            <Text className='a-lbl'>共 {summary.count} 个账户</Text>
            <Text className='a-hint'>{editing ? '点拖动柄调整顺序' : '分类概览'}</Text>
          </View>
        </View>
        <View className='a-ratio'>
          <View className='a-ratio-fill' style={{ width: `${ratio}%` }} />
        </View>
        <View className='split'>
          <View className='split-cell'>
            <Text className='k'>总资产</Text>
            <Text className='v'>{moneyText(summary.totalAsset)}</Text>
          </View>
          <View className='split-cell'>
            <Text className='k'>总负债</Text>
            <Text className='v'>{moneyText(summary.totalLiability)}</Text>
          </View>
          <View className='split-cell'>
            <Text className='k'>分类</Text>
            <Text className='v'>{summary.categoryCount} 类</Text>
          </View>
        </View>
      </View>

      {/* 账户类型筛选器 */}
      <View className='a-seg'>
        <View
          className={`a-seg-item ${filter === 'all' ? 'on' : ''}`}
          onClick={() => setFilter('all')}
        >
          全部 {summary.count}
        </View>
        {ACCOUNT_CATEGORIES.map((meta) => (
          <View
            key={meta.key}
            className={`a-seg-item ${filter === meta.key ? 'on' : ''}`}
            onClick={() => setFilter(meta.key)}
          >
            {meta.label.slice(0, 2)} {summary.byCategory[meta.key].count}
          </View>
        ))}
      </View>

      {/* 四类分组清单 */}
      {groups.map(({ meta, items, subtotal }) => (
        <View className='cat-block' key={meta.key}>
          <View className='cat-sec'>
            <View className='cat-ci'>{meta.short}</View>
            <Text className='cat-nm'>{meta.label}</Text>
            <Text className='cat-cnt'>{items.length} 个</Text>
            <Text className={`cat-sum ${subtotal.startsWith('-') ? 'neg' : ''}`}>
              {moneyText(subtotal)}
            </Text>
          </View>
          {items.length > 0 ? (
            <View className='a-list'>
              {items.map((a, idx) => (
                <View className={`a-row ${editing ? 'edit' : ''}`} key={a._id}>
                  {editing ? (
                    <Text className='a-drag' onClick={() => onDrag(a, items, idx)}>☰</Text>
                  ) : null}
                  <View className={`a-ic ${a.hidden ? 'muted' : ''}`}>{a.name.slice(0, 1)}</View>
                  <View className={`a-info ${a.hidden ? 'muted' : ''}`}>
                    <Text className='a-name'>
                      {a.name}{a.hidden ? <Text className='hidden-tag'> 已隐藏</Text> : null}
                    </Text>
                    <Text className='a-sub'>
                      {ACCOUNT_TYPE_LABEL[a.type]} · {moneyText(a.balance)}
                    </Text>
                  </View>
                  {editing ? (
                    <View
                      className={`a-toggle ${a.hidden ? '' : 'on'}`}
                      onClick={() => toggleHide(a)}
                    />
                  ) : (
                    <View className='a-row-right' onClick={() => goForm(a._id)}>
                      <Text className={`a-bal ${a.balance.startsWith('-') ? 'neg' : ''}`}>
                        {moneyText(a.balance)}
                      </Text>
                      <Text className='arrow'>›</Text>
                    </View>
                  )}
                </View>
              ))}
            </View>
          ) : (
            <View className='a-list empty-list'>
              <Text className='empty-text'>暂无账户</Text>
            </View>
          )}
        </View>
      ))}

      {/* 快捷操作 */}
      <View className='a-sec'>快捷操作</View>
      <View className='a-list'>
        <View className='a-row' onClick={() => setShowHidden(!showHidden)}>
          <View className='a-ic'>隐</View>
          <View className='a-info'>
            <Text className='a-name'>隐藏账户</Text>
            <Text className='a-sub'>
              {hiddenCount ? `已隐藏 ${hiddenCount} 个 · 点击${showHidden ? '收起' : '查看'}` : '暂无隐藏账户'}
            </Text>
          </View>
          <Text className='arrow'>›</Text>
        </View>
        <View
          className='a-row'
          onClick={() => navigateTo({ url: '/pages/recycle/index' })}
        >
          <View className='a-ic'>回</View>
          <View className='a-info'>
            <Text className='a-name'>回收站</Text>
            <Text className='a-sub'>30 天内软删除可还原</Text>
          </View>
          <Text className='arrow'>›</Text>
        </View>
      </View>

      <View className='a-foot'>
        关闭开关即隐藏账户，隐藏后余额不计入净资产合计。分类仅用于归类统计，不影响记账。
      </View>

      {/* 悬浮胶囊新增按钮 */}
      <View className='a-fab' onClick={() => goForm()}>
        <Text className='plus'>+</Text>新增账户
      </View>
    </View>
  )
}
