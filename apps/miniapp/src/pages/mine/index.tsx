import { View, Text } from '@tarojs/components'
import { navigateTo, showToast, showModal } from '@tarojs/taro'
import TabBar from '../../components/tab-bar'
import { tabIcon } from '../../utils/icons'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

type MenuItem = {
  icon: string
  title: string
  sub?: string
  url?: string
}

/** 三个并排管理盒 */
const QUICK_BOXES: MenuItem[] = [
  { icon: '账', title: '账户管理', url: '/pages/accounts/index' },
  { icon: '分', title: '分类管理', url: '/pages/categories/index' },
  { icon: '流', title: '流水管理', url: '/pages/bills/index' }
]

/** 记账工具（无栏名，并入首屏清单） */
const TOOL_ITEMS: MenuItem[] = [
  { icon: '理', title: '理财保险', sub: '理财产品 · 保单', url: '/pages/finance/index' },
  { icon: '预', title: '预算管理', sub: '预算续期 · 执行提醒', url: '/pages/budget/index' },
  { icon: '项', title: '项目管理', sub: '项目收支独立核算', url: '/pages/project/index' },
  { icon: '票', title: '票夹管理', sub: 'OCR识别 · 票据归档' },
  { icon: '倒', title: '倒数日', sub: '农历 · 多级提醒 · 心意筹备' }
]

/** 数据安全 */
const DATA_ITEMS: MenuItem[] = [
  { icon: '数', title: '数据管理', sub: '备份 · 恢复 · 导入 · 导出 · 体检' },
  { icon: '回', title: '回收站', sub: '30 天内软删除恢复', url: '/pages/recycle/index' }
]

/** 系统 */
const SYSTEM_ITEMS: MenuItem[] = [
  { icon: '设', title: '设置', sub: '通知 · 隐私 · 账号' },
  { icon: '帮', title: '帮助与反馈', sub: '使用指引 · 问题反馈' },
  { icon: '关', title: '关于 YOU账', sub: '版本 · 开源声明' }
]

/** 我的页定稿：账户卡 + 三管理盒 + 工具/数据安全/系统清单 + 底部导航 */
export default function Mine() {
  const onTap = (item: MenuItem) => {
    if (item.title === '关于 YOU账') {
      showModal({
        title: '关于 YOU账',
        content: 'YOU账 v0.1.0\n记账 · 预算 · 报表\n内核开源，数据local-first。',
        showCancel: false,
        confirmText: '知道了'
      })
      return
    }
    if (item.url) {
      navigateTo({ url: item.url })
      return
    }
    showToast({ title: `${item.title} · 页面开发中`, icon: 'none' })
  }

  return (
    <View className='mine-page'>
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <Text className='topbar-title'>我的</Text>
        <View className='topbar-acts' />
      </View>

      <View className='mine-body'>
        {/* 账户卡：浅蓝底 + 白圆头像 */}
        <View className='m-profile' onClick={() => onTap({ icon: '账', title: '我的账户', url: '/pages/accounts/index' })}>
          <View className='m-avatar' style={{ backgroundImage: tabIcon('mine', '#1e6fff') }} />
          <View className='m-profile-main'>
            <Text className='m-profile-name'>我的账户</Text>
            <Text className='m-profile-sub'>点击登录 / 设置</Text>
          </View>
          <Text className='m-profile-arrow'>›</Text>
        </View>

        {/* 三个并排管理盒 */}
        <View className='m-boxes'>
          {QUICK_BOXES.map((item) => (
            <View className='m-box' key={item.title} onClick={() => onTap(item)}>
              <View className='m-box-ic'><Text>{item.icon}</Text></View>
              <Text className='m-box-label'>{item.title}</Text>
            </View>
          ))}
        </View>

        {/* 工具清单（无栏名） */}
        <View className='m-list m-tools'>
          {TOOL_ITEMS.map((item) => (
            <MenuRow key={item.title} item={item} onTap={onTap} />
          ))}
        </View>

        {/* 数据安全 */}
        <View className='m-sec'>数据安全</View>
        <View className='m-list'>
          {DATA_ITEMS.map((item) => (
            <MenuRow key={item.title} item={item} onTap={onTap} />
          ))}
        </View>

        {/* 系统 */}
        <View className='m-sec'>系统</View>
        <View className='m-list'>
          {SYSTEM_ITEMS.map((item) => (
            <MenuRow key={item.title} item={item} onTap={onTap} />
          ))}
        </View>
      </View>

      <TabBar active='mine' />
    </View>
  )
}

function MenuRow({ item, onTap }: { item: MenuItem; onTap: (item: MenuItem) => void }) {
  return (
    <View className='m-row' onClick={() => onTap(item)}>
      <View className='m-row-ic'><Text>{item.icon}</Text></View>
      <View className='m-row-tx'>
        <Text className='m-row-title'>{item.title}</Text>
        {item.sub ? <Text className='m-row-sub'>{item.sub}</Text> : null}
      </View>
      <Text className='m-row-arrow'>›</Text>
    </View>
  )
}
