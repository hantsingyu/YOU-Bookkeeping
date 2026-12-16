import { useDidShow, showToast, showModal, navigateBack } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  MODULES,
  type RecycleItem
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

type FilterKey = 'all' | string

/** 模块标识 → 中文名 + 首字图标（单色浅蓝底，不用彩色） */
const MODULE_META: Record<string, { label: string; icon: string }> = {
  [MODULES.ACCOUNT]: { label: '账户', icon: '账' },
  [MODULES.CATEGORY]: { label: '分类', icon: '分' },
  [MODULES.BILL]: { label: '流水', icon: '流' },
  [MODULES.BUDGET]: { label: '预算', icon: '预' },
  [MODULES.PROJECT]: { label: '项目', icon: '项' },
  [MODULES.FINANCE]: { label: '理财', icon: '理' },
  [MODULES.INSURANCE]: { label: '保单', icon: '保' },
  [MODULES.FINANCE_CATEGORY]: { label: '类别', icon: '类' },
  [MODULES.RECEIPT]: { label: '票据', icon: '票' }
}

const moduleMeta = (m: string) => MODULE_META[m] || { label: '其他', icon: '它' }

/** 演示回收项：云未连接时展示，金额/摘要均为字符串，不写库 */
function buildDemoItems(): RecycleItem[] {
  const now = Date.now()
  const DAY = 86400000
  const seed = [
    { module: MODULES.BILL, summary: '午餐 · 餐饮 · 微信零钱', days: 28, impact: undefined },
    { module: MODULES.ACCOUNT, summary: '交通卡', days: 21, impact: undefined },
    { module: MODULES.CATEGORY, summary: '旧分类 · 连带 2 个子分类', days: 14, impact: '连带 2 个子分类' },
    { module: MODULES.PROJECT, summary: '元旦旅行', days: 6, impact: undefined }
  ]
  return seed.map((s, i) => ({
    _id: `demo_rc_${i}`,
    userId: 'demo',
    createdAt: now - i * DAY,
    updatedAt: now - i * DAY,
    deleted: true,
    module: s.module,
    originalId: `demo_orig_${i}`,
    snapshot: '{}',
    summary: s.summary,
    deletedAt: now - i * DAY,
    expiresAt: now + s.days * DAY,
    deleteSource: 'manual',
    relatedImpact: s.impact,
    restoreState: 'pending'
  }))
}

/** 剩余天数文案 */
function remainingText(days: number): string {
  if (days <= 0) return '已过期'
  if (days === 1) return '剩 1 天'
  return `剩 ${days} 天`
}

/** 回收站 · P1 上线门槛：一切软删除的落脚点，30 天内可还原 / 彻底删除 / 清空 */
export default function Recycle() {
  const [items, setItems] = useState<RecycleItem[]>([])
  const [demo, setDemo] = useState(false)
  const [filter, setFilter] = useState<FilterKey>('all')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const res = await getModules().recycle.list()
      setDemo(false)
      setItems(res || [])
    } catch (e) {
      console.warn('[回收站] 云服务不可用，使用演示数据', e)
      setDemo(true)
      setItems(buildDemoItems())
    } finally {
      setLoading(false)
    }
  }

  useDidShow(() => {
    load()
  })

  /** 出现过的模块分段（全部 + 实际有回收项的模块） */
  const segments = useMemo(() => {
    const used = Array.from(new Set(items.map((i) => i.module)))
    return [{ key: 'all', label: '全部' }].concat(
      used.map((m) => ({ key: m, label: moduleMeta(m).label }))
    )
  }, [items])

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((i) => i.module === filter)),
    [items, filter]
  )

  /** 恢复天数按本地实时计算（云返回时也带，但本地算更准） */
  const withDays = useMemo(() => {
    const now = Date.now()
    return filtered.map((i) => ({
      item: i,
      days: Math.max(0, Math.floor(((i.expiresAt || now) - now) / 86400000))
    }))
  }, [filtered])

  const onRestore = async (item: RecycleItem) => {
    if (demo) {
      showToast({ title: '演示模式不可还原', icon: 'none' })
      return
    }
    const doRestore = async (strategy?: 'overwrite' | 'rename' | 'cancel') => {
      try {
        await getModules().recycle.restore(item._id, strategy)
        showToast({ title: '已还原', icon: 'success' })
        load()
      } catch (e: any) {
        const msg = e && e.message ? e.message : '还原失败'
        if (e && e.code === 409) {
          const r = await showModal({
            title: '还原冲突',
            content: `${msg}。可「改名还原」保留两份，或「覆盖还原」替换现有记录。`,
            confirmText: '改名还原',
            cancelText: '覆盖还原'
          })
          await doRestore(r.confirm ? 'rename' : 'overwrite')
          return
        }
        showToast({ title: msg, icon: 'none' })
      }
    }
    await doRestore()
  }

  const onPurge = async (item: RecycleItem) => {
    if (demo) {
      showToast({ title: '演示模式不可删除', icon: 'none' })
      return
    }
    const r = await showModal({
      title: '彻底删除',
      content: `「${item.summary}」将被永久删除，无法恢复。确认继续？`,
      confirmText: '彻底删除',
      confirmColor: '#e5352b'
    })
    if (!r.confirm) return
    try {
      await getModules().recycle.purge(item._id)
      showToast({ title: '已彻底删除', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '删除失败', icon: 'none' })
    }
  }

  const onEmpty = async () => {
    if (!items.length) return
    if (demo) {
      showToast({ title: '演示模式不可清空', icon: 'none' })
      return
    }
    const r = await showModal({
      title: '清空回收站',
      content: `将永久删除回收站内全部 ${items.length} 项，无法恢复。确认继续？`,
      confirmText: '全部清空',
      confirmColor: '#e5352b'
    })
    if (!r.confirm) return
    try {
      await getModules().recycle.empty()
      showToast({ title: '已清空', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '清空失败', icon: 'none' })
    }
  }

  return (
    <View className='rc-page'>
      <View className='rc-topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='rc-topbar-inner'>
          <Text className='rc-back' onClick={() => navigateBack()}>‹</Text>
          <Text className='rc-title'>回收站</Text>
          <Text className={`rc-empty-op ${items.length ? '' : 'off'}`} onClick={onEmpty}>清空</Text>
        </View>
      </View>

      <View className='rc-body'>
        {/* 说明卡 */}
        <View className='rc-notice'>
          <View className='rc-notice-ic'><Text>回</Text></View>
          <View className='rc-notice-tx'>
            <Text className='rc-notice-t'>删除的记录暂存 30 天</Text>
            <Text className='rc-notice-s'>期间可还原到原位置，过期后自动清理，无法恢复</Text>
          </View>
        </View>

        {/* 悬浮胶囊模块筛选 */}
        <View className='rc-seg'>
          {segments.map((s) => (
            <View
              key={s.key}
              className={`rc-seg-i ${filter === s.key ? 'on' : ''}`}
              onClick={() => setFilter(s.key)}
            >
              <Text>{s.label}</Text>
            </View>
          ))}
        </View>

        {!loading && withDays.length === 0 ? (
          <View className='rc-empty'>
            <View className='rc-empty-ic'><Text>✓</Text></View>
            <Text className='rc-empty-t'>回收站是空的</Text>
            <Text className='rc-empty-s'>删除的记录会出现在这里，30 天内可还原</Text>
          </View>
        ) : (
          <View className='rc-list'>
            {withDays.map(({ item, days }) => {
              const meta = moduleMeta(item.module)
              return (
                <View className='rc-card' key={item._id}>
                  <View className='rc-row'>
                    <View className='rc-ic'><Text>{meta.icon}</Text></View>
                    <View className='rc-info'>
                      <View className='rc-line1'>
                        <Text className='rc-tag'>{meta.label}</Text>
                        <Text className='rc-summary'>{item.summary}</Text>
                      </View>
                      <Text className='rc-meta'>
                        {item.relatedImpact ? `${item.relatedImpact} · ` : ''}{remainingText(days)}
                      </Text>
                    </View>
                  </View>
                  <View className='rc-acts'>
                    <View
                      className={`rc-btn ghost ${days <= 0 ? 'disabled' : ''}`}
                      onClick={() => days > 0 && onRestore(item)}
                    >
                      <Text>还原</Text>
                    </View>
                    <View className='rc-btn text-danger' onClick={() => onPurge(item)}>
                      <Text>彻底删除</Text>
                    </View>
                  </View>
                </View>
              )
            })}
          </View>
        )}

        {demo ? (
          <View className='rc-demo-tip'>当前为演示数据 · 部署回收站云函数后可还原</View>
        ) : null}
      </View>
    </View>
  )
}
