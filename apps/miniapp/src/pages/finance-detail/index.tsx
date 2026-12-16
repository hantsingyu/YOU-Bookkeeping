import { useDidShow, useRouter, navigateBack, showToast, showModal } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules, projectYield, monthsToYears, money,
  type FinanceProduct, type HoldingUpdate, type YieldMethod
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { DEMO_INVESTMENTS, DEMO_UPDATES, findDemoCategory } from '../../utils/finance-demo'
import './index.scss'

function fmtDate(ts?: number): string {
  if (!ts) return '—'
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const METHODS: { key: YieldMethod; label: string }[] = [
  { key: 'simple', label: '单利' },
  { key: 'compound', label: '复利' },
  { key: 'maturity', label: '到期还本付息' }
]

/** 理财产品详情：Hero + 产品信息 + 收益测算(多口径) + 持仓更新历史 + 交易记录 + 悬浮记更新 */
export default function FinanceDetailPage() {
  const router = useRouter()
  const id = router.params.id || ''
  const [p, setP] = useState<FinanceProduct | null>(null)
  const [cats, setCats] = useState<{ _id: string; name: string }[]>([])
  const [updates, setUpdates] = useState<HoldingUpdate[]>([])
  const [demo, setDemo] = useState(false)
  const [method, setMethod] = useState<YieldMethod>('simple')

  const load = async () => {
    try {
      const list = await getModules().finance.list({ kind: 'investment' })
      const found = (Array.isArray(list) ? list : []).find((x) => x._id === id)
      if (!found) throw new Error('未找到产品')
      setDemo(false)
      setP(found)
      const [categories, ups] = await Promise.all([
        getModules().finance.listCategories('finance'),
        getModules().finance.listUpdates(found._id)
      ])
      setCats((categories as any[]).map((c) => ({ _id: c._id, name: c.name })))
      setUpdates(Array.isArray(ups) ? ups : [])
      setMethod(found.yieldMethod || 'simple')
    } catch (e) {
      console.warn('[理财详情] 云服务不可用，使用演示数据', e)
      const found = DEMO_INVESTMENTS.find((x) => x._id === id) || DEMO_INVESTMENTS[0]
      setDemo(true)
      setP(found)
      setUpdates(DEMO_UPDATES.filter((u) => u.productId === found._id).length
        ? DEMO_UPDATES.filter((u) => u.productId === found._id)
        : DEMO_UPDATES)
      setMethod(found.yieldMethod || 'simple')
    }
  }
  useDidShow(() => { load() })

  const catName = (cid: string) => cats.find((c) => c._id === cid)?.name || (demo ? findDemoCategory(cid) : '未分类')
  const years = p ? monthsToYears(p.termMonths) : 0
  const isFixed = !!p?.annualRate

  const addUpdate = async () => {
    if (!p) return
    const r = await showModal({
      title: '更新持仓', content: '输入当前持仓金额', editable: true, placeholderText: p.currentAmount
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!r.confirm || !r.content) return
    if (demo) { showToast({ title: '演示模式不可更新，连接云后可用', icon: 'none' }); return }
    try {
      await getModules().finance.addUpdate({ productId: p._id, amount: r.content.trim(), note: '手动更新持仓' } as any)
      showToast({ title: '已记录持仓更新', icon: 'success' })
      load()
    } catch (e) { showToast({ title: '更新失败', icon: 'none' }) }
  }

  const changeMethod = async (m: YieldMethod) => {
    setMethod(m)
    if (demo || !p) return
    try {
      await getModules().finance.update(p._id, { yieldMethod: m } as any)
    } catch (e) { /* 本地切换仍生效 */ }
  }

  if (!p) {
    return (
      <View className='fi-page'>
        <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
          <View className='fi-back' onClick={() => navigateBack()}>‹</View>
          <Text className='fi-ttl'>产品详情</Text><View className='fi-op' />
        </View>
        <View className='fi-foot' style={{ marginTop: 120 }}>加载中…</View>
      </View>
    )
  }

  const proj = projectYield(p.initialAmount, p.annualRate || '0', years, method)

  return (
    <View className='fi-page'>
      {demo && <View className='demo-tip'><Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text></View>}

      <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='fi-back' onClick={() => navigateBack()}>‹</View>
        <Text className='fi-ttl'>产品详情</Text>
        <View className='fi-op' onClick={() => showToast({ title: '编辑产品 · 页面开发中', icon: 'none' })}>编辑</View>
      </View>

      <View className='fi-hero'>
        <View className='fi-top' style={{ padding: 0 }}>
          <View>
            <Text style={{ fontSize: '36rpx', fontWeight: 700 }}>{p.name}</Text>
            <View style={{ fontSize: '22rpx', opacity: .85, marginTop: '10rpx' }}>{isFixed ? '固定收益型' : '基本信息型'} · {p.platform}</View>
          </View>
          <View className='fi-st ok' style={{ background: 'rgba(255,255,255,.16)', color: '#fff', border: '1rpx solid rgba(255,255,255,.55)' }}>持有中</View>
        </View>
        <View className='fi-hero-lbl' style={{ marginTop: '28rpx' }}>当前持仓金额</View>
        <View className='fi-hero-big'>¥ {money(p.currentAmount)}</View>
        <View className='fi-hero-sub'>累计投入 ¥{money(p.initialAmount)} · 累计收益 <Text>+¥{money(String(Number(p.currentAmount) - Number(p.initialAmount)))}</Text></View>
        <View className='fi-split'>
          <View className='fi-split-cell'><View className='fi-split-k'>预期年化</View><View className='fi-split-v'>{p.annualRate ? p.annualRate + '%' : '—'}</View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>存期</View><View className='fi-split-v'>{p.termMonths ? p.termMonths + ' 月' : '—'}</View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>到期日</View><View className='fi-split-v' style={{ fontSize: '24rpx' }}>{p.maturityDate ? fmtDate(p.maturityDate) : '—'}</View></View>
        </View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>产品信息</Text></View>
      <View className='fi-info-card'>
        <View className='fi-info-li'><Text className='fi-info-k'>产品类别</Text><Text className='fi-info-v'>{catName(p.categoryId)}</Text></View>
        <View className='fi-info-li'><Text className='fi-info-k'>买入平台</Text><Text className='fi-info-v'>{p.platform || '—'}</Text></View>
        <View className='fi-info-li'><Text className='fi-info-k'>买入日期</Text><Text className='fi-info-v'>{fmtDate(p.buyDate)}</Text></View>
        {p.code && <View className='fi-info-li'><Text className='fi-info-k'>代码</Text><Text className='fi-info-v'>{p.code}</Text></View>}
        <View className='fi-info-li'><Text className='fi-info-k'>计息方式</Text><Text className='fi-info-v'>{METHODS.find((m) => m.key === method)?.label}</Text></View>
      </View>

      {isFixed && (
        <View>
          <View className='fi-sec'><Text className='fi-sec-h'>收益测算</Text><Text className='fi-sec-e'>多口径可选</Text></View>
          <View className='fi-card'>
            <View className='fi-calcs'>
              {METHODS.map((m) => {
                const pr = projectYield(p.initialAmount, p.annualRate || '0', years, m.key)
                return (
                  <View key={m.key} className={`fi-calc ${method === m.key ? 'on' : ''}`} onClick={() => changeMethod(m.key)}>
                    <View className='fi-calc-m'>{m.label}</View>
                    <View className='fi-calc-v'>+¥{money(pr.interest)}</View>
                    <View className='fi-calc-tick'>{method === m.key ? '当前口径 ✓' : ' '}</View>
                  </View>
                )
              })}
            </View>
            <View className='fi-hint'>按本金 ¥{money(p.initialAmount)}、年化 {p.annualRate}%、{p.termMonths || 0} 月估算（{method === 'compound' ? '复利' : method === 'maturity' ? '到期还本付息' : '单利'}），仅供参考。</View>
          </View>
        </View>
      )}

      <View className='fi-sec'><Text className='fi-sec-h'>持仓更新记录</Text><Text className='fi-sec-e'>手动更新 · 留历史</Text></View>
      <View className='fi-card'>
        {updates.map((u) => (
          <View className='fi-hist' key={u._id}>
            <View className='fi-hist-dot' />
            <View className='fi-hist-d'>
              <Text className='fi-hist-b'>{fmtDate(u.happenedAt)}</Text>
              <Text className='fi-hist-s'>{u.note || '手动更新'}</Text>
            </View>
            <Text className='fi-hist-v'>¥{money(u.amount)}</Text>
          </View>
        ))}
        {updates.length === 0 && <View className='fi-hint'>暂无更新记录</View>}
        <View className='fi-act' onClick={addUpdate}>+ 记录持仓更新</View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>交易记录</Text><Text className='fi-sec-e'>买入/赎回转流水</Text></View>
      <View className='fi-list'>
        <View className='fi-row'>
          <View className='fi-ic'><Text>买</Text></View>
          <View className='fi-info'><Text className='fi-info-b'>初始买入</Text><Text className='fi-info-s'>{fmtDate(p.buyDate)} · {p.platform}</Text></View>
          <View className='fi-val'><Text className='fi-amt expense'>-¥{money(p.initialAmount)}</Text></View>
        </View>
      </View>

      <View className='fi-foot'>到期/赎回后自动归档，也可手动改状态；删除产品进入回收站，30 天内可恢复。</View>

      <View className='fi-fab' onClick={addUpdate}><Text className='plus'>+</Text>记录持仓更新</View>
    </View>
  )
}
