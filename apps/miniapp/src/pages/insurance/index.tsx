import { useDidShow, navigateTo, showToast, showModal } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules, summarize, money, daysUntil, groupByCategory,
  type FinanceProduct, type FinanceCategory
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { DEMO_POLICIES, DEMO_INSURANCE_TYPES, findDemoCategory } from '../../utils/finance-demo'
import './index.scss'

function statusOf(p: FinanceProduct): { key: 'ok' | 'warn' | 'mute'; text: string } {
  if (p.status !== 'holding') return { key: 'mute', text: '已归档' }
  if (!p.payDay) return { key: 'mute', text: '待缴费' }
  const d = daysUntil(p.expiryDate, Date.now())
  if (d >= 0 && d <= 30) return { key: 'warn', text: `${d}天后到期` }
  return { key: 'ok', text: '保障中' }
}

/** 保险主页：Hero 保额 + 到期提醒 + 险种筛选 + 保单清单 + 保费构成 + 快捷工具 + 悬浮新增 */
export default function InsurancePage() {
  const [policies, setPolicies] = useState<FinanceProduct[]>([])
  const [types, setTypes] = useState<FinanceCategory[]>([])
  const [demo, setDemo] = useState(false)
  const [cat, setCat] = useState('all')

  const load = async () => {
    try {
      const [list, cats] = await Promise.all([
        getModules().finance.list({ kind: 'insurance' }),
        getModules().finance.listCategories('insurance')
      ])
      setDemo(false)
      setPolicies(Array.isArray(list) ? list : [])
      setTypes(Array.isArray(cats) ? cats : [])
    } catch (e) {
      console.warn('[保险] 云服务不可用，使用演示数据', e)
      setDemo(true)
      setPolicies(DEMO_POLICIES)
      setTypes(DEMO_INSURANCE_TYPES)
    }
  }
  useDidShow(() => { load() })

  const summary = useMemo(() => summarize(policies, 'insurance', Date.now()), [policies])
  const composition = useMemo(
    () => groupByCategory(policies, types, (p) => p.premium || '0'),
    [policies, types]
  )
  const catName = (id: string) => {
    const c = types.find((x) => x._id === id)
    return c ? c.name : (demo ? findDemoCategory(id) : '未分类')
  }
  const visible = useMemo(
    () => (cat === 'all' ? policies : policies.filter((p) => p.categoryId === cat)),
    [policies, cat]
  )

  const expiring = policies
    .filter((p) => { const d = daysUntil(p.expiryDate, Date.now()); return d >= 0 && d <= 30 })
    .sort((a, b) => (a.expiryDate || 0) - (b.expiryDate || 0))[0]

  const goDetail = (p: FinanceProduct) => navigateTo({ url: `/pages/policy-detail/index?id=${p._id}` })

  const addPolicy = async () => {
    const nameR = await showModal({
      title: '新增保单', content: '请输入保单名称', editable: true, placeholderText: '如：百万医疗险'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!nameR.confirm || !nameR.content || !nameR.content.trim()) return
    if (demo) {
      showToast({ title: '演示模式不可新增，连接云后可用', icon: 'none' })
      return
    }
    try {
      await getModules().finance.create({
        name: nameR.content.trim(), kind: 'insurance',
        categoryId: types[0]?._id || '', platform: '', insured: '本人',
        initialAmount: '0', currentAmount: '0', coverage: '0', premium: '0', buyDate: Date.now()
      })
      showToast({ title: '已新增保单', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '新增失败', icon: 'none' })
      console.error('[保险] 新增失败', e)
    }
  }

  return (
    <View className='fi-page'>
      {demo && <View className='demo-tip'><Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text></View>}

      <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='fi-op' onClick={() => navigateTo({ url: '/pages/finance/index' })}>理财</View>
        <Text className='fi-ttl'>理财保险中心</Text>
        <View className='fi-op' onClick={() => navigateTo({ url: '/pages/insurance-type/index' })}>管理</View>
      </View>

      <View className='fi-tabs'>
        <View className='fi-tab' onClick={() => navigateTo({ url: '/pages/finance/index' })}><Text>理财</Text></View>
        <View className='fi-tab on'><Text>保险</Text></View>
      </View>

      <View className='fi-hero'>
        <Text className='fi-hero-lbl'>累计保额 (元)</Text>
        <View className='fi-hero-big'>¥ {money(summary.total)}</View>
        <View className='fi-hero-sub'>在保 {summary.count} 份 · 为自己和家人多一份安心</View>
        <View className='fi-split'>
          <View className='fi-split-cell'><View className='fi-split-k'>在保保单</View><View className='fi-split-v'>{summary.count}<small> 份</small></View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>本年度保费</View><View className='fi-split-v'>¥{money(summary.annualPremium || '0')}</View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>待缴费</View><View className='fi-split-v'>{summary.pendingCount || 0}<small> 份</small></View></View>
        </View>
      </View>

      {expiring && (
        <View className='fi-notice' onClick={() => goDetail(expiring)}>
          <View className='fi-notice-ic'><Text>!</Text></View>
          <Text className='fi-notice-t'><Text style={{ fontWeight: 600 }}>{expiring.name}</Text> 将于 {daysUntil(expiring.expiryDate, Date.now())} 天后到期，记得续保</Text>
          <Text className='fi-notice-go'>去处理 ›</Text>
        </View>
      )}

      <View className='fi-seg'>
        <View className={`fi-seg-i ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}><Text>全部 {policies.length}</Text></View>
        {types.filter((t) => t.enabled).slice(0, 4).map((t) => (
          <View key={t._id} className={`fi-seg-i ${cat === t._id ? 'on' : ''}`} onClick={() => setCat(t._id)}>
            <Text>{t.name.replace('险', '')} {policies.filter((p) => p.categoryId === t._id).length}</Text>
          </View>
        ))}
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>我的保单</Text><Text className='fi-sec-e'>共 {visible.length} 份</Text></View>
      <View className='fi-list'>
        {visible.map((p) => {
          const st = statusOf(p)
          return (
            <View className='fi-row' key={p._id} onClick={() => goDetail(p)}>
              <View className='fi-ic'><Text>{p.name.slice(0, 1)}</Text></View>
              <View className='fi-info'>
                <Text className='fi-info-b'>{p.name}</Text>
                <Text className='fi-info-s'>{catName(p.categoryId)} · 被保人：{p.insured || '本人'}</Text>
              </View>
              <View className='fi-val'>
                <Text className='fi-amt'>¥{money(p.coverage || '0')}</Text>
                <Text className={`fi-st ${st.key}`}>{st.text}</Text>
              </View>
            </View>
          )
        })}
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>本年度保费构成</Text><Text className='fi-sec-e'>合计 ¥{money(summary.annualPremium || '0')}</Text></View>
      <View className='fi-card'>
        {composition.map((c) => (
          <View key={c.categoryId}>
            <View className='fi-prem-row'><Text className='sub'>{c.name}</Text><Text>¥{money(c.amount)} · {c.percent}%</Text></View>
            <View className='fi-bar'><View className='fi-bar-i' style={{ width: `${c.percent}%` }} /></View>
          </View>
        ))}
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>快捷工具</Text></View>
      <View className='fi-list'>
        <View className='fi-row' onClick={() => showToast({ title: '缴费记录 · 页面开发中', icon: 'none' })}><View className='fi-ic'><Text>缴</Text></View><View className='fi-info'><Text className='fi-info-b'>缴费记录</Text><Text className='fi-info-s'>缴费明细 · 续费提醒</Text></View><Text className='fi-arrow'>›</Text></View>
        <View className='fi-row' onClick={() => navigateTo({ url: '/pages/insurance-type/index' })}><View className='fi-ic'><Text>险</Text></View><View className='fi-info'><Text className='fi-info-b'>险种管理</Text><Text className='fi-info-s'>默认种子 + 自定义 · 排序启停</Text></View><Text className='fi-arrow'>›</Text></View>
        <View className='fi-row' onClick={() => showToast({ title: '理赔服务 · 页面开发中', icon: 'none' })}><View className='fi-ic'><Text>赔</Text></View><View className='fi-info'><Text className='fi-info-b'>理赔服务</Text><Text className='fi-info-s'>报案 · 进度跟踪</Text></View><Text className='fi-arrow'>›</Text></View>
      </View>

      <View className='fi-foot'>保额与保费为演示数据，仅用于界面展示；保单缴费可生成流水，删除进回收站。</View>

      <View className='fi-fab' onClick={addPolicy}><Text className='plus'>+</Text>新增保单</View>
    </View>
  )
}
