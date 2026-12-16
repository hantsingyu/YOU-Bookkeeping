import { View, Text } from '@tarojs/components'
import { format } from '@youzhang/core'
import TabBar from '../../components/tab-bar'
import { uiIcon } from '../../utils/icons'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

/** 首页 F4 定稿稿：资产蓝卡（大数字→收支结余三栏→两个中心沉底）、倒数日、消息、信用、分析、今日流水 */
export default function Index() {
  return (
    <View className='home-page'>
      {/* 自定义顶部栏 */}
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <Text className='topbar-title'>YOU账</Text>
        <View className='topbar-acts'>
          <View className='topbar-ico' style={{ backgroundImage: uiIcon('bell', '#1a2233') }} />
          <View className='topbar-ico' style={{ backgroundImage: uiIcon('setting', '#1a2233') }} />
        </View>
      </View>

      <View className='home-body'>
        {/* 资产总览：一体化全蓝单卡 */}
        <View className='h-hero'>
          <View className='h-hero-top'>
            <Text className='h-hero-h'>资产总览</Text>
            <Text className='h-hero-delta'>较上月 -12%</Text>
          </View>
          <Text className='h-hero-big'>¥{format('8642.50')}</Text>

          {/* 收支结余三栏（分隔线在顶部） */}
          <View className='h-hero-stats'>
            <View className='h-hero-stat'>
              <Text className='h-hero-stat-k'>今日支出</Text>
              <Text className='h-hero-stat-v'>¥{format('286', 0)}</Text>
            </View>
            <View className='h-hero-stat mid'>
              <Text className='h-hero-stat-k'>本月收入</Text>
              <Text className='h-hero-stat-v income-on-brand'>¥{format('23000', 0)}</Text>
            </View>
            <View className='h-hero-stat'>
              <Text className='h-hero-stat-k'>结余</Text>
              <Text className='h-hero-stat-v'>¥{format('14357', 0)}</Text>
            </View>
          </View>

          {/* 两个中心入口沉底（半透明白胶囊） */}
          <View className='h-hero-centers'>
            <View className='h-center'>
              <View className='h-center-ico' style={{ backgroundImage: uiIcon('home', '#ffffff') }} />
              <Text className='h-center-txt'>社保中心</Text>
            </View>
            <View className='h-center'>
              <View className='h-center-ico' style={{ backgroundImage: uiIcon('star', '#ffffff') }} />
              <Text className='h-center-txt'>会员中心</Text>
            </View>
          </View>
        </View>

        {/* 倒数日 */}
        <View className='card'>
          <View className='card-t'>
            <Text>倒数日</Text>
            <Text className='more'>查看全部 ›</Text>
          </View>
          <View className='h-day-row'>
            <View className='h-day'>
              <Text>距宝宝周岁还有</Text>
              <Text className='h-day-num'>28 天</Text>
            </View>
            <View className='h-day'>
              <Text>距结婚纪念日还有</Text>
              <Text className='h-day-num'>96 天</Text>
            </View>
          </View>
        </View>

        {/* 消息提醒 */}
        <View className='card'>
          <View className='card-t'>
            <Text>消息提醒</Text>
            <Text className='more'>2 条未读</Text>
          </View>
          <View className='h-msg'>
            <View className='h-msg-ico' style={{ backgroundImage: uiIcon('card', '#1e6fff') }} />
            <View className='h-msg-main'>
              <Text className='h-msg-title'>信用卡账单将于12月20日出账</Text>
              <Text className='h-msg-meta'>今天 09:30</Text>
            </View>
            <View className='h-msg-dot' />
          </View>
          <View className='h-msg'>
            <View className='h-msg-ico' style={{ backgroundImage: uiIcon('flash', '#1e6fff') }} />
            <View className='h-msg-main'>
              <Text className='h-msg-title'>餐饮预算已使用 71%</Text>
              <Text className='h-msg-meta'>昨天 20:10</Text>
            </View>
          </View>
        </View>

        {/* 信用管理 */}
        <View className='card'>
          <View className='card-t'><Text>信用管理</Text></View>
          <View className='h-credit-row'>
            <View className='h-credit-ico' style={{ backgroundImage: uiIcon('credit', '#1e6fff') }} />
            <View className='h-credit-main'>
              <Text className='h-credit-title'>本期应还 ¥{format('2360.00')}</Text>
              <Text className='h-credit-meta'>账单日 12月20日 · 还款日 01月08日</Text>
              <View className='h-bar'><View className='h-bar-fill' style={{ width: '62%' }} /></View>
            </View>
            <View className='h-pill'><Text>去还款</Text></View>
          </View>
        </View>

        {/* 收支分析 */}
        <View className='card'>
          <View className='card-t'>
            <Text>收支分析</Text>
            <Text className='more'>2026年12月</Text>
          </View>
          <View className='h-analysis-row'>
            <View className='h-analysis-bars'>
              <CategoryBar label='餐饮' value='2860' pct={33} />
              <CategoryBar label='居住' value='2400' pct={28} />
              <CategoryBar label='交通' value='980' pct={11} />
            </View>
            <View className='h-mini-chart'>
              <View className='h-mini-bar soft' style={{ height: '40%' }} />
              <View className='h-mini-bar soft' style={{ height: '65%' }} />
              <View className='h-mini-bar soft' style={{ height: '50%' }} />
              <View className='h-mini-bar brand' style={{ height: '90%' }} />
            </View>
          </View>
        </View>

        {/* 今日流水 */}
        <View className='card h-flow-card'>
          <View className='card-t'>
            <Text>今日流水</Text>
            <Text className='more'>更多 ›</Text>
          </View>
          <FlowRow icon='plus' title='午餐' meta='餐饮 · 招商银行' amount='-38.00' income={false} />
          <FlowRow icon='wallet' title='工资' meta='收入 · 工资卡' amount='+23,000.00' income />
          <FlowRow icon='train' title='地铁' meta='交通 · 微信' amount='-6.00' income={false} />
        </View>
      </View>

      <TabBar active='home' />
    </View>
  )
}

function CategoryBar({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <View className='h-cat'>
      <View className='h-cat-top'>
        <Text className='h-cat-label'>{label} ¥{format(value, 0)}</Text>
        <Text className='h-cat-pct'>{pct}%</Text>
      </View>
      <View className='h-bar'><View className='h-bar-fill' style={{ width: `${pct}%` }} /></View>
    </View>
  )
}

function FlowRow({
  icon,
  title,
  meta,
  amount,
  income
}: {
  icon: 'plus' | 'wallet' | 'train'
  title: string
  meta: string
  amount: string
  income: boolean
}) {
  return (
    <View className='h-flow'>
      <View className='h-flow-av' style={{ backgroundImage: uiIcon(icon, '#1e6fff') }} />
      <View className='h-flow-main'>
        <Text className='h-flow-title'>{title}</Text>
        <Text className='h-flow-meta'>{meta}</Text>
      </View>
      <Text className={`h-flow-amt ${income ? 'income' : 'expense'}`}>{amount}</Text>
    </View>
  )
}
