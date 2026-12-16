import { useDidShow, showToast, showModal } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import {
  getModules,
  format,
  add,
  subtract,
  type Project,
  type ProjectStatus
} from '@youzhang/core'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import { uiIcon } from '../../utils/icons'
import './index.scss'

type StatusKey = 'active' | 'archived' | 'all'

/** 演示项目：金额字符串，紧贴定稿稿（新房装修/元旦旅行/考驾照） */
type DemoProject = {
  name: string; icon: string; budget: string; spent: string
  start: string; end: string; accounts: string[]; status: ProjectStatus; billCount: number
}
const DEMO: DemoProject[] = [
  { name: '新房装修', icon: '装', budget: '20000', spent: '14600', start: '2026-10-01', end: '2026-12-31', accounts: ['招', '微', '信'], status: 'active', billCount: 28 },
  { name: '元旦旅行', icon: '旅', budget: '3000', spent: '720', start: '2026-12-20', end: '2027-01-03', accounts: ['微', '招'], status: 'upcoming', billCount: 6 },
  { name: '考驾照', icon: '驾', budget: '1500', spent: '1560', start: '2026-09-01', end: '2026-12-20', accounts: ['支'], status: 'overdue', billCount: 9 }
]

function buildDemoProjects(): Project[] {
  const now = Date.now()
  return DEMO.map((d, i) => ({
    _id: `demo_project_${i}`,
    userId: 'demo',
    createdAt: now,
    updatedAt: now,
    deleted: false,
    name: d.name,
    startDate: new Date(d.start).getTime(),
    endDate: new Date(d.end).getTime(),
    budget: d.budget,
    spent: d.spent,
    remaining: subtract(d.budget, d.spent),
    billCount: d.billCount,
    status: d.status,
    accountIds: d.accounts,
    archived: false,
    order: i
  }) as Project)
}

function projectIcon(name: string): string {
  const found = DEMO.find((d) => d.name === name)
  return found ? found.icon : name.slice(0, 1)
}

function statusMeta(p: Project): { label: string; cls: string } {
  const st = p.status || 'active'
  if (st === 'archived') return { label: '已归档', cls: 'done' }
  if (st === 'upcoming') return { label: '即将开始', cls: 'soon' }
  if (st === 'overdue') return { label: '超期', cls: 'over' }
  return { label: '进行中', cls: 'run' }
}

function pctOf(p: Project): number {
  const b = Number(p.budget)
  return b > 0 ? Math.round((Number(p.spent || '0') / b) * 100) : 0
}

function barClass(pct: number): string {
  if (pct > 100) return 'over'
  if (pct >= 80) return 'warn'
  return 'ok'
}

function shortDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const STATUS_TABS: { key: StatusKey; label: string }[] = [
  { key: 'active', label: '进行中' },
  { key: 'archived', label: '已归档' },
  { key: 'all', label: '全部' }
]
const CARD_ICON = uiIcon('credit', '#1e6fff')

/** 项目管理 · B 进度强化汇总定稿：净支出Hero + 执行横条 + 项目明细卡 + 悬浮新建 */
export default function ProjectPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [demo, setDemo] = useState(false)
  const [status, setStatus] = useState<StatusKey>('active')
  const [managing, setManaging] = useState(false)

  const load = async () => {
    try {
      const list = await getModules().project.list({ status })
      setDemo(false)
      setProjects(list || [])
    } catch (e) {
      console.warn('[项目] 云服务不可用，使用演示数据', e)
      setDemo(true)
      const all = buildDemoProjects()
      setProjects(status === 'active' ? all.filter((p) => p.status !== 'archived')
        : status === 'archived' ? all.filter((p) => p.status === 'archived') : all)
    }
  }

  useDidShow(() => { load() })

  const visible = projects
  const activeProjects = useMemo(
    () => visible.filter((p) => p.status !== 'archived'),
    [visible]
  )

  // 汇总：当前分段下项目
  const spentTotal = useMemo(() => visible.reduce((s, p) => add(s, p.spent || '0'), '0'), [visible])
  const budgetTotal = useMemo(() => visible.reduce((s, p) => add(s, p.budget), '0'), [visible])
  const billCountTotal = useMemo(() => visible.reduce((s, p) => s + (p.billCount || 0), 0), [visible])
  const execPct = Number(budgetTotal) > 0 ? Math.round((Number(spentTotal) / Number(budgetTotal)) * 100) : 0

  const over = visible.filter((p) => pctOf(p) > 100)

  const addProject = async () => {
    const nameR = await showModal({
      title: '新建项目', content: '请输入项目名称（如：元旦旅行）', editable: true, placeholderText: '项目名称'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!nameR.confirm || !nameR.content || !nameR.content.trim()) return
    const budgetR = await showModal({
      title: '项目预算', content: '请输入预算总额（可留空）', editable: true, placeholderText: '例如 3000'
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!budgetR.confirm) return
    if (demo) {
      showToast({ title: '演示模式不可新增，连接云后可用', icon: 'none' })
      return
    }
    try {
      const now = Date.now()
      await getModules().project.create({
        name: nameR.content.trim(),
        budget: (budgetR.content || '0').trim() || '0',
        startDate: now,
        endDate: now + 30 * 24 * 3600 * 1000,
        accountIds: []
      })
      showToast({ title: '已创建项目', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '创建失败', icon: 'none' })
      console.error('[项目] 创建失败', e)
    }
  }

  const editProject = async (p: Project) => {
    const budgetR = await showModal({
      title: `修改「${p.name}」预算`,
      content: '当前预算 ¥' + format(p.budget) + '，输入新预算',
      editable: true,
      placeholderText: p.budget
    } as Parameters<typeof showModal>[0] & { editable: boolean }) as { confirm: boolean; content?: string }
    if (!budgetR.confirm || !budgetR.content) return
    if (demo) {
      showToast({ title: '演示模式不可修改', icon: 'none' })
      return
    }
    try {
      await getModules().project.update(p._id, { budget: budgetR.content.trim() })
      showToast({ title: '已更新预算', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '修改失败', icon: 'none' })
      console.error('[项目] 修改失败', e)
    }
  }

  const archiveProject = async (p: Project) => {
    if (demo) {
      showToast({ title: '演示模式不可归档', icon: 'none' })
      return
    }
    const target = p.status === 'archived' ? false : true
    const r = await showModal({ title: target ? '归档项目' : '取消归档', content: `确定${target ? '归档' : '恢复'}「${p.name}」？` })
    if (!r.confirm) return
    try {
      await getModules().project.archive(p._id, target)
      showToast({ title: target ? '已归档' : '已恢复', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '操作失败', icon: 'none' })
      console.error('[项目] 归档失败', e)
    }
  }

  const removeProject = async (p: Project) => {
    const r = await showModal({ title: '删除项目', content: `删除「${p.name}」？将移入回收站，30 天内可还原。` })
    if (!r.confirm) return
    if (demo) {
      showToast({ title: '演示模式不可删除', icon: 'none' })
      return
    }
    try {
      await getModules().project.remove(p._id)
      showToast({ title: '已移入回收站', icon: 'success' })
      load()
    } catch (e) {
      showToast({ title: '删除失败', icon: 'none' })
      console.error('[项目] 删除失败', e)
    }
  }

  return (
    <View className='page'>
      {demo && (
        <View className='demo-tip'>
          <Text className='demo-tip-text'>云环境未连接 · 当前为演示数据</Text>
        </View>
      )}

      {/* 自定义顶部栏 */}
      <View className='topbar' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='pj-top'>
          <Text className='ttl'>项目管理</Text>
          <Text className={`op ${managing ? 'solid' : ''}`} onClick={() => setManaging(!managing)}>
            {managing ? '完成' : '管理'}
          </Text>
        </View>
      </View>

      {/* 状态分段 */}
      <View className='pj-period'>
        {STATUS_TABS.map((t) => (
          <View key={t.key} className={`pi ${status === t.key ? 'on' : ''}`} onClick={() => { setStatus(t.key); setManaging(false) }}>
            <Text>{t.label}</Text>
          </View>
        ))}
      </View>

      {/* 蓝底净支出 Hero */}
      <View className='pj-hero'>
        <View className='lbl'><View className='dot' />项目累计净支出</View>
        <View className='big'>¥{format(spentTotal)}</View>
        <View className='sub'>来自 {visible.length} 个{status === 'archived' ? '已归档' : '进行中'}项目 · {billCountTotal} 笔归集流水</View>
        <View className='split'>
          <View className='split-cell'>
            <Text className='k'>项目数</Text>
            <Text className='v lightred'>{visible.length}</Text>
          </View>
          <View className='split-cell'>
            <Text className='k'>预算合计</Text>
            <Text className='v'>¥{format(budgetTotal)}</Text>
          </View>
          <View className='split-cell'>
            <Text className='k'>执行率</Text>
            <Text className='v'>{execPct}%</Text>
          </View>
        </View>
      </View>

      {/* 各项目预算执行横向条 */}
      <View className='card exec-card'>
        <View className='card-hd'>
          <Text className='hd-title'>项目预算执行</Text>
          <Text className='hd-sub'>按支出占比</Text>
        </View>
        <View className='pj-legend'>
          <View className='lg-item'><View className='sw blue' /><Text>正常</Text></View>
          <View className='lg-item'><View className='sw orange' /><Text>接近上限</Text></View>
          <View className='lg-item'><View className='sw red' /><Text>已超支</Text></View>
        </View>
        {activeProjects.slice(0, 5).map((p) => {
          const pct = pctOf(p)
          return (
            <View className='bar-row' key={p._id}>
              <Text className='nm'>{p.name}</Text>
              <View className='track'>
                <View className={`fill ${barClass(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
              </View>
              <Text className={`vv ${barClass(pct)}`}>{pct}%</Text>
            </View>
          )
        })}
        {over.length > 0 && (
          <View className='exec-tip'>
            <Text>「{over[0].name}」已超预算 ¥{format(subtract(over[0].spent || '0', over[0].budget))}，建议调整额度或归档</Text>
          </View>
        )}
      </View>

      {/* 项目明细 */}
      <View className='pj-sec'>
        <Text className='h'>项目明细 <Text className='cnt'>{visible.length} 个</Text></Text>
        <Text className='more'>按最近更新 ›</Text>
      </View>

      {visible.map((p) => {
        const pct = pctOf(p)
        const remain = p.remaining !== undefined ? p.remaining : subtract(p.budget, p.spent || '0')
        const sm = statusMeta(p)
        return (
          <View className='card pj-card' key={p._id}>
            <View className='hd'>
              <View className='ic'><Text>{projectIcon(p.name)}</Text></View>
              <View className='meta'>
                <Text className='nm'>{p.name}</Text>
                <Text className='range'>
                  <View className='range-ico' style={{ backgroundImage: CARD_ICON }} />
                  {shortDate(p.startDate)} 至 {shortDate(p.endDate)} · {p.billCount || 0} 笔流水
                </Text>
              </View>
              <Text className={`status ${sm.cls}`}>{sm.label}</Text>
            </View>
            <View className='stats'>
              <View className='cell'>
                <Text className='k'>预算</Text>
                <Text className='v'>¥{format(p.budget)}</Text>
              </View>
              <View className='cell'>
                <Text className='k'>已支出</Text>
                <Text className='v expense'>¥{format(p.spent || '0')}</Text>
              </View>
              <View className='cell'>
                <Text className='k'>剩余</Text>
                <Text className={`v ${Number(remain) < 0 ? 'over' : 'blue'}`}>
                  {Number(remain) < 0 ? '-¥' + format(subtract('0', remain)) : '¥' + format(remain)}
                </Text>
              </View>
            </View>
            <View className='accts'>
              {(p.accountIds && p.accountIds.length ? p.accountIds : ['—']).slice(0, 4).map((a, idx) => (
                <View className='av' key={idx}><Text>{a}</Text></View>
              ))}
              <Text className='al'>{(p.accountIds && p.accountIds.length) || 0} 个参与账户</Text>
            </View>
            <View className='foot'>
              {managing ? (
                <View className='ops'>
                  <Text className='ob' onClick={() => editProject(p)}>改预算</Text>
                  <Text className='ob' onClick={() => archiveProject(p)}>{p.status === 'archived' ? '恢复' : '归档'}</Text>
                  <Text className='ob danger' onClick={() => removeProject(p)}>删除</Text>
                </View>
              ) : (
                <View className='flow'>
                  <View className='flow-ico' style={{ backgroundImage: uiIcon('funnel', '#1e6fff') }} />
                  <Text>归集流水 {p.billCount || 0} 笔</Text>
                </View>
              )}
              {!managing && <Text className='enter' onClick={() => showToast({ title: '项目明细 · 开发中', icon: 'none' })}>查看详情 ›</Text>}
            </View>
          </View>
        )
      })}

      {visible.length === 0 && (
        <View className='pj-empty'><Text>该分段暂无项目，点击底部新建</Text></View>
      )}

      {/* 悬浮新建项目 */}
      <View className='pj-fab' onClick={addProject}>
        <Text className='plus'>+</Text>新建项目
      </View>
    </View>
  )
}
