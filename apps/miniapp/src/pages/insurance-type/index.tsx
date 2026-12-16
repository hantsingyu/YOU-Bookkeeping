import { useDidShow, navigateBack, showToast, showModal } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import { getModules, type FinanceCategory } from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { DEMO_INSURANCE_TYPES } from '../../utils/finance-demo'
import './index.scss'

/** 险种管理：默认种子 + 自定义，拖动排序 + 启停 + 增删（编辑态） */
export default function InsuranceTypePage() {
  const [items, setItems] = useState<FinanceCategory[]>([])
  const [demo, setDemo] = useState(false)

  const load = async () => {
    try {
      const list = await getModules().finance.listCategories('insurance')
      setDemo(false)
      setItems(Array.isArray(list) ? list : [])
    } catch (e) {
      console.warn('[险种管理] 云服务不可用，使用演示数据', e)
      setDemo(true)
      setItems(DEMO_INSURANCE_TYPES.map((x) => ({ ...x })))
    }
  }
  useDidShow(() => { load() })

  const toggle = async (item: FinanceCategory) => {
    const enabled = !item.enabled
    setItems((prev) => prev.map((x) => x._id === item._id ? { ...x, enabled } : x))
    if (demo) return
    try {
      await getModules().finance.updateCategory(item._id, { enabled } as any)
    } catch (e) {
      showToast({ title: '操作失败', icon: 'none' })
      load()
    }
  }

  const move = async (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = items.slice()
    const tmp = next[index]; next[index] = next[target]; next[target] = tmp
    const reordered = next.map((x, i) => ({ ...x, order: i }))
    setItems(reordered)
    if (demo) return
    try {
      await getModules().finance.reorderCategories(reordered.map((x) => ({ id: x._id, order: x.order })))
    } catch (e) {
      showToast({ title: '排序失败', icon: 'none' })
    }
  }

  const add = async () => {
    const r = await showModal({
      title: '新增险种', content: '输入险种名称', editable: true, placeholderText: '如：宠物险'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!r.confirm || !r.content || !r.content.trim()) return
    if (demo) { showToast({ title: '演示模式不可新增，连接云后可用', icon: 'none' }); return }
    try {
      await getModules().finance.createCategory({ name: r.content.trim(), scope: 'insurance' } as any)
      showToast({ title: '已新增险种', icon: 'success' })
      load()
    } catch (e) { showToast({ title: '新增失败', icon: 'none' }) }
  }

  const edit = async (item: FinanceCategory) => {
    const r = await showModal({
      title: '重命名险种', content: '输入新名称', editable: true, placeholderText: item.name
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!r.confirm || !r.content || !r.content.trim()) return
    if (demo) { showToast({ title: '演示模式不可修改', icon: 'none' }); return }
    try {
      await getModules().finance.updateCategory(item._id, { name: r.content.trim() } as any)
      showToast({ title: '已更新', icon: 'success' })
      load()
    } catch (e) { showToast({ title: '修改失败', icon: 'none' }) }
  }

  return (
    <View className='fi-page'>
      {demo && <View className='demo-tip'><Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text></View>}

      <View className='fi-top' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='fi-back' onClick={() => navigateBack()}>‹</View>
        <Text className='fi-ttl'>险种管理</Text>
        <View className='fi-op solid' onClick={() => navigateBack()}>完成</View>
      </View>

      <View className='fi-notice' style={{ background: $brandSoft, borderColor: $brandSoft }}>
        <View className='fi-notice-ic' style={{ background: '#fff', color: $brandHex }}><Text>i</Text></View>
        <Text className='fi-notice-t' style={{ color: $inkSub }}>默认险种可直接修改；支持自定义、排序、启停。删除后进入回收站，30 天内可恢复。</Text>
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>我的险种</Text><Text className='fi-sec-e'>共 {items.length} 个 · 启用 {items.filter((x) => x.enabled).length}</Text></View>
      <View className='fi-list'>
        {items.map((item, i) => (
          <View className='fi-row' key={item._id}>
            <View className='fi-drag' onClick={() => showModal({
              title: item.name,
              content: '选择操作',
              confirmText: '上移',
              cancelText: '下移',
              success: (r) => move(i, r.confirm ? -1 : 1)
            })}>☰</View>
            <View className='fi-ic' onClick={() => edit(item)}><Text>{item.name.slice(0, 1)}</Text></View>
            <View className='fi-info' onClick={() => edit(item)}>
              <Text className='fi-info-b'>{item.name}</Text>
              <Text className='fi-info-s'>{item.system ? '默认' : '自定义'} · {item.order + 1}</Text>
            </View>
            <View className={`fi-toggle ${item.enabled ? 'on' : ''}`} onClick={() => toggle(item)} />
          </View>
        ))}
      </View>

      <View className='fi-sec'><Text className='fi-sec-h'>说明</Text></View>
      <View className='fi-card' style={{ fontSize: '24rpx', color: $inkSub, lineHeight: 1.8 }}>
        <Text>拖动 ☰ 调整顺序；开关控制险种启用状态。{'\n'}已关联保单的险种不可删除，需先迁移保单。{'\n'}险种仅用于归类统计，不影响保单权益。</Text>
      </View>

      <View className='fi-foot'>默认种子：健康 / 意外 / 车险 / 寿险 / 财产，均可自定义修改。</View>

      <View className='fi-fab' onClick={add}><Text className='plus'>+</Text>新增险种</View>
    </View>
  )
}

// 颜色常量（仅用于本页提示条内联样式，与 tokens 一致）
const $brandSoft = '#eaf1ff'
const $brandHex = '#1e6fff'
const $inkSub = '#6b7684'
