import { useDidShow, showToast, showModal } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  format,
  add,
  subtract,
  type Budget,
  type BudgetPeriod
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { iconUri } from '../../utils/icons'
import './index.scss'

type PeriodKey = 'month' | 'year' | 'custom'

/** 环形执行总览：按状态分段的圆环（蓝=正常 橙=接近上限 红=超支 灰=剩余），纯色无渐变 */
function ringUri(pct: number): string {
  const R = 50
  const SW = 12
  const CIRC = 2 * Math.PI * R // ≈314
  const seg = (len: number, color: string, offset: number, cap = 'butt') =>
    `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${color}" stroke-width="${SW}" stroke-linecap="${cap}" stroke-dasharray="${len.toFixed(2)} ${(CIRC - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`
  const used = Math.min(Math.max(pct, 0), 100)
  const blue = (CIRC * used) / 100
  return iconUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><g transform="rotate(-90 60 60)">` +
      seg(CIRC, '#eceff5', 0) +
      seg(blue, '#1e6fff', 0, 'round') +
      `</g></svg>`
  )
}

/** 演示预算：金额字符串，紧贴定稿稿（餐饮/居住/交通/日用/娱乐/旅行基金） */
type DemoBudget = {
  name: string; icon: string; amount: string; used: string; period: PeriodKey
  categoryLabel: string; limitLabel: string; days: string; warn: number
}
const DEMO: DemoBudget[] = [
  { name: '餐饮', icon: '餐', amount: '4000', used: '2860', period: 'month', categoryLabel: '月度', limitLabel: '限定餐饮', days: '剩 15 天', warn: 80 },
  { name: '居住', icon: '居', amount: '2000', used: '1680', period: 'month', categoryLabel: '月度', limitLabel: '限定居住', days: '剩 15 天', warn: 80 },
  { name: '交通', icon: '行', amount: '800', used: '320', period: 'month', categoryLabel: '月度', limitLabel: '限定交通', days: '剩 15 天', warn: 80 },
  { name: '日用', icon: '日', amount: '800', used: '860', period: 'month', categoryLabel: '月度', limitLabel: '限定日用', days: '剩 15 天', warn: 80 },
  { name: '娱乐', icon: '娱', amount: '500', used: '560', period: 'month', categoryLabel: '月度', limitLabel: '限定娱乐', days: '剩 15 天', warn: 80 },
  { name: '旅行基金', icon: '旅', amount: '3000', used: '720', period: 'custom', categoryLabel: '自定义', limitLabel: '项目 · 元旦旅行', days: '剩 18 天', warn: 80 }
]

function buildDemoBudgets(): Budget[] {
  const now = Date.now()
  const start = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
  const end = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59, 999).getTime()
  return DEMO.map((d, i) => ({
    _id: `demo_budget_${i}`,
    userId: 'demo',
    createdAt: now,
    updatedAt: now,
    deleted: false,
    name: d.name,
    period: d.period,
    amount: d.amount,
    used: d.used,
    remaining: subtract(d.amount, d.used),
    percent: Math.round(Number((Number(d.used) / Number(d.amount)) * 100)),
    warnThreshold: d.warn,
    startDate: start,
    endDate: end,
    order: i,
    enabled: true
  }) as Budget)
}

/** 由预算名推断演示图标（云端数据无图标字段，统一取首字） */
function budgetIcon(name: string): string {
  const found = DEMO.find((d) => d.name === name)
  return found ? found.icon : name.slice(0, 1)
}

function statusOf(b: Budget): 'ok' | 'warn' | 'over' {
  const pct = b.period !== undefined && b.percent !== undefined ? b.percent : 0
  if (pct > 100) return 'over'
  if (pct >= (b.warnThreshold || 80)) return 'warn'
  return 'ok'
}

const STATUS_TEXT = { ok: '正常', warn: '接近上限', over: '已超支' }
const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'month', label: '本月' },
  { key: 'year', label: '本年' },
  { key: 'custom', label: '自定义' }
]

/** 预算管理 · B 环形执行总览定稿：环形图 + 图例 + 三栏 + 预警 + 预算明细 + 悬浮新建 */
export default function BudgetPage() {
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [demo, setDemo] = useState(false)
  const [period, setPeriod] = useState<PeriodKey>('month')
  const [managing, setManaging] = useState(false)

  const load = async () => {
    try {
      const list = await getModules().budget.list()
      setDemo(false)
      setBudgets(list || [])
    } catch (e) {
      console.warn('[预算] 云服务不可用，使用演示数据', e)
      setDemo(true)
      setBudgets(buildDemoBudgets())
    }
  }

  useDidShow(() => { load() })

  const visible = useMemo(
    () => budgets.filter((b) => (period === 'custom' ? true : (b.period || 'month') === period)),
    [budgets, period]
  )

  // 汇总：全部（当前周期）预算，字符串 + decimal
  const total = useMemo(() => visible.reduce((s, b) => add(s, b.amount), '0'), [visible])
  const usedTotal = useMemo(() => visible.reduce((s, b) => add(s, b.used || '0'), '0'), [visible])
  const remainingTotal = subtract(total, usedTotal)
  const execPct = Number(total) > 0 ? Math.round(Number((Number(usedTotal) / Number(total)) * 100)) : 0

  const overCount = visible.filter((b) => statusOf(b) === 'over').length
  const warnCount = visible.filter((b) => statusOf(b) === 'warn').length
  const okUsed = visible.filter((b) => statusOf(b) === 'ok').reduce((s, b) => add(s, b.used || '0'), '0')
  const warnUsed = visible.filter((b) => statusOf(b) === 'warn').reduce((s, b) => add(s, b.used || '0'), '0')
  const overUsed = visible.filter((b) => statusOf(b) === 'over').reduce((s, b) => add(s, b.used || '0'), '0')

  const ring = useMemo(() => ringUri(execPct), [execPct])

  const addBudget = async () => {
    const nameR = await showModal({
      title: '新建预算', content: '请输入预算名称（如：餐饮）', editable: true, placeholderText: '预算名称'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!nameR.confirm || !nameR.content || !nameR.content.trim()) return
    const amountR = await showModal({
      title: '预算金额', content: '请输入本周期预算金额', editable: true, placeholderText: '例如 2000'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!amountR.confirm || !amountR.content) return
    if (demo) {
      showToast({ title: '演示模式不可新增，连接云后可用', icon: 'none' })
      return
    }
    try {
      await getModules().budget.create({ name: nameR.content.trim(), amount: amountR.content.trim(), period })
      showToast({ title: '已创建预算', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '创建失败', icon: 'none' })
      console.error('[预算] 创建失败', e)
    }
  }

  const editBudget = async (b: Budget) => {
    const amountR = await showModal({
      title: `修改「${b.name}」额度`,
      content: '当前额度 ¥' + format(b.amount) + '，输入新额度',
      editable: true,
      placeholderText: b.amount
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!amountR.confirm || !amountR.content) return
    if (demo) {
      showToast({ title: '演示模式不可修改', icon: 'none' })
      return
    }
    try {
      await getModules().budget.update(b._id, { amount: amountR.content.trim() })
      showToast({ title: '已更新额度', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '修改失败', icon: 'none' })
      console.error('[预算] 修改失败', e)
    }
  }

  const removeBudget = async (b: Budget) => {
    const r = await showModal({ title: '删除预算', content: `删除「${b.name}」？将移入回收站，30 天内可还原。` })
    if (!r.confirm) return
    if (demo) {
      showToast({ title: '演示模式不可删除', icon: 'none' })
      return
    }
    try {
      await getModules().budget.remove(b._id)
      showToast({ title: '已移入回收站', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '删除失败', icon: 'none' })
      console.error('[预算] 删除失败', e)
    }
  }

  const renew = async () => {
    if (demo) {
      showToast({ title: '演示模式不可续期', icon: 'none' })
      return
    }
    try {
      const res = await getModules().budget.renew()
      showToast({ title: `已续期 ${res.renewed} 项`, icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '续期失败', icon: 'none' })
      console.error('[预算] 续期失败', e)
    }
  }

  return (
    <View className='page'>
      {demo && (
        <View className='demo-tip'>
          <Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text>
        </View>
      )}

      {/* 自定义顶部栏 */}
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='bg-top'>
          <Text className='ttl'>预算管理</Text>
          <Text className={`op ${managing ? 'solid' : ''}`} onClick={() => setManaging(!managing)}>
            {managing ? '完成' : '管理'}
          </Text>
        </View>
      </View>

      {/* 周期分段 */}
      <View className='bg-period'>
        {PERIODS.map((p) => (
          <View key={p.key} className={`pi ${period === p.key ? 'on' : ''}`} onClick={() => setPeriod(p.key)}>
            <Text>{p.label}</Text>
          </View>
        ))}
      </View>

      {/* 环形执行总览卡 */}
      <View className='card overview-card'>
        <View className='card-hd'>
          <Text className='hd-title'>预算执行总览</Text>
          <Text className='hd-sub'>2026年12月</Text>
        </View>
        <View className='ring-wrap'>
          <View className='ring' style={{ backgroundImage: ring }}>
            <View className='ring-center'>
              <Text className='rc-big'>{execPct}<Text className='rc-unit'>%</Text></Text>
              <Text className='rc-sub'>总执行率</Text>
            </View>
          </View>
          <View className='ring-legend'>
            <View className='lg-row'>
              <View className='lg-dot blue' /><Text className='lg-t'>正常</Text><Text className='lg-v'>¥{format(okUsed)}</Text>
            </View>
            <View className='lg-row'>
              <View className='lg-dot orange' /><Text className='lg-t'>接近上限</Text><Text className='lg-v'>¥{format(warnUsed)}</Text>
            </View>
            <View className='lg-row'>
              <View className='lg-dot red' /><Text className='lg-t'>已超支</Text><Text className='lg-v'>¥{format(overUsed)}</Text>
            </View>
            <View className='lg-row'>
              <View className='lg-dot gray' /><Text className='lg-t'>剩余</Text><Text className='lg-v'>¥{format(remainingTotal)}</Text>
            </View>
          </View>
        </View>
        <View className='ov-split'>
          <View className='ov-cell'>
            <Text className='k'>总预算</Text>
            <Text className='v'>¥{format(total)}</Text>
          </View>
          <View className='ov-cell'>
            <Text className='k'>已用</Text>
            <Text className='v expense'>¥{format(usedTotal)}</Text>
          </View>
          <View className='ov-cell'>
            <Text className='k'>剩余</Text>
            <Text className='v blue'>¥{format(remainingTotal)}</Text>
          </View>
        </View>
      </View>

      {/* 超支预警条 */}
      {(overCount > 0 || warnCount > 0) && (
        <View className='bg-alert'>
          <View className='ai'><Text>!</Text></View>
          <Text className='at'>
            {overCount > 0 ? `${overCount} 项预算已超支` : `${warnCount} 项预算接近上限`}
            {warnCount > 0 && overCount > 0 ? ` · ${warnCount} 项接近上限` : ''}
            {' · 注意控制支出'}
          </Text>
          <Text className='arrow'>›</Text>
        </View>
      )}

      {/* 状态图例 */}
      <View className='bg-legend'>
        <View className='bl-item'><View className='sw blue' /><Text>正常</Text></View>
        <View className='bl-item'><View className='sw orange' /><Text>接近上限</Text></View>
        <View className='bl-item'><View className='sw red' /><Text>已超支</Text></View>
      </View>

      {/* 预算明细 */}
      <View className='bg-sec'>
        <Text className='h'>预算明细 <Text className='cnt'>{visible.length} 项</Text></Text>
        <Text className='more' onClick={renew}>周期续期 ›</Text>
      </View>

      {visible.map((b) => {
        const st = statusOf(b)
        const pct = b.percent || 0
        const remain = b.remaining !== undefined ? b.remaining : subtract(b.amount, b.used || '0')
        return (
          <View className='card bg-card' key={b._id}>
            <View className='hd'>
              <View className='ic'><Text>{budgetIcon(b.name)}</Text></View>
              <View className='meta'>
                <Text className='nm'>{b.name}</Text>
                <Text className='sub'>{b.period === 'custom' ? '自定义' : b.period === 'year' ? '年度' : '月度'} · 支出预算</Text>
              </View>
              <View className='amt'>
                <Text className='used'>¥{format(b.used || '0')}</Text>
                <Text className='tot'>/ ¥{format(b.amount)}</Text>
                <Text className={`rest ${st}`}>{Number(remain) < 0 ? '超 ¥' + format(subtract('0', remain)) : '余 ¥' + format(remain)}</Text>
              </View>
            </View>
            <View className='pr'>
              <View className='track'>
                <View className={`fill ${st}`} style={{ width: `${Math.min(pct, 100)}%` }} />
              </View>
              <Text className={`pct ${st}`}>{pct}%</Text>
            </View>
            <View className='foot'>
              <Text className='days'>2026-12-01 至 12-31 · 剩 15 天</Text>
              {managing ? (
                <View className='ops'>
                  <Text className='ob' onClick={() => editBudget(b)}>改额度</Text>
                  <Text className='ob danger' onClick={() => removeBudget(b)}>删除</Text>
                </View>
              ) : (
                <Text className={`badge ${st}`}>{STATUS_TEXT[st]}</Text>
              )}
            </View>
          </View>
        )
      })}

      {visible.length === 0 && (
        <View className='bg-empty'><Text>该周期暂无预算，点击底部新建</Text></View>
      )}

      {/* 悬浮新建预算 */}
      <View className='bg-fab' onClick={addBudget} onLongPress={renew}>
        <Text className='plus'>+</Text>新建预算
      </View>
    </View>
  )
}
