import { useLoad, showToast, navigateBack } from '@tarojs/taro'
import { useState } from 'react'
import { View, Text, Input, Button, Picker } from '@tarojs/components'
import {
  getModules,
  isValidAmount,
  type Account,
  type AccountType
} from '@youzhang/core'
import './index.scss'

const TYPES: { value: AccountType; label: string }[] = [
  { value: 'cash', label: '现金' },
  { value: 'debit', label: '储蓄卡' },
  { value: 'credit', label: '信用卡' },
  { value: 'investment', label: '投资' },
  { value: 'other', label: '其他' }
]

export default function AccountForm() {
  const [id, setId] = useState<string>('')
  const [name, setName] = useState('')
  const [typeIndex, setTypeIndex] = useState(1)
  const [balance, setBalance] = useState('0')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useLoad((options) => {
    setId(options?.id || '')
  })

  const isValid = (v: string) => isValidAmount(v.replace(/^-/, ''))

  const submit = async () => {
    if (!name.trim()) {
      showToast({ title: '请输入账户名称', icon: 'none' })
      return
    }
    if (!isValid(balance)) {
      showToast({ title: '余额格式不正确', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      if (id) {
        await getModules().account.update(id, {
          name: name.trim(),
          type: TYPES[typeIndex].value
        })
        showToast({ title: '已保存', icon: 'success' })
      } else {
        await getModules().account.create({
          name: name.trim(),
          type: TYPES[typeIndex].value,
          balance,
          note: note.trim()
        } as Partial<Account>)
        showToast({ title: '已创建', icon: 'success' })
      }
      setTimeout(() => navigateBack(), 600)
    } catch (e) {
      showToast({ title: '云环境未连接，无法保存', icon: 'none' })
      console.error('[账户表单] 保存失败', e)
    } finally {
      setSaving(false)
    }
  }

  return (
    <View className='page'>
      <View className='field'>
        <Text className='label'>账户名称</Text>
        <Input
          className='input'
          value={name}
          placeholder='如：招商银行'
          onInput={(e) => setName(e.detail.value)}
        />
      </View>

      <Picker
        mode='selector'
        range={TYPES.map((t) => t.label)}
        value={typeIndex}
        onChange={(e) => setTypeIndex(Number(e.detail.value))}
      >
        <View className='field'>
          <Text className='label'>账户类型</Text>
          <View className='picker-value'>
            <Text>{TYPES[typeIndex].label}</Text>
            <Text className='arrow'>›</Text>
          </View>
        </View>
      </Picker>

      {!id && (
        <View className='field'>
          <Text className='label'>初始余额</Text>
          <Input
            className='input'
            value={balance}
            type='digit'
            placeholder='0.00'
            onInput={(e) => setBalance(e.detail.value)}
          />
        </View>
      )}

      <View className='field'>
        <Text className='label'>备注（可选）</Text>
        <Input
          className='input'
          value={note}
          placeholder='补充说明'
          onInput={(e) => setNote(e.detail.value)}
        />
      </View>

      <Button className='submit' loading={saving} onClick={submit}>
        {id ? '保存修改' : '创建账户'}
      </Button>
      <Text className='hint'>数据保存在云端，删除后可在回收站还原</Text>
    </View>
  )
}
