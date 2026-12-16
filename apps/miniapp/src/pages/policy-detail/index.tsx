import { useDidShow, useRouter, navigateBack, showToast, showModal } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import { getModules, money, type FinanceProduct, type FinanceClaim } from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { DEMO_POLICIES, findDemoCategory } from '../../utils/finance-demo'
import './index.scss'

function fmtDate(ts?: number): string {
  if (!ts) return '—'
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 保单详情：Hero + 保单信息 + 受益人标签 + 理赔文字 + 云附件 + 缴费记录 + 悬浮记缴费 */
export default function PolicyDetailPage() {
  const router = useRouter()
  const id = router.params.id || ''
  const [p, setP] = useState<FinanceProduct | null>(null)
  const [demo, setDemo] = useState(false)
  const [catName, setCatName] = useState('')

  const load = async () => {
    try {
      const list = await getModules().finance.list({ kind: 'insurance' })
      const found = (Array.isArray(list) ? list : []).find((x) => x._id === id)
      if (!found) throw new Error('未找到保单')
      setDemo(false)
      setP(found)
      const cats = await getModules().finance.listCategories('insurance')
      setCatName((cats as any[]).find((c) => c._id === found.categoryId)?.name || '未分类')
    } catch (e) {
      console.warn('[保单详情] 云服务不可用，使用演示数据', e)
      const found = DEMO_POLICIES.find((x) => x._id === id) || DEMO_POLICIES[0]
      setDemo(true)
      setP(found)
      setCatName(findDemoCategory(found.categoryId))
    }
  }
  useDidShow(() => { load() })

  const addBeneficiary = async () => {
    if (!p) return
    const r = await showModal({
      title: '添加受益人', content: '输入受益人标签（如：配偶 · 小明）', editable: true, placeholderText: '称谓 · 姓名'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!r.confirm || !r.content || !r.content.trim()) return
    if (demo) { showToast({ title: '演示模式不可修改', icon: 'none' }); return }
    try {
      const list = [...(p.beneficiaries || []), r.content.trim()]
      await getModules().finance.update(p._id, { beneficiaries: list } as any)
      showToast({ title: '已添加受益人', icon: 'success' })
      load()
    } catch (e) { showToast({ title: '添加失败', icon: 'none' }) }
  }

  const addClaim = async () => {
    if (!p) return
    const r = await showModal({
      title: '记录理赔进度', content: '输入理赔流程文字', editable: true, placeholderText: '如：已提交材料，等待审核'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!r.confirm || !r.content || !r.content.trim()) return
    if (demo) { showToast({ title: '演示模式不可修改', icon: 'none' }); return }
    try {
      const claim: FinanceClaim = { date: Date.now(), text: r.content.trim() }
      const claims = [...(p.claims || []), claim]
      await getModules().finance.update(p._id, { claims } as any)
      showToast({ title: '已记录理赔进度', icon: 'success' })
      load()
    } catch (e) { showToast({ title: '记录失败', icon: 'none' }) }
  }

  const recordPremium = async () => {
    if (!p) return
    const r = await showModal({
      title: '记录缴费', content: '输入本次缴费金额', editable: true, placeholderText: p.premium || '0'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!r.confirm || !r.content) return
    if (demo) { showToast({ title: '演示模式不可记录', icon: 'none' }); return }
    try {
      await getModules().finance.addUpdate({ productId: p._id, amount: r.content.trim(), note: '保单缴费' } as any)
      showToast({ title: '已记录缴费并生成流水', icon: 'success' })
      load()
    } catch (e) { showToast({ title: '记录失败', icon: 'none' }) }
  }

  if (!p) {
    return (
      <View className='fi-page'>
        <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
          <View className='fi-back' onClick={() => navigateBack()}>‹</View>
          <Text className='fi-ttl'>保单详情</Text><View className='fi-op' />
        </View>
        <View className='fi-foot' style={{ marginTop: 120 }}>加载中…</View>
      </View>
    )
  }

  return (
    <View className='fi-page'>
      {demo && <View className='demo-tip'><Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text></View>}

      <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='fi-back' onClick={() => navigateBack()}>‹</View>
        <Text className='fi-ttl'>保单详情</Text>
        <View className='fi-op' onClick={() => showToast({ title: '编辑保单 · 页面开发中', icon: 'none' })}>编辑</View>
      </View>

      <View className='fi-hero'>
        <View className='fi-top' style={{ padding: 0 }}>
          <View>
            <Text style={{ fontSize: '36rpx', fontWeight: 700 }}>{p.name}</Text>
            <View style={{ fontSize: '22rpx', opacity: .85, marginTop: '10rpx' }}>{catName} · 被保人：{p.insured || '本人'}</View>
          </View>
          <View className='fi-st ok' style={{ background: 'rgba(255,255,255,.16)', color: '#fff', border: '1rpx solid rgba(255,255,255,.55)' }}>保障中</View>
        </View>
        <View className='fi-hero-lbl' style={{ marginTop: '28rpx' }}>保额</View>
        <View className='fi-hero-big'>¥ {money(p.coverage || '0')}</View>
        <View className='fi-split'>
          <View className='fi-split-cell'><View className='fi-split-k'>年缴保费</View><View className='fi-split-v'>¥{money(p.premium || '0')}</View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>缴费日</View><View className='fi-split-v'>{p.payDay || '—'}</View></View>
          <View className='fi-split-cell'><View className='fi-split-k'>保障至</View><View className='fi-split-v' style={{ fontSize: '24rpx' }}>{fmtDate(p.expiryDate)}</View></View>
        </View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>保单信息</Text></View>
      <View className='fi-info-card'>
        <View className='fi-info-li'><Text className='fi-info-k'>保险公司</Text><Text className='fi-info-v'>{p.platform || '—'}</Text></View>
        <View className='fi-info-li'><Text className='fi-info-k'>保单号</Text><Text className='fi-info-v mask'>P2••••••••3821</Text></View>
        <View className='fi-info-li'><Text className='fi-info-k'>投保日期</Text><Text className='fi-info-v'>{fmtDate(p.buyDate)}</Text></View>
        <View className='fi-info-li'><Text className='fi-info-k'>状态</Text><Text className='fi-info-v'>{p.status === 'holding' ? '保障中' : '已归档'}</Text></View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>受益人</Text><Text className='fi-sec-e'>文字标签</Text></View>
      <View className='fi-card'>
        <View className='fi-tags'>
          {(p.beneficiaries || []).map((b, i) => (
            <View className='fi-tag' key={i} onClick={() => showToast({ title: b, icon: 'none' })}><Text>{b}</Text></View>
          ))}
          <View className='fi-tag add' onClick={addBeneficiary}><Text>+ 添加</Text></View>
        </View>
        <View className='fi-hint'>每位受益人一个标签，点击标签可查看或管理。</View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>理赔记录</Text><Text className='fi-sec-e'>文字流程</Text></View>
      <View className='fi-card'>
        {(p.claims || []).map((c, i) => (
          <View className='fi-note' key={i}><Text style={{ fontWeight: 600 }}>{fmtDate(c.date)}</Text> {c.text}</View>
        ))}
        {(p.claims || []).length === 0 && <View className='fi-hint'>暂无理赔记录</View>}
        <View className='fi-act' onClick={addClaim}>+ 记录理赔进度</View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>保单附件</Text><Text className='fi-sec-e'>存于云端</Text></View>
      <View className='fi-card'>
        {(p.attachments || []).map((a, i) => (
          <View className='fi-file' key={i}>
            <View className='fi-file-ic'><Text>{a.ext || 'FILE'}</Text></View>
            <View className='fi-file-n'>
              <Text className='fi-info-b'>{a.name}</Text>
              <Text className='fi-info-s'>{a.size ? (a.size / 1048576).toFixed(1) : '0'} MB · {fmtDate(a.uploadedAt)}</Text>
            </View>
            <View className='fi-cloud'><Text>云端</Text></View>
          </View>
        ))}
        {(p.attachments || []).length === 0 && <View className='fi-hint'>暂无附件，点击上传保单影像存于云端。</View>}
        <View className='fi-act' onClick={() => showToast({ title: '上传附件 · 需先配置文件上传云函数', icon: 'none' })}>+ 上传附件</View>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>缴费记录</Text><Text className='fi-sec-e'>已生成流水</Text></View>
      <View className='fi-list'>
        <View className='fi-row'>
          <View className='fi-ic'><Text>缴</Text></View>
          <View className='fi-info'><Text className='fi-info-b'>年度缴费</Text><Text className='fi-info-s'>{fmtDate(p.buyDate)} · 已生成流水</Text></View>
          <View className='fi-val'><Text className='fi-amt expense'>-¥{money(p.premium || '0')}</Text></View>
        </View>
      </View>

      <View className='fi-foot'>删除保单将进入回收站，30 天内可恢复。</View>

      <View className='fi-fab' onClick={recordPremium}><Text className='plus'>+</Text>记录一笔缴费</View>
    </View>
  )
}
