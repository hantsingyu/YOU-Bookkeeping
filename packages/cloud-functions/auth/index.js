/**
 * 云函数 auth —— 自定义登录 Ticket 签发
 *
 * 作用：把小程序 OPENID 与鸿蒙用户标识映射到同一 CloudBase UID，
 * 让两端共享同一账号和数据。私钥仅存于云函数环境变量，绝不下发客户端。
 *
 * 请求：{ action: 'login', provider: 'weapp'|'harmony', credential: string }
 * 返回：{ code, message, data: { ticket, uid } }
 */
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { action, provider, credential } = event

  if (action === 'login') {
    return login(provider, credential)
  }
  if (action === 'getUid') {
    return { code: 0, message: 'ok', data: { uid: event.uid || null } }
  }
  return { code: 400, message: '未知 action', data: null }
}

async function login(provider, credential) {
  let externalId

  if (provider === 'weapp') {
    const { OPENID } = cloud.getWXContext()
    if (!OPENID) {
      return { code: 401, message: '无法获取 OPENID', data: null }
    }
    externalId = `weapp:${OPENID}`
  } else if (provider === 'harmony') {
    // TODO(P4): 用鸿蒙端凭据换取可信身份，此处为骨架占位
    if (!credential) {
      return { code: 401, message: '缺少凭据', data: null }
    }
    externalId = `harmony:${credential}`
  } else {
    return { code: 400, message: '不支持的 provider', data: null }
  }

  const uid = await resolveUid(externalId)
  const ticket = cloud.getAuth().createTicket(uid)
  return { code: 0, message: 'ok', data: { ticket, uid } }
}

/** 按外部标识查找或创建统一 UID */
async function resolveUid(externalId) {
  const col = db.collection('users')
  const found = await col.where({ externalId }).limit(1).get()
  if (found.data.length > 0) {
    return found.data[0].uid
  }
  const uid = `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  await col.add({
    data: {
      uid,
      externalId,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
  })
  return uid
}
