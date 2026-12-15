import { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text, Button } from '@tarojs/components'
import {
  getPorts,
  DEFAULT_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  format
} from '@youzhang/core'
import './index.scss'

export default function Index() {
  const [ready, setReady] = useState(false)
  const [info, setInfo] = useState('')

  useDidShow(() => {
    setReady(true)
    setInfo(
      `内核已加载 · 分类 ${DEFAULT_CATEGORIES.length} 项 ` +
      `(支出一级 ${DEFAULT_EXPENSE_CATEGORIES.filter(c => !c.parentId).length} / ` +
      `收入一级 ${DEFAULT_INCOME_CATEGORIES.filter(c => !c.parentId).length})`
    )
  })

  const handlePing = async () => {
    try {
      const ports = getPorts()
      const cred = await ports.auth.getLoginCredential()
      ports.toast?.show(`登录凭据已获取: ${cred.provider}`)
    } catch (e) {
      portsToast(e)
    }
  }

  return (
    <View className='page'>
      <View className='hero'>
        <Text className='title'>YOU账</Text>
        <Text className='subtitle'>记账 · 让每一笔都有迹可循</Text>
      </View>
      <View className='card'>
        <Text className='status'>{ready ? '● 内核就绪' : '○ 初始化中'}</Text>
        <Text className='detail'>{info}</Text>
        <Text className='detail'>金额格式化示例: {format('12345.6')}</Text>
      </View>
      <Button className='btn' onClick={handlePing}>
        测试平台能力注入
      </Button>
      <Text className='foot'>P0 空壳 · Taro 4 + React + CloudBase</Text>
    </View>
  )
}

function portsToast(e: unknown) {
  console.error('[YOU账] ping failed', e)
}
