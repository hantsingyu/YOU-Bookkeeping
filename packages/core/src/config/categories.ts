/**
 * 系统默认分类（PRD 2.3）
 * 支出 15 个一级 / 37 个二级，收入 4 个一级 / 15 个二级。
 * ID 规范：一级 SYS_E_001 / SYS_I_001，二级追加 _01。
 */
import type { Category } from '../types'

type Seed = { name: string; children: string[] }

const EXPENSE_SEEDS: Seed[] = [
  { name: '餐饮', children: ['早餐', '午餐', '晚餐'] },
  { name: '交通', children: ['公交地铁', '打车', '加油'] },
  { name: '购物', children: ['服饰', '日用', '数码'] },
  { name: '居住', children: ['房租', '水电', '物业'] },
  { name: '娱乐', children: ['电影', '游戏', '旅行'] },
  { name: '医疗', children: ['挂号', '药品', '体检'] },
  { name: '教育', children: ['学费', '书籍', '培训'] },
  { name: '人情', children: ['送礼', '红包', '请客'] },
  { name: '通讯', children: ['话费', '宽带'] },
  { name: '运动', children: ['健身', '装备'] },
  { name: '宠物', children: ['粮食', '医疗'] },
  { name: '母婴', children: ['奶粉', '尿布'] },
  { name: '汽车', children: ['保养', '保险'] },
  { name: '旅行', children: ['住宿', '门票'] },
  { name: '其他', children: ['杂项'] }
]

const INCOME_SEEDS: Seed[] = [
  { name: '工资', children: ['基本工资', '奖金', '补贴', '加班费'] },
  { name: '兼职', children: ['劳务', '稿费', '兼职收入'] },
  { name: '理财', children: ['利息', '分红', '基金收益', '租金'] },
  { name: '其他', children: ['红包', '退款', '报销', '中奖'] }
]

function build(
  seeds: Seed[],
  type: 'expense' | 'income',
  prefix: string
): Category[] {
  const now = Date.now()
  const out: Category[] = []
  seeds.forEach((seed, i) => {
    const parentId = `${prefix}_${String(i + 1).padStart(3, '0')}`
    out.push({
      _id: parentId,
      userId: 'system',
      createdAt: now,
      updatedAt: now,
      deleted: false,
      name: seed.name,
      type,
      parentId: null,
      order: i + 1,
      enabled: true,
      system: true
    })
    seed.children.forEach((child, j) => {
      out.push({
        _id: `${parentId}_${String(j + 1).padStart(2, '0')}`,
        userId: 'system',
        createdAt: now,
        updatedAt: now,
        deleted: false,
        name: child,
        type,
        parentId,
        order: j + 1,
        enabled: true,
        system: true
      })
    })
  })
  return out
}

export const DEFAULT_EXPENSE_CATEGORIES = build(
  EXPENSE_SEEDS,
  'expense',
  'SYS_E'
)
export const DEFAULT_INCOME_CATEGORIES = build(
  INCOME_SEEDS,
  'income',
  'SYS_I'
)

export const DEFAULT_CATEGORIES = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES
]
