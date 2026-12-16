import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { showToast } from '@tarojs/taro'
import { format } from '@youzhang/core'
import TabBar from '../../components/tab-bar'
import { iconUri, uiIcon } from '../../utils/icons'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

type RangeKey = 'week' | 'near7' | 'month' | 'year'
type Cat = { name: string; icon: string; color: string; amount: string; pct: number }
type Trend = { income: number[]; expense: number[] }
type RangeData = {
  tabLabel: string
  monthLabel: string
  expense: string
  catCount: number
  amounts: string[]
  pcts: number[]
  trend: Trend
  budget: { cat: string; used: string; total: string; pct: number; remain: string }
}

/** 环图/分类共用分类元信息（多色仅用于数据可视化，非 UI 装饰渐变） */
const CAT_META = [
  { name: '餐饮', icon: '餐', color: '#1e6fff' },
  { name: '居住', icon: '居', color: '#3ecb8a' },
  { name: '交通', icon: '行', color: '#ffa940' },
  { name: '日用', icon: '用', color: '#39404f' },
  { name: '娱乐', icon: '乐', color: '#4fd1c5' },
  { name: '其他', icon: '其', color: '#e5352b' }
]

/** 各时间段演示数据：本月严格对齐 report-final 定稿，其余按同结构构造 */
const RANGES: Record<RangeKey, RangeData> = {
  week: {
    tabLabel: '本周', monthLabel: '2026年12月', expense: '1280.00', catCount: 6,
    amounts: ['420.00', '360.00', '240.00', '180.00', '50.00', '30.00'],
    pcts: [33, 28, 19, 14, 4, 2],
    trend: { income: [120, 260, 180, 340, 220, 420], expense: [80, 150, 110, 230, 160, 280] },
    budget: { cat: '餐饮', used: '420', total: '1000', pct: 42, remain: '580' }
  },
  near7: {
    tabLabel: '近七天', monthLabel: '2026年12月', expense: '1860.00', catCount: 7,
    amounts: ['620.00', '520.00', '300.00', '240.00', '110.00', '70.00'],
    pcts: [33, 28, 16, 13, 6, 4],
    trend: { income: [200, 320, 240, 420, 300, 560], expense: [130, 220, 160, 300, 210, 360] },
    budget: { cat: '餐饮', used: '620', total: '1000', pct: 62, remain: '380' }
  },
  month: {
    tabLabel: '本月', monthLabel: '2026年12月', expense: '6412.00', catCount: 8,
    amounts: ['2116.00', '1795.00', '1154.00', '946.00', '256.00', '145.00'],
    pcts: [33, 28, 18, 14, 4, 3],
    trend: { income: [320, 480, 280, 620, 400, 780], expense: [180, 300, 200, 460, 340, 560] },
    budget: { cat: '餐饮', used: '2860', total: '4000', pct: 71, remain: '1140' }
  },
  year: {
    tabLabel: '本年', monthLabel: '2026年', expense: '68520.00', catCount: 9,
    amounts: ['22610.00', '19180.00', '12340.00', '10150.00', '2740.00', '1500.00'],
    pcts: [33, 28, 18, 15, 4, 2],
    trend: { income: [4200, 3800, 5100, 4600, 5800, 6200], expense: [2800, 2600, 3300, 3100, 3900, 4200] },
    budget: { cat: '餐饮', used: '22610', total: '30000', pct: 75, remain: '7390' }
  }
}

const RANGE_KEYS: RangeKey[] = ['week', 'near7', 'month', 'year']
const X_LABELS = ['1日', '5日', '10日', '15日', '20日', '25日']

function makeCats(d: RangeData): Cat[] {
  return CAT_META.map((m, i) => ({ ...m, amount: d.amounts[i], pct: d.pcts[i] }))
}

/** 多色分隔环图：SVG circle stroke-dasharray 拼接，纯色填充无渐变 */
function donutUri(cats: Cat[]): string {
  const R = 66
  const SW = 26
  const CIRC = 2 * Math.PI * R
  const gap = 2.6
  let offset = 0
  let segs = ''
  for (const c of cats) {
    const len = (CIRC * c.pct) / 100
    const vis = Math.max(len - gap, 0.6)
    segs += `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${c.color}" stroke-width="${SW}" stroke-dasharray="${vis.toFixed(2)} ${(CIRC - vis).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`
    offset += len
  }
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g transform="rotate(-90 100 100)">${segs}</g></svg>`
  return iconUri(raw)
}

/** 收支趋势折线图：先画支出(蓝)后画收入(红)，红在上层 */
function trendUri(t: Trend): string {
  const W = 640
  const H = 260
  const PX = 26
  const PY = 22
  const n = t.income.length
  const max = Math.max(...t.income, ...t.expense, 1) * 1.18
  const px = (i: number) => PX + (i * (W - 2 * PX)) / (n - 1)
  const py = (v: number) => H - PY - (v / max) * (H - 2 * PY)
  const grid = [0.18, 0.5, 0.82]
    .map((f) => `<line x1="${PX}" y1="${(H * f).toFixed(1)}" x2="${W - PX}" y2="${(H * f).toFixed(1)}" stroke="#eceff5" stroke-width="1.5"/>`)
    .join('')
  const line = (arr: number[], color: string) => {
    const pts = arr.map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')
    const dots = arr
      .map((v, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(v).toFixed(1)}" r="5" fill="${color}"/>`)
      .join('')
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}`
  }
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${grid}${line(t.expense, '#1e6fff')}${line(t.income, '#e5352b')}</svg>`
  return iconUri(raw)
}

/** 环图外围占比标签定位：餐饮右 / 居住右下 / 交通左下 / 日用左上 / 娱乐顶 / 其他右上 */
const LABEL_POS: Array<Record<string, string>> = [
  { right: '0%', top: '24%' },
  { right: '0%', bottom: '20%' },
  { left: '0%', bottom: '20%' },
  { left: '0%', top: '24%' },
  { left: '40%', top: '0' },
  { right: '18%', top: '2%' }
]

/** 报表页定稿：日期胶囊 + 时间筛选 + 支出结构 + 收支趋势 + 分类支出 + 预算执行 */
export default function Report() {
  const [range, setRange] = useState<RangeKey>('month')
  const data = RANGES[range]
  const cats = useMemo(() => makeCats(data), [data])
  const donut = useMemo(() => donutUri(cats), [cats])
  const trend = useMemo(() => trendUri(data.trend), [data])
  const topCats = cats.slice(0, 4)

  return (
    <View className='report-page'>
      <View className='rp-topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <Text className='topbar-title'>报表</Text>
        <View className='topbar-acts'>
          <View
            className='date-pill'
            onClick={() => showToast({ title: '月份切换 · 页面开发中', icon: 'none' })}
          >
            <Text>{data.monthLabel}</Text>
            <Text className='date-caret'> ▾</Text>
          </View>
        </View>
      </View>

      {/* 时间筛选：本周 / 近七天 / 本月 / 本年 + 漏斗 */}
      <View className='rp-filters'>
        <View className='segwrap'>
          {RANGE_KEYS.map((k) => (
            <View
              key={k}
              className={`seg-item ${range === k ? 'on' : ''}`}
              onClick={() => setRange(k)}
            >
              <Text>{RANGES[k].tabLabel}</Text>
            </View>
          ))}
        </View>
        <View
          className='funnel-btn'
          onClick={() => showToast({ title: '筛选设置 · 页面开发中', icon: 'none' })}
        >
          <View className='funnel-ico' style={{ backgroundImage: uiIcon('funnel', '#1e6fff') }} />
        </View>
      </View>

      <View className='rp-body'>
        {/* 支出结构 */}
        <View className='card struct-card'>
          <View className='card-hd'>
            <Text className='hd-title'>支出结构</Text>
            <Text className='hd-sub'>占比分析</Text>
          </View>
          <Text className='struct-amount'>¥{format(data.expense)}</Text>
          <View className='donut-stage'>
            <View className='donut' style={{ backgroundImage: donut }} />
            <View className='donut-center'>
              <Text className='dc-top'>共 {cats.length} 类</Text>
              <Text className='dc-mid'>100%</Text>
            </View>
            {cats.map((c, i) => (
              <View className='donut-label' style={LABEL_POS[i]} key={c.name}>
                <View className='dl-dot' style={{ background: c.color }} />
                <Text>{c.name} {c.pct}%</Text>
              </View>
            ))}
          </View>
          <View className='legend'>
            {cats.map((c) => (
              <View className='lg-item' key={c.name}>
                <View className='lg-dot' style={{ background: c.color }} />
                <Text>{c.name}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* 收支趋势 */}
        <View className='card trend-card'>
          <View className='card-hd'>
            <Text className='hd-title'>收支趋势</Text>
            <Text className='hd-sub'>{data.monthLabel}</Text>
          </View>
          <View className='trend-chart' style={{ backgroundImage: trend }} />
          <View className='trend-x'>
            {X_LABELS.map((l) => <Text className='trend-x-l' key={l}>{l}</Text>)}
          </View>
          <View className='trend-legend'>
            <View className='tl-item'>
              <View className='tl-dot red' />
              <Text>收入</Text>
            </View>
            <View className='tl-item'>
              <View className='tl-dot blue' />
              <Text>支出</Text>
            </View>
          </View>
        </View>

        {/* 分类支出 */}
        <View className='card cat-card'>
          <View className='card-hd'>
            <Text className='hd-title'>分类支出</Text>
            <Text className='hd-sub'>共 {data.catCount} 类</Text>
          </View>
          {topCats.map((c) => (
            <View
              className='cat-row'
              key={c.name}
              onClick={() => showToast({ title: `${c.name} · 明细开发中`, icon: 'none' })}
            >
              <View className='cat-ic'><Text>{c.icon}</Text></View>
              <Text className='cat-name'>{c.name}</Text>
              <Text className='cat-amt'>¥{format(c.amount)}</Text>
            </View>
          ))}
        </View>

        {/* 预算执行 */}
        <View className='card budget-card'>
          <View className='card-hd'>
            <Text className='hd-title'>预算执行</Text>
            <Text className='hd-sub'>{data.budget.cat} · 12月</Text>
          </View>
          <View className='budget-line'>
            <Text className='budget-desc'>已用 ¥{format(data.budget.used)} / ¥{format(data.budget.total)}</Text>
            <Text className='budget-pct'>{data.budget.pct}%</Text>
          </View>
          <View className='budget-bar'>
            <View className='budget-fill' style={{ width: `${data.budget.pct}%` }} />
          </View>
          <View className='budget-tip'>
            <Text>本月{data.budget.cat}预算剩余 ¥{format(data.budget.remain)}</Text>
          </View>
        </View>
      </View>

      <TabBar active='report' />
    </View>
  )
}
