import { useDidShow, showToast, showModal, navigateTo, navigateBack } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text, Input } from '@tarojs/components'
import {
  getModules,
  format,
  add,
  subtract,
  DEFAULT_CATEGORIES,
  type Bill,
  type BillType
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { uiIcon, iconUri } from '../../utils/icons'
import './index.scss'

type TypeFilter = 'all' | BillType

/** 演示流水：金额字符串 + 类型三态，紧贴定稿稿；按 dayOffset 生成时间戳，保证「今天/昨天」分组正确 */
type DemoRow = { dayOffset: number; time: string; type: BillType; categoryId: string; categoryName: string; accountName: string; note: string; amount: string }

const DEMO_ROWS: DemoRow[] = [
  { dayOffset: 0, time: '12:30', type: 'expense', categoryId: 'SYS_E_001_02', categoryName: '午餐', accountName: '微信零钱', note: '公司楼下食堂', amount: '38.00' },
  { dayOffset: 0, time: '09:12', type: 'expense', categoryId: 'SYS_E_002_01', categoryName: '公交地铁', accountName: '微信零钱', note: '地铁', amount: '6.00' },
  { dayOffset: 0, time: '08:40', type: 'transfer', categoryId: '', categoryName: '转账', accountName: '招商银行 → 支付宝', note: '生活费', amount: '500.00' },
  { dayOffset: 1, time: '20:15', type: 'expense', categoryId: 'SYS_E_003_01', categoryName: '服饰', accountName: '招商银行', note: '冬季外套', amount: '899.00' },
  { dayOffset: 1, time: '10:00', type: 'expense', categoryId: 'SYS_E_004_01', categoryName: '房租', accountName: '招商银行', note: '12月房租', amount: '1200.00' },
  { dayOffset: 1, time: '18:32', type: 'expense', categoryId: 'SYS_E_001_03', categoryName: '晚餐', accountName: '支付宝', note: '晚餐', amount: '17.00' },
  { dayOffset: 2, time: '09:00', type: 'income', categoryId: 'SYS_I_001_01', categoryName: '基本工资', accountName: '招商银行', note: '12月薪资', amount: '23000.00' },
  { dayOffset: 2, time: '19:20', type: 'expense', categoryId: 'SYS_E_003_02', categoryName: '日用', accountName: '微信零钱', note: '超市', amount: '86.50' },
  { dayOffset: 3, time: '20:05', type: 'expense', categoryId: 'SYS_E_005_01', categoryName: '电影', accountName: '微信支付', note: '电影票', amount: '268.00' },
  { dayOffset: 3, time: '11:30', type: 'expense', categoryId: 'SYS_E_006_03', categoryName: '体检', accountName: '招商银行', note: '年度体检', amount: '1200.00' },
  { dayOffset: 4, time: '15:10', type: 'expense', categoryId: 'SYS_E_003_01', categoryName: '服饰', accountName: '支付宝', note: '换季采购', amount: '1597.50' },
  { dayOffset: 5, time: '10:20', type: 'expense', categoryId: 'SYS_E_007_03', categoryName: '培训', accountName: '招商银行', note: '课程', amount: '1100.00' }
]

function buildDemoBills(): Bill[] {
  const now = new Date()
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return DEMO_ROWS.map((r, i) => {
    const [hh, mm] = r.time.split(':').map(Number)
    const happenedAt = today0 - r.dayOffset * 86400000 + hh * 3600000 + mm * 60000
    return {
      _id: `demo_bill_${i}`,
      userId: 'demo',
      createdAt: happenedAt,
      updatedAt: happenedAt,
      deleted: false,
      amount: r.amount,
      type: r.type,
      accountId: r.accountName,
      toAccountId: '',
      categoryId: r.categoryId,
      projectId: '',
      happenedAt,
      note: `${r.categoryName} · ${r.accountName} · ${r.note}`,
      source: 'manual'
    } as Bill
  })
}

/** 分类 id → 名称（优先用演示行的 categoryName，云数据回退到默认分类表） */
function categoryName(b: Bill): string {
  if (!b.categoryId) return b.type === 'transfer' ? '转账' : '其他'
  const found = DEFAULT_CATEGORIES.find((c) => c._id === b.categoryId)
  return found ? found.name : '其他'
}

/** 由备注串解析「分类 / 账户 / 事项」——演示数据写入时按此格式，云数据退化为分类名 */
function parseBill(b: Bill): { name: string; via: string; icon: string; time: string } {
  const d = new Date(b.happenedAt)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const name = categoryName(b)
  const parts = (b.note || '').split(' · ')
  const via = parts.length >= 3 ? parts.slice(1).join(' · ') : b.note || '未备注'
  return { name, via, icon: name.slice(0, 1), time: `${hh}:${mm}` }
}

function dateKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function groupLabel(key: string): { label: string; sub: string } {
  const now = new Date()
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const [y, m, d] = key.split('-').map(Number)
  const diff = Math.round((today0 - new Date(y, m - 1, d).getTime()) / 86400000)
  const md = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  if (diff === 0) return { label: '今天', sub: `${md} ${WEEK[new Date(y, m - 1, d).getDay()]}` }
  if (diff === 1) return { label: '昨天', sub: `${md} ${WEEK[new Date(y, m - 1, d).getDay()]}` }
  return { label: md, sub: WEEK[new Date(y, m - 1, d).getDay()] }
}

type Group = { key: string; label: string; sub: string; income: string; expense: string; items: Bill[] }

function groupBills(bills: Bill[]): Group[] {
  const map = new Map<string, Bill[]>()
  bills.slice().sort((a, b) => b.happenedAt - a.happenedAt).forEach((b) => {
    const k = dateKey(b.happenedAt)
    const arr = map.get(k) || []
    arr.push(b)
    map.set(k, arr)
  })
  return Array.from(map.entries()).map(([key, items]) => {
    const { label, sub } = groupLabel(key)
    let income = '0'
    let expense = '0'
    items.forEach((b) => {
      if (b.type === 'income') income = add(income, b.amount)
      else if (b.type === 'expense') expense = add(expense, b.amount)
    })
    return { key, label, sub, income, expense, items }
  })
}

const TYPE_TABS: { key: TypeFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'expense', label: '支出' },
  { key: 'income', label: '收入' },
  { key: 'transfer', label: '转账' }
]

const SEARCH_ICON = iconUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#a0a8b5" stroke-width="1.9" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>'
)

/** 流水管理 · B 汇总强化定稿：蓝底结余 Hero + 悬浮胶囊筛选 + 搜索 + 日期分组清单 + 三入口 + 悬浮记一笔 */
export default function Bills() {
  const [bills, setBills] = useState<Bill[]>([])
  const [demo, setDemo] = useState(false)
  const [type, setType] = useState<TypeFilter>('all')
  const [keyword, setKeyword] = useState('')
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<string[]>([])

  const load = async () => {
    try {
      const res = await getModules().bill.list({ pageSize: 200 })
      setDemo(false)
      setBills(res.items || [])
    } catch (e) {
      console.warn('[流水] 云服务不可用，使用演示数据', e)
      setDemo(true)
      setBills(buildDemoBills())
    }
  }

  useDidShow(() => {
    load()
  })

  // 汇总基于全部流水（本月口径），不随列表筛选变化
  const summary = bills.reduce(
    (acc, b) => {
      if (b.type === 'income') acc.income = add(acc.income, b.amount)
      else if (b.type === 'expense') acc.expense = add(acc.expense, b.amount)
      else acc.transfer = add(acc.transfer, b.amount)
      return acc
    },
    { income: '0', expense: '0', transfer: '0' }
  )
  const balance = subtract(subtract(summary.income, summary.expense), '0')

  const filtered = bills.filter((b) => {
    if (type !== 'all' && b.type !== type) return false
    if (keyword.trim()) {
      const text = `${categoryName(b)} ${b.note || ''} ${b.amount}`
      if (!text.toLowerCase().includes(keyword.trim().toLowerCase())) return false
    }
    return true
  })
  const groups = groupBills(filtered)

  const toggleSelect = (id: string) => {
    setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }
  const selectAll = () => {
    const ids = filtered.map((b) => b._id)
    setSelected(selected.length === ids.length ? [] : ids)
  }

  const batchDelete = async () => {
    if (!selected.length) {
      showToast({ title: '请先选择流水', icon: 'none' })
      return
    }
    if (demo) {
      showToast({ title: '演示模式不可删除', icon: 'none' })
      return
    }
    const r = await showModal({
      title: '批量删除',
      content: `删除选中的 ${selected.length} 笔流水？记录将移入回收站，30 天内可还原。`
    })
    if (!r.confirm) return
    try {
      for (const id of selected) {
        await getModules().bill.remove(id)
      }
      showToast({ title: '已移入回收站', icon: 'success' })
      setSelected([])
      setEditing(false)
      load()
    } catch (e) {
      showToast({ title: '删除失败', icon: 'none' })
      console.error('[流水] 批量删除失败', e)
    }
  }

  const onEntry = (title: string) => {
    if (title === '回收站') {
      navigateTo({ url: '/pages/recycle/index' })
      return
    }
    showToast({ title: `${title} · 页面开发中`, icon: 'none' })
  }

  const goAdd = () => navigateTo({ url: '/pages/add-bill/index' })

  return (
    <View className='page'>
      {demo && (
        <View className='demo-tip'>
          <Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text>
        </View>
      )}

      {/* 自定义顶部栏 */}
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='bl-top'>
          <Text className='back' onClick={() => navigateBack()}>‹</Text>
          <Text className='ttl'>{editing ? '管理流水' : '流水管理'}</Text>
          <Text className={`op ${editing ? 'solid' : ''}`} onClick={() => { setEditing(!editing); setSelected([]) }}>
            {editing ? '完成' : '编辑'}
          </Text>
        </View>
      </View>

      {/* 蓝底结余 Hero */}
      <View className='bl-hero'>
        <View className='lbl'>本月结余</View>
        <View className='big'>¥{format(balance)}</View>
        <View className='sub'>2026年12月 · 共 {bills.length} 笔流水</View>
        <View className='split'>
          <View className='split-cell'>
            <Text className='k'>收入</Text>
            <Text className='v lightred'>¥{format(summary.income)}</Text>
          </View>
          <View className='split-cell'>
            <Text className='k'>支出</Text>
            <Text className='v'>¥{format(summary.expense)}</Text>
          </View>
          <View className='split-cell'>
            <Text className='k'>转账</Text>
            <Text className='v'>¥{format(summary.transfer)}</Text>
          </View>
        </View>
      </View>

      {/* 悬浮胶囊筛选器 */}
      <View className='bl-filter'>
        {TYPE_TABS.map((t) => (
          <View key={t.key} className={`fi ${type === t.key ? 'on' : ''}`} onClick={() => setType(t.key)}>
            <Text>{t.label}</Text>
          </View>
        ))}
        <View className='funnel' onClick={() => showToast({ title: '更多筛选 · 开发中', icon: 'none' })}>
          <View className='funnel-ico' style={{ backgroundImage: uiIcon('funnel', '#1e6fff') }} />
        </View>
      </View>

      {/* 搜索 */}
      <View className='bl-search'>
        <View className='search-ico' style={{ backgroundImage: SEARCH_ICON }} />
        <Input
          className='search-input'
          placeholder='搜索备注 · 分类 · 金额'
          placeholderClass='search-ph'
          value={keyword}
          onInput={(e) => setKeyword(e.detail.value)}
          confirmType='search'
        />
      </View>

      {/* 编辑态：全选 */}
      {editing ? (
        <View className='bl-selall' onClick={selectAll}>
          <View className={`bl-check ${selected.length === filtered.length && filtered.length > 0 ? 'on' : ''}`}>
            {selected.length === filtered.length && filtered.length > 0 ? <Text>✓</Text> : null}
          </View>
          <Text className='selall-label'>全选</Text>
          <Text className='selall-count'>已选 {selected.length} 笔</Text>
        </View>
      ) : null}

      {/* 日期分组清单 */}
      {groups.map((g) => (
        <View className='bl-group' key={g.key}>
          <View className='bl-day'>
            <View className='day-l'>
              <Text className='d'>{g.label}</Text>
              <Text className='ds'>{g.sub}</Text>
            </View>
            <Text className='day-sum'>收 ¥{format(g.income)} · 支 ¥{format(g.expense)}</Text>
          </View>
          <View className='bl-list'>
            {g.items.map((b) => {
              const info = parseBill(b)
              const amtCls = b.type === 'income' ? 'inc' : b.type === 'transfer' ? 'trans' : 'exp'
              const sign = b.type === 'income' ? '+' : b.type === 'expense' ? '-' : ''
              return (
                <View className='bl-row' key={b._id} onClick={() => editing && toggleSelect(b._id)}>
                  {editing ? (
                    <View className={`bl-check ${selected.includes(b._id) ? 'on' : ''}`}>
                      {selected.includes(b._id) ? <Text>✓</Text> : null}
                    </View>
                  ) : (
                    <View className='bl-ic'><Text>{info.icon}</Text></View>
                  )}
                  <View className='bl-info'>
                    <Text className='bl-name'>{info.name}</Text>
                    <Text className='bl-via'>{info.via}</Text>
                  </View>
                  <View className='bl-amt'>
                    <Text className={`v ${amtCls}`}>{sign}¥{format(b.amount)}</Text>
                    <Text className='t'>{info.time}</Text>
                  </View>
                </View>
              )
            })}
          </View>
        </View>
      ))}
      {groups.length === 0 && (
        <View className='bl-empty'><Text>暂无符合条件的流水</Text></View>
      )}

      {/* 三管理入口 */}
      <View className='bl-mgr'>
        <View className='m' onClick={() => onEntry('周期流水')}>
          <View className='ic'><Text>周</Text></View>
          <Text className='mt'>周期流水</Text>
          <Text className='ms'>固定收支</Text>
        </View>
        <View className='m' onClick={() => onEntry('待报销')}>
          <View className='ic'><Text>报</Text></View>
          <Text className='mt'>待报销</Text>
          <Text className='ms'>2 笔待处理</Text>
        </View>
        <View className='m' onClick={() => onEntry('回收站')}>
          <View className='ic'><Text>回</Text></View>
          <Text className='mt'>回收站</Text>
          <Text className='ms'>30 天可还原</Text>
        </View>
      </View>

      {/* 编辑态批量操作条 / 悬浮记一笔 */}
      {editing ? (
        <View className='bl-batch'>
          <View className='bt danger' onClick={batchDelete}>删除</View>
          <View className='bt' onClick={() => showToast({ title: '改分类 · 开发中', icon: 'none' })}>改分类</View>
          <View className='bt' onClick={() => showToast({ title: '移入项目 · 开发中', icon: 'none' })}>移入项目</View>
          <View className='bt primary' onClick={() => showToast({ title: '导出 · 开发中', icon: 'none' })}>导出</View>
        </View>
      ) : (
        <View className='bl-fab' onClick={goAdd}>
          <Text className='plus'>+</Text>记一笔
        </View>
      )}
    </View>
  )
}
