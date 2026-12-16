import { useDidShow, showToast, showModal, showActionSheet, navigateBack } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  DEFAULT_CATEGORIES,
  ApiError,
  type Category
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

type SegKey = 'expense' | 'income'

/** 云未连接时演示数据：直接用内核默认分类表（结构一致，含父子） */
function demoCategories(type: SegKey): Category[] {
  return DEFAULT_CATEGORIES.filter((c) => c.type === type).map((c) => ({ ...c }))
}

/** 一级分类（带派生二级列表） */
type Parent = Category & { children: Category[]; childCount: number }

export default function Categories() {
  const [seg, setSeg] = useState<SegKey>('expense')
  const [cats, setCats] = useState<Category[]>([])
  const [demo, setDemo] = useState(false)
  const [openIds, setOpenIds] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(false)

  const parents = useMemo<Parent[]>(() => {
    const roots = cats
      .filter((c) => c.parentId === null)
      .sort((a, b) => a.order - b.order)
    return roots.map((p) => {
      const children = cats
        .filter((c) => c.parentId === p._id)
        .sort((a, b) => a.order - b.order)
      return { ...p, children, childCount: children.length }
    })
  }, [cats])

  const typeCount = parents.length

  const load = async () => {
    setLoading(true)
    try {
      const list = await getModules().category.list({ type: seg })
      setDemo(false)
      setCats(Array.isArray(list) ? list : [])
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e)
      console.warn('[分类] 云服务不可用，使用演示数据', detail)
      setDemo(true)
      setCats(demoCategories(seg))
    } finally {
      setLoading(false)
    }
  }

  useDidShow(() => {
    load()
  })

  const switchSeg = (next: SegKey) => {
    if (next === seg) return
    setSeg(next)
    setOpenIds([])
    setEditing(false)
  }

  const toggleOpen = (id: string) => {
    setOpenIds((prev) =>
      prev.indexOf(id) >= 0 ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const toggleEnabled = async (cat: Category) => {
    const enabled = !cat.enabled
    if (demo) {
      setCats((prev) => prev.map((c) => (c._id === cat._id ? { ...c, enabled } : c)))
      showToast({ title: enabled ? '已启用' : '已停用', icon: 'success' })
      return
    }
    try {
      await getModules().category.update(cat._id, { enabled })
      showToast({ title: enabled ? '已启用' : '已停用', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '操作失败', icon: 'none' })
      console.error('[分类] 启停失败', e)
    }
  }

  const promptName = async (title: string, value: string): Promise<string | null> => {
    const res = await showModal({
      title,
      content: value,
      editable: true,
      placeholderText: '请输入分类名称',
      confirmText: '确定',
      cancelText: '取消'
    } as Parameters<typeof showModal>[0] & { editable: boolean })
    if (!res.confirm) return null
    const name = String((res as typeof res & { content?: string }).content || '').trim()
    return name || null
  }

  const addCategory = async (parentId: string | null = null) => {
    const name = await promptName(parentId ? '新增二级分类' : '新增一级分类', '')
    if (!name) return
    if (demo) {
      const fake: Category = {
        _id: `demo_${Date.now()}`,
        userId: 'demo',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        deleted: false,
        name,
        type: seg,
        parentId,
        order: cats.filter((c) => c.parentId === parentId).length,
        enabled: true,
        system: false
      }
      setCats((prev) => [...prev, fake])
      if (parentId) setOpenIds((prev) => (prev.indexOf(parentId) >= 0 ? prev : [...prev, parentId]))
      showToast({ title: '已新增（演示）', icon: 'success' })
      return
    }
    try {
      await getModules().category.create({ name, type: seg, parentId })
      showToast({ title: '已新增', icon: 'success' })
      if (parentId) setOpenIds((prev) => (prev.indexOf(parentId) >= 0 ? prev : [...prev, parentId]))
      load()
    } catch (e) {
      showToast({ title: '新增失败', icon: 'none' })
      console.error('[分类] 新增失败', e)
    }
  }

  const renameCategory = async (cat: Category) => {
    const name = await promptName('编辑分类名称', cat.name)
    if (!name || name === cat.name) return
    if (demo) {
      setCats((prev) => prev.map((c) => (c._id === cat._id ? { ...c, name } : c)))
      showToast({ title: '已保存（演示）', icon: 'success' })
      return
    }
    try {
      await getModules().category.update(cat._id, { name })
      showToast({ title: '已保存', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '保存失败', icon: 'none' })
      console.error('[分类] 改名失败', e)
    }
  }

  const removeCategory = async (cat: Category) => {
    const childCount = (cat as Parent).childCount || 0
    const confirm = await showModal({
      title: '删除分类',
      content: `确定删除「${cat.name}」？${childCount ? `其下 ${childCount} 个二级分类将一并移入回收站。` : '删除后可在回收站还原。'}`
    })
    if (!confirm.confirm) return
    if (demo) {
      setCats((prev) => prev.filter((c) => c._id !== cat._id && c.parentId !== cat._id))
      showToast({ title: '已移入回收站（演示）', icon: 'success' })
      return
    }
    try {
      await getModules().category.remove(cat._id)
      showToast({ title: '已移入回收站', icon: 'success' })
      load()
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : '删除失败'
      showModal({ title: '无法删除', content: msg, showCancel: false, confirmText: '知道了' })
      console.error('[分类] 删除失败', e)
    }
  }

  const onRemoveWithOption = async (cat: Parent) => {
    if (demo || cat.childCount === 0) {
      await removeCategory(cat)
      return
    }
    const res = await showModal({
      title: '删除分类',
      content: `「${cat.name}」下还有 ${cat.childCount} 个二级分类（当前无关联流水），是否一并移入回收站？`,
      confirmText: '一并删除',
      cancelText: '取消'
    })
    if (res.confirm) await removeCategory(cat)
  }

  const reorderCategory = async (parent: Parent, index: number) => {
    const res = await showActionSheet({
      itemList: ['上移一位', '下移一位', '重命名', '删除分类']
    })
    const tap = res.tapIndex
    if (tap === undefined) return
    if (tap === 2) return renameCategory(parent)
    if (tap === 3) return onRemoveWithOption(parent)
    if (tap === 0 && index > 0) {
      await applySwap(parent, parents[index - 1])
    } else if (tap === 1 && index < parents.length - 1) {
      await applySwap(parent, parents[index + 1])
    }
  }

  const applySwap = async (a: Parent, b: Parent) => {
    const oa = a.order
    const ob = b.order
    if (demo) {
      setCats((prev) =>
        prev.map((c) =>
          c._id === a._id ? { ...c, order: ob } : c._id === b._id ? { ...c, order: oa } : c
        )
      )
      return
    }
    try {
      await getModules().category.reorder([
        { id: a._id, order: ob },
        { id: b._id, order: oa }
      ])
      showToast({ title: '顺序已更新', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '排序失败', icon: 'none' })
      console.error('[分类] 排序失败', e)
    }
  }

  const childOps = async (child: Category) => {
    const res = await showActionSheet({ itemList: ['重命名', '删除'] })
    if (res.tapIndex === 0) return renameCategory(child)
    if (res.tapIndex === 1) {
      const confirm = await showModal({
        title: '删除二级分类',
        content: `确定删除「${child.name}」？删除后可在回收站还原。`
      })
      if (!confirm.confirm) return
      if (demo) {
        setCats((prev) => prev.filter((c) => c._id !== child._id))
        showToast({ title: '已移入回收站（演示）', icon: 'success' })
        return
      }
      try {
        await getModules().category.remove(child._id)
        showToast({ title: '已移入回收站', icon: 'success' })
        load()
      } catch (e) {
        const msg = e instanceof ApiError ? e.message : '删除失败'
        showModal({ title: '无法删除', content: msg, showCancel: false, confirmText: '知道了' })
      }
    }
  }

  return (
    <View className='cat-page'>
      <View className='cat-topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <Text className='cat-back' onClick={() => navigateBack()}>‹</Text>
        <Text className='cat-topbar-title'>分类管理</Text>
        <Text
          className='cat-topbar-edit'
          onClick={() => setEditing((v) => !v)}
        >
          {editing ? '完成' : '编辑'}
        </Text>
      </View>

      <View className='cat-body'>
        {demo && (
          <View className='cat-demo-tip'>云环境未连接 · 当前为演示数据</View>
        )}

        <View className='cat-seg'>
          <Text
            className={`cat-seg-item ${seg === 'expense' ? 'on' : ''}`}
            onClick={() => switchSeg('expense')}
          >
            支出
          </Text>
          <Text
            className={`cat-seg-item ${seg === 'income' ? 'on' : ''}`}
            onClick={() => switchSeg('income')}
          >
            收入
          </Text>
        </View>

        <View className='cat-tip'>
          拖动 <Text className='cat-tip-b'>⠿</Text> 调整排序 · 点分类展开管理二级 · 删除无关联流水的分类可进回收站
        </View>

        {parents.map((p, idx) => {
          const open = openIds.indexOf(p._id) >= 0
          return (
            <View className={`cat-card ${open ? 'open' : ''}`} key={p._id}>
              <View className='cat-head' onClick={() => toggleOpen(p._id)}>
                {editing ? (
                  <Text
                    className='cat-drag'
                    onClick={(e) => {
                      e.stopPropagation()
                      reorderCategory(p, idx)
                    }}
                  >
                    ⠿
                  </Text>
                ) : (
                  <Text className='cat-drag'>⠿</Text>
                )}
                <View className={`cat-ic ${seg === 'income' ? 'inc' : ''}`}>
                  <Text>{p.name.slice(0, 1)}</Text>
                </View>
                <View className='cat-meta'>
                  <View className='cat-name'>
                    <Text>{p.name}</Text>
                    {p.system ? null : <Text className='cat-badge'>自定义</Text>}
                  </View>
                  <Text className={`cat-sub ${p.enabled ? '' : 'muted'}`}>
                    {p.enabled ? `${p.childCount} 个二级分类` : `已停用 · ${p.childCount} 个二级`}
                  </Text>
                </View>
                <View
                  className={`cat-switch ${p.enabled ? 'on' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleEnabled(p)
                  }}
                />
                <Text className='cat-fold'>{open ? '⌃' : '⌄'}</Text>
              </View>

              {open && (
                <View className='cat-expanded'>
                  <View className='cat-body-inner'>
                    <View className='chip-wrap'>
                      {p.children.map((child) => (
                        <View className={`chip ${seg === 'income' ? 'inc' : ''}`} key={child._id}>
                          <Text
                            className='chip-label'
                            onClick={() => childOps(child)}
                          >
                            {child.name}
                          </Text>
                          {editing && (
                            <Text className='chip-x' onClick={() => childOps(child)}>×</Text>
                          )}
                        </View>
                      ))}
                      <View className='chip chip-add' onClick={() => addCategory(p._id)}>
                        <Text>＋ 二级</Text>
                      </View>
                    </View>
                    {editing && (
                      <View className='cat-ops'>
                        <Text onClick={() => renameCategory(p)}>编辑分类</Text>
                        <Text onClick={() => toggleEnabled(p)}>{p.enabled ? '停用' : '启用'}</Text>
                        <Text className='del' onClick={() => onRemoveWithOption(p)}>删除分类</Text>
                      </View>
                    )}
                  </View>
                </View>
              )}
            </View>
          )
        })}

        <View className='cat-more'>— 共 {typeCount} 个{seg === 'income' ? '收入' : '支出'}一级分类 —</View>
      </View>

      <View className='cat-fab' onClick={() => addCategory(null)}>
        <Text className='cat-fab-text'>＋ 新增分类</Text>
      </View>
    </View>
  )
}
