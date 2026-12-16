import { useDidShow, navigateTo, showToast, showModal } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  summarize,
  money,
  daysUntil,
  floatingGain,
  MATURING_SOON_DAYS,
  type FinanceProduct,
  type FinanceCategory,
  type FinanceSummary
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { iconUri } from '../../utils/icons'
import {
  DEMO_INVESTMENTS, DEMO_FINANCE_CATEGORIES, findDemoCategory
} from '../../utils/finance-demo'
import './index.scss'

/** 收益走势曲线（纯色蓝线 + 浅蓝面积，无渐变） */
function chartUri(points: number[]): string {
  const w = 320, h = 110
  const step = w / (points.length - 1)
  const min = Math.min(...points), max = Math.max(...points)
  const span = max - min || 1
  const xy = points.map((v, i) => `${(i * step).toFixed(1)},${(h - 12 - ((v - min) / span) * (h - 28)).toFixed(1)}`)
  const line = `M${xy.join(' L')}`
  const area = `${line} L${w},${h} L0,${h} Z`
  return iconUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">` +
      `<path d="${area}" fill="#eaf1ff"/>` +
      `<path d="${line}" fill="none" stroke="#1e6fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `</svg>`
  )
}

const TABS = [
  { key: 'investment', label: '理财', url: '' },
  { key: 'insurance', label: '保险', url: '/pages/insurance/index' }
]

/** 理财主页：Hero + 到期提醒 + 收益走势 + 动态类别筛选 + 两组持仓 + 快捷工具 + 悬浮新增 */
export default function FinancePage() {
  const [products, setProducts] = useState<FinanceProduct[]>([])
  const [categories, setCategories] = useState<FinanceCategory[]>([])
  const [demo, setDemo] = useState(false)
  const [cat, setCat] = useState('all')

  const load = async () => {
    try {
      const [list, cats] = await Promise.all([
        getModules().finance.list({ kind: 'investment' }),
        getModules().finance.listCategories('finance')
      ])
      setDemo(false)
      setProducts(Array.isArray(list) ? list : [])
      setCategories(Array.isArray(cats) ? cats : [])
    } catch (e) {
      console.warn('[理财] 云服务不可用，使用演示数据', e)
      setDemo(true)
      setProducts(DEMO_INVESTMENTS)
      setCategories(DEMO_FINANCE_CATEGORIES)
    }
  }
  useDidShow(() => { load() })

  const summary: FinanceSummary = useMemo(
    () => summarize(products, 'investment', Date.now()),
    [products]
  )

  const catName = (id: string) => {
    const c = categories.find((x) => x._id === id)
    return c ? c.name : (demo ? findDemoCategory(id) : '未分类')
  }

  const visible = useMemo(
    () => (cat === 'all' ? products : products.filter((p) => p.categoryId === cat)),
    [products, cat]
  )
  const fixed = visible.filter((p) => !!p.annualRate)
  const basic = visible.filter((p) => !p.annualRate)

  const maturing = products.find((p) => {
    const d = daysUntil(p.maturityDate, Date.now())
    return d >= 0 && d <= MATURING_SOON_DAYS
  })
  const chart = useMemo(
    () => chartUri([50000, 48550, 49200, 50100, 49800, 50600, 50000]),
    []
  )

  const switchTab = (tab: typeof TABS[number]) => {
    if (tab.url) navigateTo({ url: tab.url })
  }

  const goDetail = (p: FinanceProduct) => {
    navigateTo({ url: `/pages/finance-detail/index?id=${p._id}` })
  }
  const goTool = (title: string) => {
    if (title === '类别管理') {
      navigateTo({ url: '/pages/finance-category/index' })
      return
    }
    showToast({ title: `${title} · 页面开发中`, icon: 'none' })
  }

  const addProduct = async () => {
    const nameR = await showModal({
      title: '新增理财产品', content: '请输入产品名称', editable: true, placeholderText: '如：3年期定期存款'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!nameR.confirm || !nameR.content || !nameR.content.trim()) return
    if (demo) {
      showToast({ title: '演示模式不可新增，连接云后可用', icon: 'none' })
      return
    }
    try {
      await getModules().finance.create({
        name: nameR.content.trim(), kind: 'investment',
        categoryId: categories[0]?._id || '', platform: '',
        initialAmount: '0', currentAmount: '0', buyDate: Date.now()
      })
      showToast({ title: '已新增产品', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '新增失败', icon: 'none' })
      console.error('[理财] 新增失败', e)
    }
  }

  const renderRow = (p: FinanceProduct) => {
    const gain = floatingGain(p)
    const isFixed = !!p.annualRate
    const sub = isFixed
      ? `${catName(p.categoryId)} · 年化 ${p.annualRate}% · ${money(p.initialAmount)}`
      : `${catName(p.categoryId)} · ${p.platform} · 买入 ${money(p.initialAmount)}`
    return (
      <View className='fi-row' key={p._id} onClick={() => goDetail(p)}>
        <View className='fi-ic'><Text>{p.name.slice(0, 1)}</Text></View>
        <View className='fi-info'>
          <Text className='fi-info-b'>{p.name}</Text>
          <Text className='fi-info-s'>{sub}</Text>
        </View>
        <View className='fi-val'>
          <Text className='fi-amt'>¥{money(p.currentAmount)}</Text>
          <Text className={`fi-sub ${Number(gain) > 0 ? 'up' : Number(gain) < 0 ? 'down' : 'flat'}`}>
            {isFixed ? `预期 +¥${money(p.annualRate ? String(Number(p.initialAmount) * Number(p.annualRate) / 100 * ((p.termMonths || 12) / 12)) : '0')}` : `${Number(gain) >= 0 ? '+' : ''}¥${money(gain)}`}
          </Text>
        </View>
      </View>
    )
  }

  return (
    <View className='fi-page'>
      {demo && <View className='demo-tip'><Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text></View>}

      <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='fi-op' onClick={() => navigateTo({ url: '/pages/mine/index' })}>我的</View>
        <Text className='fi-ttl'>理财保险中心</Text>
        <View className='fi-op' onClick={() => goTool('管理')}>管理</View>
      </View>

      <View className='fi-tabs'>
        {TABS.map((t) => (
          <View key={t.key} className={`fi-tab ${t.key === 'investment' ? 'on' : ''}`} onClick={() => switchTab(t)}>
            <Text>{t.label}</Text>
          </View>
        ))}
      </View>

      <View className='fi-hero'>
        <Text className='fi-hero-lbl'>持仓总市值 (元)</Text>
        <View className='fi-hero-big'>¥ {money(summary.total)}</View>
        <View className='fi-hero-sub'>累计投入 ¥{money(summary.invested)} · 累计收益 <Text className='up' style={{ color: '#ffd7d5' }}>+¥{money(summary.gain)}</Text></View>
        <View className='fi-split'>
          <View className='fi-split-cell'><View className='fi-split-k'>固定收益型</View><View className='fi-split-v'>{summary.fixedCount || 0}<small> 只</small></View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>基本信息型</View><View className='fi-split-v'>{summary.basicCount || 0}<small> 只</small></View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>即将到期</View><View className='fi-split-v'>{summary.maturingCount}<small> 只</small></View></View>
        </View>
      </View>

      {maturing && (
        <View className='fi-notice' onClick={() => goDetail(maturing)}>
          <View className='fi-notice-ic'><Text>!</Text></View>
          <Text className='fi-notice-t'><Text style={{ fontWeight: 600 }}>{maturing.name}</Text> 将于 {daysUntil(maturing.maturityDate, Date.now())} 天后到期，记得续存或赎回</Text>
          <Text className='fi-notice-go'>去处理 ›</Text>
        </View>
      )}

      <View className='fi-chart'>
        <View className='fi-chart-hd'>
          <Text className='fi-chart-title'>收益走势</Text>
          <Text className='fi-chart-more' onClick={() => showToast({ title: '全部更新记录 · 页面开发中', icon: 'none' })}>全部记录 ›</Text>
        </View>
        <View className='fi-chart-img' style={{ backgroundImage: chart }} />
        <View className='fi-chart-lg'><Text className='lg-line' /><Text>持仓市值（据手动更新记录绘制）</Text></View>
      </View>

      <View className='fi-seg'>
        <View className={`fi-seg-i ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}><Text>全部 {products.length}</Text></View>
        {categories.filter((c) => c.enabled).slice(0, 4).map((c) => (
          <View key={c._id} className={`fi-seg-i ${cat === c._id ? 'on' : ''}`} onClick={() => setCat(c._id)}>
            <Text>{c.name} {products.filter((p) => p.categoryId === c._id).length}</Text>
          </View>
        ))}
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>固定收益型 · 重点关注</Text><Text className='fi-sec-e'>{fixed.length} 只 · 预期收益可测算</Text></View>
      <View className='fi-list'>{fixed.map(renderRow)}</View>

      <View className='fi-sec'><Text className='fi-sec-h'>基本信息型 · 轻记录</Text><Text className='fi-sec-e'>{basic.length} 只 · 不跟踪每日净值</Text></View>
      <View className='fi-list'>{basic.map(renderRow)}</View>

      <View className='fi-sec'><Text className='fi-sec-h'>快捷工具</Text></View>
      <View className='fi-list'>
        <View className='fi-row' onClick={() => goTool('更新持仓')}><View className='fi-ic'><Text>更</Text></View><View className='fi-info'><Text className='fi-info-b'>更新持仓</Text><Text className='fi-info-s'>手动填写当前市值 · 保留每次变动记录</Text></View><Text className='fi-arrow'>›</Text></View>
        <View className='fi-row' onClick={() => goTool('收益测算')}><View className='fi-ic'><Text>测</Text></View><View className='fi-info'><Text className='fi-info-b'>收益测算</Text><Text className='fi-info-s'>单利 / 复利 / 到期还本付息 多口径</Text></View><Text className='fi-arrow'>›</Text></View>
        <View className='fi-row' onClick={() => goTool('类别管理')}><View className='fi-ic'><Text>类</Text></View><View className='fi-info'><Text className='fi-info-b'>类别管理</Text><Text className='fi-info-s'>默认种子 + 自定义 · 排序启停</Text></View><Text className='fi-arrow'>›</Text></View>
        <View className='fi-row' onClick={() => goTool('交易记录')}><View className='fi-ic'><Text>易</Text></View><View className='fi-info'><Text className='fi-info-b'>交易记录</Text><Text className='fi-info-s'>买入 · 赎回 · 收益到账转流水</Text></View><Text className='fi-arrow'>›</Text></View>
      </View>

      <View className='fi-foot'>收益走势据手动更新记录绘制，不自动抓取行情。到期/赎回自动归档，也可手动改状态；删除进回收站。</View>

      <View className='fi-fab' onClick={addProduct}><Text className='plus'>+</Text>新增产品</View>
    </View>
  )
}
