import { useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import { showToast, navigateBack } from '@tarojs/taro'
import {
  getModules,
  DEFAULT_CURRENCY,
  add,
  subtract,
  multiply,
  divide,
  toFixed,
  format,
  isValidAmount,
  dayjs,
  type Account,
  type BillType
} from '@youzhang/core'
import TabBar from '../../components/tab-bar'
import { catIcon, uiIcon } from '../../utils/icons'
import { STATUS_BAR_HEIGHT } from '../../utils/layout'
import './index.scss'

/** 5 类交易类型；内核 BillType 仅 expense/income/transfer，借贷/模板为展示占位 */
type SegKey = 'expense' | 'income' | 'transfer' | 'loan' | 'template'
const SEGS: { key: SegKey; label: string }[] = [
  { key: 'expense', label: '支出' },
  { key: 'income', label: '收入' },
  { key: 'transfer', label: '转账' },
  { key: 'loan', label: '借贷' },
  { key: 'template', label: '模板' }
]

/** 一级分类（设计稿 4×2 宫格），图标名对应 CAT_ICONS */
type Cat = { name: string; icon: string; children: string[] }
const EXPENSE_CATS: Cat[] = [
  { name: '餐饮', icon: 'food', children: ['早餐', '午餐', '晚餐', '零食', '饮料', '聚餐', '外卖', '其他'] },
  { name: '交通', icon: 'bus', children: ['公交地铁', '打车', '加油', '停车', '火车', '飞机'] },
  { name: '购物', icon: 'bag', children: ['服饰', '日用', '数码', '美妆', '家居'] },
  { name: '居住', icon: 'home', children: ['房租', '水电', '燃气', '物业'] },
  { name: '娱乐', icon: 'play', children: ['电影', '游戏', '旅行', 'K歌'] },
  { name: '医疗', icon: 'medical', children: ['挂号', '药品', '体检', '医院'] },
  { name: '教育', icon: 'edu', children: ['学费', '书籍', '培训', '考试'] },
  { name: '更多', icon: 'more', children: ['人情', '通讯', '运动', '宠物', '母婴', '汽车', '其他'] }
]
const INCOME_CATS: Cat[] = [
  { name: '工资', icon: 'wallet', children: ['基本工资', '奖金', '补贴', '加班费'] },
  { name: '兼职', icon: 'bag', children: ['劳务', '稿费', '兼职收入'] },
  { name: '理财', icon: 'play', children: ['利息', '分红', '基金收益', '租金'] },
  { name: '其他', icon: 'more', children: ['红包', '退款', '报销', '中奖'] }
]

/** 转账/借贷/模板沿用支出类分类展示（内核类型另作映射） */
const catsFor = (seg: SegKey): Cat[] => (seg === 'income' ? INCOME_CATS : EXPENSE_CATS)

type Op = '+' | '-' | '×' | '÷'

/** 内核 decimal.js 四则运算，禁用浮点 */
function apply(a: string, op: Op, b: string): string {
  try {
    switch (op) {
      case '+': return add(a, b)
      case '-': return subtract(a, b)
      case '×': return multiply(a, b)
      case '÷': return b === '0' ? a : divide(a, b)
    }
  } catch {
    return a
  }
  return a
}

/** 键盘内部状态 */
type Calc = {
  acc: string | null      // 已累积值（左操作数）
  pending: Op | null      // 待执行运算符
  cur: string             // 当前输入
  awaiting: boolean       // 下一次数字应作为新操作数
}
const INIT_CALC: Calc = { acc: null, pending: null, cur: '0', awaiting: false }

/** 当前显示金额：有待执行运算时实时算结果，否则为当前输入 */
function calcResult(c: Calc): string {
  return c.pending ? apply(c.acc ?? '0', c.pending, c.cur) : c.cur
}
/** 金额预览的运算式，如 "100 + 28.50" */
function calcExpr(c: Calc): string {
  if (!c.pending) return ''
  const left = toFixed(c.acc ?? '0')
  return c.awaiting ? `${left} ${c.pending}` : `${left} ${c.pending} ${c.cur}`
}

/** 记一笔定稿：5类分段 + 金额卡 + 分类宫格 + 详情行 + 居中二级弹窗 + 计算器键盘抽屉 */
export default function AddBill() {
  const [seg, setSeg] = useState<SegKey>('expense')
  const [calc, setCalc] = useState<Calc>(INIT_CALC)

  const [catIndex, setCatIndex] = useState(0)
  const [subName, setSubName] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogSub, setDialogSub] = useState('')

  const [accounts, setAccounts] = useState<Account[]>([])
  const [accIndex, setAccIndex] = useState(0)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [note, setNote] = useState('')
  const [reimburse, setReimburse] = useState(false)
  const [saving, setSaving] = useState(false)

  const cats = catsFor(seg)
  const cat = cats[catIndex] || cats[0]
  const amount = calcResult(calc)
  const amountValid = isValidAmount(toFixed(amount, 2)) && Number(amount) > 0

  // 时间：今天 12-16 / 09:30（取自设备当前时间）
  const now = dayjs()
  const dateLabel = `今天 ${now.format('MM-DD')}`
  const clockLabel = now.format('HH:mm')
  const happenedAt = now.valueOf()

  const switchSeg = (key: SegKey) => {
    setSeg(key)
    setCatIndex(0)
    setSubName('')
    setCalc(INIT_CALC)
  }

  const onCat = (index: number) => {
    setCatIndex(index)
    const subs = cats[index].children
    setDialogSub(subs.includes(subName) ? subName : '')
    setDialogOpen(true)
  }

  const confirmSub = () => {
    setSubName(dialogSub || cats[catIndex].children[0])
    setDialogOpen(false)
  }

  // —— 键盘按键处理 ——
  const press = (k: string) => {
    setCalc((c) => {
      // 运算符：可连续换运算符；有左值则先结算上一笔
      if (k === '+' || k === '-' || k === '×' || k === '÷') {
        const next = k as Op
        if (c.awaiting) return { ...c, pending: next }
        const base = c.pending ? apply(c.acc ?? '0', c.pending, c.cur) : c.cur
        return { acc: base, pending: next, cur: base, awaiting: true }
      }
      // 退格
      if (k === '⌫') {
        if (c.awaiting) return c
        return { ...c, cur: c.cur.length > 1 ? c.cur.slice(0, -1) : '0' }
      }
      // 小数点
      if (k === '.') {
        if (c.awaiting) return { ...c, cur: '0.', awaiting: false }
        return c.cur.includes('.') ? c : { ...c, cur: `${c.cur}.` }
      }
      // 数字
      if (c.awaiting) return { ...c, cur: k, awaiting: false }
      if (c.cur === '0') return { ...c, cur: k }
      if (c.cur.includes('.') && c.cur.split('.')[1].length >= 2) return c // 最多两位小数
      return { ...c, cur: c.cur + k }
    })
  }

  const quick = (v: string) => {
    setCalc({ acc: null, pending: null, cur: v, awaiting: false })
  }

  // —— 加载账户（失败时用演示数据保证可选）——
  useEffect(() => {
    const demo: Account[] = [
      { _id: 'demo_debit', userId: 'demo', createdAt: 1, updatedAt: 1, deleted: false,
        name: '工资卡', type: 'debit', balance: '12450.00', currency: DEFAULT_CURRENCY, hidden: false, order: 0 },
      { _id: 'demo_cash', userId: 'demo', createdAt: 2, updatedAt: 2, deleted: false,
        name: '现金', type: 'cash', balance: '328.50', currency: DEFAULT_CURRENCY, hidden: false, order: 1 }
    ]
    getModules().account.list({ pageSize: 100 })
      .then((res) => {
        const list = res.items.filter((a) => !a.hidden)
        setAccounts(list.length ? list : demo)
      })
      .catch(() => setAccounts(demo))
  }, [])

  const chooseAccount = () => {
    if (accounts.length < 2) return
    setAccIndex((i) => (i + 1) % accounts.length)
  }

  // —— 保存流水 ——
  const save = async () => {
    if (seg === 'loan' || seg === 'template') {
      showToast({ title: `${seg === 'loan' ? '借贷' : '模板'} · 页面开发中`, icon: 'none' })
      return
    }
    if (seg === 'transfer') {
      showToast({ title: '转账 · 目标账户选择开发中', icon: 'none' })
      return
    }
    if (!amountValid) {
      showToast({ title: '请输入有效金额', icon: 'none' })
      return
    }
    const value = toFixed(amount, 2)
    const type: BillType = seg === 'income' ? 'income' : 'expense'
    const account = accounts[accIndex]
    const categoryId = `SYS_${seg === 'income' ? 'I' : 'E'}_${String(cats.indexOf(cat) + 1).padStart(3, '0')}`
    setSaving(true)
    try {
      await getModules().bill.create({
        amount: value,
        type,
        accountId: account?._id || 'demo',
        categoryId,
        happenedAt,
        note: `${reimburse ? '[待报销] ' : ''}${note}`.trim() || undefined,
        source: 'manual'
      })
      showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => navigateBack(), 600)
    } catch (e) {
      // 云环境未就绪时给出明确原因，不伪造成功
      console.error('[记一笔] 保存失败', e)
      showToast({ title: '云环境未连接，无法保存', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <View className='bill-page'>
      <View className='btop' style={{ paddingTop: `${STATUS_BAR_HEIGHT}px` }}>
        <View className='round' onClick={() => {
          if (keyboardOpen) setKeyboardOpen(false)
          else if (dialogOpen) setDialogOpen(false)
          else navigateBack()
        }}>
          <Text className='x'>×</Text>
        </View>
        <Text className='ttl'>记一笔</Text>
        <View className='round' onClick={() => showToast({ title: '更多操作开发中', icon: 'none' })}>
          <Text className='dots'>···</Text>
        </View>
      </View>

      <View className='bill-body'>
        {/* 5 类分段 */}
        <View className='seg5'>
          {SEGS.map((s) => (
            <View
              key={s.key}
              className={`seg5-i ${seg === s.key ? 'on' : ''}`}
              onClick={() => switchSeg(s.key)}
            >
              <Text>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* 金额卡 + 快捷金额 */}
        <View className='card amt-card'>
          <View className='amt-wrap' onClick={() => setKeyboardOpen(true)}>
            <Text className={`amt ${seg === 'income' ? 'amt-inc' : 'amt-exp'}`}>
              ¥ <Text className='amt-n'>{format(amount)}</Text>
            </Text>
            <Text className='amt-hint'>点击输入金额</Text>
          </View>
          <View className='quick'>
            {['10', '20', '50', '100'].map((n) => (
              <View className='quick-i' key={n} onClick={() => quick(n)}>
                <Text>¥{n}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* 分类宫格 */}
        <View className='sec-head'>
          <Text>选择分类</Text>
          <Text className='more' onClick={() => onCat(catIndex)}>二级分类 ›</Text>
        </View>
        <View className='cat-card'>
          <View className='cgrid'>
            {cats.map((c, i) => (
              <View className={`ci ${catIndex === i ? 'on' : ''}`} key={c.name} onClick={() => onCat(i)}>
                <View className='bub' style={{ backgroundImage: catIcon(c.icon, catIndex === i ? '#ffffff' : '#1e6fff') }} />
                <Text>{c.name}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* 详情行：账户 / 时间 / 备注 */}
        <View className='detail-card'>
          <View className='drow' onClick={chooseAccount}>
            <View className='k'>
              <View className='k-ico' style={{ backgroundImage: uiIcon('card', '#a0a8b5') }} />
              <Text>账户</Text>
            </View>
            <View className='v'>
              <Text>{accounts[accIndex]?.name || '工资卡'}</Text>
              <Text className='arr'>›</Text>
            </View>
          </View>
          <View className='drow'>
            <View className='k'>
              <View className='k-ico' style={{ backgroundImage: uiIcon('clock', '#a0a8b5') }} />
              <Text>时间</Text>
            </View>
            <View className='v time-val'>
              <Text className='date'>{dateLabel}</Text>
              <Text className='clock'>{clockLabel}</Text>
            </View>
          </View>
          <View className='drow' onClick={() => setKeyboardOpen(true)}>
            <View className='k'>
              <View className='k-ico' style={{ backgroundImage: uiIcon('pen', '#a0a8b5') }} />
              <Text>备注</Text>
            </View>
            <View className='v'>
              <Text className={note ? '' : 'muted'}>{note || (reimburse ? '待报销' : '添加备注')}</Text>
              <Text className='arr'>›</Text>
            </View>
          </View>
        </View>
      </View>

      {/* 二级分类：居中弹窗（从中心放大弹出） */}
      {dialogOpen && (
        <View className='mask-full' onClick={() => setDialogOpen(false)}>
          <View className='dialog' onClick={(e) => e.stopPropagation()}>
            <Text className='dlg-x' onClick={() => setDialogOpen(false)}>×</Text>
            <Text className='dlg-h'>{cat.name} · 选择二级分类</Text>
            <Text className='dlg-sub'>从中心放大弹出 · 居中选择</Text>
            <View className='dlg-grid'>
              {cat.children.map((s) => (
                <View className={`sc ${dialogSub === s ? 'on' : ''}`} key={s} onClick={() => setDialogSub(s)}>
                  <View className='sc-bub' style={{ backgroundImage: catIcon(cat.icon, dialogSub === s ? '#ffffff' : '#1e6fff') }} />
                  <Text>{s}</Text>
                </View>
              ))}
            </View>
            <View className='dlg-foot'>
              <View className='capsule' onClick={confirmSub}>
                <Text>确定{dialogSub ? ` · ${dialogSub}` : ''}</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* 金额键盘抽屉：待报销 + 保存 / 金额预览 / 4列右列运算符 */}
      {keyboardOpen && (
        <View className='mask' onClick={() => setKeyboardOpen(false)}>
          <View className='drawer' onClick={(e) => e.stopPropagation()}>
            <View className='handle' />
            <View className='kbd-top'>
              <View className={`tag-reimburse ${reimburse ? 'on' : ''}`} onClick={() => setReimburse((v) => !v)}>
                <View className='bx'>{reimburse ? '✓' : ''}</View>
                <Text>待报销</Text>
              </View>
              <View className='kbd-save' onClick={save}>
                <Text>{saving ? '保存中' : '保存'}</Text>
              </View>
            </View>
            <View className='kbd-amt'>
              <Text className='n'>¥ {format(calcResult(calc))}</Text>
              <Text className='expr'>{calcExpr(calc) || '点击数字输入金额'}</Text>
            </View>
            <View className='keypad4'>
              {['7', '8', '9', '÷'].map((k) => <Key key={k} k={k} onKey={press} />)}
              {['4', '5', '6', '×'].map((k) => <Key key={k} k={k} onKey={press} />)}
              {['1', '2', '3', '-'].map((k) => <Key key={k} k={k} onKey={press} />)}
              {['.', '0', '⌫', '+'].map((k) => <Key key={k} k={k} onKey={press} />)}
            </View>
          </View>
        </View>
      )}

      <TabBar active='none' />
    </View>
  )
}

function Key({ k, onKey }: { k: string; onKey: (k: string) => void }) {
  const isOp = k === '+' || k === '-' || k === '×' || k === '÷'
  const isFn = k === '.' || k === '⌫'
  const cls = ['key', isOp ? 'op' : '', isFn ? 'fn' : '', k === '+' ? 'eq' : ''].filter(Boolean).join(' ')
  return (
    <View className={cls} onClick={() => onKey(k)}>
      <Text>{k}</Text>
    </View>
  )
}
