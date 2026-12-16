import { View, Text } from '@tarojs/components'
import { reLaunch, navigateTo, showToast } from '@tarojs/taro'
import { tabIcon } from '../../utils/icons'
import './index.scss'

type TabKey = 'home' | 'calendar' | 'report' | 'mine'
/** 'none' 表示无选中项（记一笔等动作页） */
type ActiveKey = TabKey | 'none'

const BRAND = '#1e6fff'
const MUTE = '#9aa4b2'

const ITEMS: Array<{ key: TabKey | 'add'; label: string; url?: string }> = [
  { key: 'home', label: '首页', url: '/pages/index/index' },
  { key: 'calendar', label: '日历', url: '/pages/calendar/index' },
  { key: 'add', label: '' },
  { key: 'report', label: '报表', url: '/pages/report/index' },
  { key: 'mine', label: '我的', url: '/pages/mine/index' }
]

/** 自定义底部导航：白底悬浮胶囊条 + 极简线性图标 + 选中蓝下划线 + 中间纯 + */
export default function TabBar({ active }: { active: ActiveKey }) {
  const go = (item: { key: TabKey | 'add'; label: string; url?: string }) => {
    if (item.key === active) return
    if (item.key === 'add') {
      navigateTo({ url: '/pages/add-bill/index' })
      return
    }
    if (item.url) {
      reLaunch({ url: item.url })
    } else {
      showToast({ title: `${item.label} · 页面开发中`, icon: 'none' })
    }
  }

  return (
    <View className='tabbar'>
      {ITEMS.map((item) =>
        item.key === 'add' ? (
          <View className='tb-slot' key='add' onClick={() => go(item)}>
            <View className='tb-add'>
              <Text className='tb-add-plus'>+</Text>
            </View>
          </View>
        ) : (
          <View className='tb-slot' key={item.key} onClick={() => go(item)}>
            <TabItem item={item as { key: TabKey; label: string }} active={active} />
          </View>
        )
      )}
    </View>
  )
}

function TabItem({
  item,
  active
}: {
  item: { key: TabKey; label: string }
  active: ActiveKey
}) {
  const on = item.key === active
  const color = on ? BRAND : MUTE
  return (
    <View className={`tb${on ? ' on' : ''}`}>
      <View className='tb-ico' style={{ backgroundImage: tabIcon(item.key, color) }} />
      <Text className='tb-txt'>{item.label}</Text>
      {on ? <View className='tb-underline' /> : null}
    </View>
  )
}
