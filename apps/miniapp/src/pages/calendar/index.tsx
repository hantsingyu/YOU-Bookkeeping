import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import { format } from '@youzhang/core'
import TabBar from '../../components/tab-bar'
import { uiIcon } from '../../utils/icons'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

type RangeKey = 'week' | 'near7' | 'near30' | 'month'

/** 每日净额（收入-支出）：正红 / 负绿 / 零灰；无流水视为 0 */
const NETS: Record<number, string> = {
  1: '-120.5', 3: '-45', 5: '2000', 8: '-66', 9: '88.8',
  10: '85.5', 11: '-32', 12: '-18.5', 13: '5000', 14: '-128',
  15: '-45.6', 16: '-36.5', 17: '-52', 19: '300', 22: '-19.9',
  25: '-230', 28: '1500', 30: '-78'
}

const RANGES: Record<RangeKey, {
  label: string
  start: number
  end: number
  sel: number
  statTitle: string
  expense: string
  income: string
  balance: string
}> = {
  week: { label: '本周', start: 14, end: 20, sel: 16, statTitle: '本周', expense: '262.10', income: '300.00', balance: '+37.90' },
  near7: { label: '近七天', start: 10, end: 16, sel: 16, statTitle: '近七天', expense: '412.00', income: '5000.00', balance: '+4588.00' },
  near30: { label: '近30天', start: 1, end: 30, sel: 16, statTitle: '近30天', expense: '1108.60', income: '8700.00', balance: '+7591.40' },
  month: { label: '本月', start: 1, end: 31, sel: 16, statTitle: '本月', expense: '1108.60', income: '8700.00', balance: '+7591.40' }
}

type RecordItem = { day: number; time: string; icon: string; title: string; via: string; amount: string; income: boolean }

/** 演示流水：前 10 条即定稿稿所列，其余凑够近七天共 23 条 */
const RECORDS: RecordItem[] = [
  { day: 13, time: '09:15', icon: '薪', title: '工资', via: '银行转账', amount: '5000.00', income: true },
  { day: 16, time: '12:30', icon: '餐', title: '午餐', via: '微信支付', amount: '-36.00', income: false },
  { day: 15, time: '19:22', icon: '超', title: '大型超市', via: '储蓄卡', amount: '-128.50', income: false },
  { day: 15, time: '08:40', icon: '行', title: '地铁出行', via: '交通卡', amount: '-6.00', income: false },
  { day: 14, time: '15:10', icon: '咖', title: '咖啡', via: '微信支付', amount: '-28.00', income: false },
  { day: 13, time: '20:05', icon: '转', title: '转账收入', via: '银行卡', amount: '200.00', income: true },
  { day: 12, time: '18:30', icon: '果', title: '水果', via: '微信支付', amount: '-35.60', income: false },
  { day: 12, time: '12:05', icon: '外', title: '外卖', via: '微信支付', amount: '-42.00', income: false },
  { day: 11, time: '20:00', icon: '影', title: '电影票', via: '微信支付', amount: '-58.00', income: false },
  { day: 10, time: '10:15', icon: '话', title: '话费充值', via: '支付宝', amount: '-100.00', income: false },
  { day: 16, time: '08:00', icon: '早', title: '早餐', via: '微信支付', amount: '-12.00', income: false },
  { day: 15, time: '21:30', icon: '超', title: '便利店', via: '微信支付', amount: '-23.50', income: false },
  { day: 14, time: '12:10', icon: '餐', title: '午餐', via: '支付宝', amount: '-26.00', income: false },
  { day: 14, time: '07:45', icon: '行', title: '公交', via: '交通卡', amount: '-2.00', income: false },
  { day: 13, time: '18:20', icon: '餐', title: '晚餐', via: '微信支付', amount: '-45.00', income: false },
  { day: 12, time: '09:00', icon: '咖', title: '咖啡', via: '微信支付', amount: '-19.00', income: false },
  { day: 12, time: '16:40', icon: '购', title: '日用品', via: '储蓄卡', amount: '-56.00', income: false },
  { day: 11, time: '12:00', icon: '餐', title: '午餐', via: '微信支付', amount: '-32.00', income: false },
  { day: 11, time: '19:00', icon: '健', title: '健身房', via: '支付宝', amount: '-99.00', income: false },
  { day: 10, time: '17:30', icon: '果', title: '水果', via: '微信支付', amount: '-18.80', income: false },
  { day: 10, time: '11:00', icon: '转', title: '红包收入', via: '微信支付', amount: '88.80', income: true },
  { day: 16, time: '15:20', icon: '快', title: '快递', via: '支付宝', amount: '-15.00', income: false },
  { day: 13, time: '13:00', icon: '餐', title: '下午茶', via: '微信支付', amount: '-21.00', income: false }
]

const RANGE_KEYS: RangeKey[] = ['week', 'near7', 'near30', 'month']

/** 日历页 D版定稿：D分段+漏斗更多、每日净值(正红/负绿/零灰,选中蓝底白字,无图例)、近七天统计、流水10条+显示全部 */
export default function Calendar() {
  const [range, setRange] = useState<RangeKey>('near7')
  const [selDay, setSelDay] = useState(16)
  const [showAll, setShowAll] = useState(false)

  const cfg = RANGES[range]
  const switchRange = (k: RangeKey) => {
    setRange(k)
    setSelDay(RANGES[k].sel)
    setShowAll(false)
  }

  // 切换范围时列表跟随筛选：记录按日过滤；本周/近七天用各自窗口，近30天/本月显示全部
  const inWindow = (d: number) => d >= cfg.start && d <= cfg.end
  const filtered = RECORDS.filter((r) => inWindow(r.day))
  const visible = showAll ? filtered : filtered.slice(0, 10)

  return (
    <View className='cal-page'>
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <Text className='topbar-title'>日历</Text>
        <View className='topbar-acts'>
          <Text className='tag-pill'>全部账本 ▾</Text>
        </View>
      </View>

      {/* D：分段控件 + 漏斗更多 */}
      <View className='filterbar segbar'>
        <View className='segwrap'>
          {RANGE_KEYS.map((k) => (
            <View
              key={k}
              className={`seg-item ${range === k ? 'on' : ''}`}
              onClick={() => switchRange(k)}
            >
              <Text>{RANGES[k].label}</Text>
            </View>
          ))}
        </View>
        <View className='more-btn'>
          <View className='more-ico' style={{ backgroundImage: uiIcon('funnel', '#1e6fff') }} />
        </View>
      </View>

      <View className='cal-body'>
        {/* 月历卡 */}
        <View className='card cal-card'>
          <View className='cal-month-row'>
            <View className='cal-month'>
              <Text className='cal-month-num'>12</Text>
              <Text className='cal-month-unit'>月</Text>
              <Text className='cal-month-arrow'>▾</Text>
            </View>
            <Text className='cal-year'>2026年</Text>
          </View>

          <View className='cal-grid'>
            {['日', '一', '二', '三', '四', '五', '六'].map((w) => (
              <Text className='c-head' key={`h-${w}`}>{w}</Text>
            ))}
            <Text className='c-mute' key='m-29'>29</Text>
            <Text className='c-mute' key='m-30'>30</Text>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <DayCell
                key={`d-${d}`}
                day={d}
                net={NETS[d] || '0'}
                inRange={inWindow(d)}
                selected={selDay === d}
                onClick={() => setSelDay(d)}
              />
            ))}
            <Text className='c-mute' key='m-jan'>1月</Text>
            <Text className='c-mute' key='m-feb'>2</Text>
          </View>

          <View className='cal-stats'>
            <View className='cal-stat'>
              <Text className='cal-stat-k'>{cfg.statTitle}支出</Text>
              <Text className='cal-stat-v'>¥{format(cfg.expense)}</Text>
            </View>
            <View className='cal-stat mid'>
              <Text className='cal-stat-k'>{cfg.statTitle}收入</Text>
              <Text className='cal-stat-v income'>¥{format(cfg.income)}</Text>
            </View>
            <View className='cal-stat'>
              <Text className='cal-stat-k'>{cfg.statTitle}结余</Text>
              <Text className='cal-stat-v blue'>+¥{format(cfg.balance)}</Text>
            </View>
          </View>
        </View>

        {/* 收支记录 */}
        <View className='rec-head'>
          <Text className='rec-head-t'>{cfg.statTitle}收支记录</Text>
          <Text className='rec-head-n'>共 {filtered.length} 条</Text>
        </View>

        <View className='card rec-card'>
          {visible.map((r, i) => (
            <View className='rec' key={`${r.day}-${r.time}-${i}`}>
              <View className='rec-ico'><Text>{r.icon}</Text></View>
              <View className='rec-main'>
                <Text className='rec-title'>{r.title}</Text>
                <Text className='rec-meta'>{r.via} · 12-{pad(r.day)} {r.time}</Text>
              </View>
              <Text className={`rec-amt ${r.income ? 'income' : 'expense'}`}>
                {r.income ? '+' : '-'}¥{format(r.amount.replace('-', ''))}
              </Text>
            </View>
          ))}
          {filtered.length > 10 && (
            <View className='showall' onClick={() => setShowAll((v) => !v)}>
              <Text>{showAll ? '收起' : `显示全部（共 ${filtered.length} 条）`}</Text>
            </View>
          )}
        </View>
      </View>

      <TabBar active='calendar' />
    </View>
  )
}

function DayCell({
  day,
  net,
  inRange,
  selected,
  onClick
}: {
  day: number
  net: string
  inRange: boolean
  selected: boolean
  onClick: () => void
}) {
  const negative = net.startsWith('-')
  const absStr = net.replace('-', '')
  const isZero = Number(net) === 0
  const sign = isZero ? 'zero' : negative ? 'neg' : 'pos'
  const text = isZero ? '0.00' : `${negative ? '-' : '+'}${format(absStr)}`
  const cls = ['c-day', inRange ? 'c-inrange' : '', selected ? 'c-sel' : ''].filter(Boolean).join(' ')
  return (
    <View className={cls} onClick={onClick}>
      <Text className='c-day-num'>{day}</Text>
      <Text className={`c-val ${sign}`}>{text}</Text>
    </View>
  )
}

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}
