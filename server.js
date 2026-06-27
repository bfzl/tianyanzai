const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { computeBazi } = require('./bazi.js');
const { MASTERS, buildUserPrompt, buildDreamPrompt, buildLotPrompt, buildHexagramPrompt, buildNamePrompt, buildPalmPrompt } = require('./masters.js');
const { getHuangLi } = require('./huangli.js');
const { LOTS } = require('./lots.js');
const { castHexagram } = require('./liuyao.js');
const db = require('./store.js'); // JSON 文件持久化层（迁移抽象边界）
const pay = require('./payments.js'); // 支付 provider 抽象层（mock / aggregate）

const PROXY_URL = process.env.PROXY_URL || 'http://127.0.0.1:15721/chat/completions';
const MODEL = process.env.MODEL || 'gpt-5.5';
const PORT = process.env.PORT || 3000;

const app = express();
app.use(express.json({ limit: '12mb' })); // 手相照片 base64 较大
app.use(express.static(path.join(__dirname, 'public')));

const PRODUCTS = [
  { id: 'blessing_month', type: 'blessing', tier: 'month', title: '一月供奉', lampType: null, durationDays: 30, amountCents: 390, desc: '一月供奉，心愿长明' },
  { id: 'blessing_hundred', type: 'blessing', tier: 'hundred', title: '百日供奉', lampType: null, durationDays: 100, amountCents: 590, desc: '百日供奉，安放心愿' },
  { id: 'blessing_year', type: 'blessing', tier: 'year', title: '一年供奉', lampType: null, durationDays: 365, amountCents: 990, desc: '一年供奉，阶段提醒与陪伴' },
  { id: 'blessing_forever', type: 'blessing', tier: 'forever', title: '永久长明', lampType: null, durationDays: null, amountCents: 1990, desc: '永久长明，心愿不灭' },
  { id: 'fortune_unlock', type: 'fortune', tier: 'full', feature: 'lingqian', title: '完整灵签解读', amountCents: 1990, desc: '签文参考解读与行动提醒' },
  { id: 'bazi_unlock', type: 'bazi', tier: 'full', feature: 'bazi', title: '完整八字精批', amountCents: 3990, desc: '命盘文化解读与阶段提醒' },
  { id: 'naming_unlock', type: 'naming', tier: 'full', feature: 'qiming', title: '完整起名方案', amountCents: 4990, desc: '名字灵感、音韵与寓意参考' },
  { id: 'liuyao_unlock', type: 'fortune', tier: 'liuyao', feature: 'liuyao', title: '完整六爻断卦', amountCents: 1990, desc: '卦象参考解读' },
  { id: 'palm_unlock', type: 'fortune', tier: 'palm', feature: 'shouxiang', title: '完整手相精解', amountCents: 2990, desc: '掌纹文化参考解读' },
  // 打赏师父（动态金额，金额由前端在下单时传 amountCents，受白名单校验）
  { id: 'reward', type: 'reward', tier: 'reward', title: '香油钱', amountCents: 0, dynamicAmounts: [660, 880, 1880, 6600], desc: '一份心意，师父领受' },
];
const orders = db.orders;
const blessings = db.blessings;
const paymentNotifications = db.paymentNotifications;
const users = db.users;
const userHistory = db.userHistory;
const unlocks = db.unlocks;

// 该用户是否已购买某功能（feature: bazi/shouxiang/liuyao/qiming/lingqian）
function hasUnlock(token, feature) {
  if (!token || !feature) return false;
  return unlocks.some((u) => u.userToken === token && u.feature === feature);
}
function grantUnlock(token, feature, orderNo) {
  if (!token || !feature) return;
  if (unlocks.some((u) => u.userToken === token && u.feature === feature && u.orderNo === orderNo)) return;
  unlocks.unshift({ id: crypto.randomUUID(), userToken: token, feature, orderNo, createdAt: new Date().toISOString() });
  db.persist('unlocks');
}

// tier:full 鉴权：请求完整版时，必须该用户已购对应 feature。返回 true 表示放行。
// SSE 接口在调用前用它拦截，未购则回 403。
function gateFullTier(req, res, feature) {
  if (req.body.tier !== 'full') return true; // 概览（preview）永远放行
  if (hasUnlock(req.visitorToken, feature)) return true;
  res.status(403).json({ error: '请先解锁完整版' });
  return false;
}

// —— 用户身份：设备指纹 token（可选绑定手机号跨设备找回）——
function normPhone(p) {
  const s = String(p || '').replace(/\D/g, '');
  return /^1\d{10}$/.test(s) ? s : '';
}
function findOrCreateUser(token) {
  if (!token) return null;
  let u = users.find((x) => x.token === token);
  if (!u) {
    u = { id: crypto.randomUUID(), token, phone: '', merit: 0, streak: 0, createdAt: new Date().toISOString() };
    users.unshift(u);
    db.persist('users');
  }
  return u;
}
// 中间件：从 X-Visitor-Token 头取 token，挂 req.visitorToken / req.user（自动建号）
function withUser(req, res, next) {
  const token = String(req.get('X-Visitor-Token') || req.body?.visitorToken || '').trim().slice(0, 64);
  req.visitorToken = token;
  req.user = token ? findOrCreateUser(token) : null;
  next();
}

function ok(res, data) {
  res.json({ success: true, data, error: null });
}
function fail(res, status, code, message) {
  res.status(status).json({ success: false, data: null, error: { code, message } });
}
function createOrderNo() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `PY${ymd}${Math.floor(1000000000 + Math.random() * 9000000000)}`;
}
function publicName(name) {
  const clean = String(name || '善信').trim().slice(0, 20) || '善信';
  if (clean.length <= 1) return clean;
  return clean[0] + '*'.repeat(Math.min(clean.length - 1, 3));
}
function findProduct(productId) {
  return PRODUCTS.find((p) => p.id === productId);
}
function createBlessingFromOrder(order, payload) {
  const product = findProduct(order.productId);
  const now = Date.now();
  const expiresAt = product.durationDays ? new Date(now + product.durationDays * 86400000).toISOString() : null;
  const blessing = {
    id: crypto.randomUUID(),
    orderNo: order.orderNo,
    productId: product.id,
    lampType: payload.lampType || product.lampType || '平安灯',
    wishType: String(payload.wishType || 'ping').slice(0, 20),
    wish: String(payload.wish || '').trim().slice(0, 40),
    displayName: publicName(payload.name),
    isMineToken: payload.visitorToken,
    tier: product.tier,
    tierTitle: product.title,
    amountCents: product.amountCents,
    status: 'active',
    createdAt: new Date(now).toISOString(),
    expiresAt,
  };
  blessings.unshift(blessing);
  db.persist('blessings');
  return blessing;
}

app.get('/api/products', (req, res) => {
  const type = req.query.type;
  ok(res, type ? PRODUCTS.filter((p) => p.type === type) : PRODUCTS);
});

// —————————————— 会员系统 ——————————————
function publicUser(u) {
  if (!u) return null;
  return { id: u.id, token: u.token, phone: u.phone ? u.phone.slice(0, 3) + '****' + u.phone.slice(7) : '', merit: u.merit || 0, streak: u.streak || 0, createdAt: u.createdAt };
}

// 启动时识别/注册用户；可携带本地历史与功德值做首次迁移
app.post('/api/user/init', withUser, (req, res) => {
  if (!req.user) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const u = req.user;
  // 首次迁移：把前端 localStorage 的功德值取较大值，历史记录补充进服务端
  const localMerit = Number(req.body.localMerit) || 0;
  if (localMerit > (u.merit || 0)) { u.merit = localMerit; db.persist('users'); }
  const localHist = Array.isArray(req.body.localHistory) ? req.body.localHistory : [];
  if (localHist.length) {
    const existing = userHistory.filter((h) => h.token === u.token);
    if (existing.length === 0) {
      localHist.slice(0, 40).forEach((h) => {
        userHistory.unshift({ id: crypto.randomUUID(), token: u.token, type: String(h.type || '').slice(0, 20), summary: String(h.summary || '').slice(0, 100), content: String(h.content || '').slice(0, 4000), t: Number(h.t) || Date.now() });
      });
      db.persist('userHistory');
    }
  }
  ok(res, publicUser(u));
});

app.get('/api/user/me', withUser, (req, res) => {
  if (!req.user) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  ok(res, publicUser(req.user));
});

app.get('/api/user/history', withUser, (req, res) => {
  if (!req.user) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const list = userHistory.filter((h) => h.token === req.user.token).sort((a, b) => b.t - a.t).slice(0, 40);
  ok(res, list.map((h) => ({ type: h.type, summary: h.summary, content: h.content, t: h.t })));
});

app.post('/api/user/history', withUser, (req, res) => {
  if (!req.user) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const entry = { id: crypto.randomUUID(), token: req.user.token, type: String(req.body.type || '').slice(0, 20), summary: String(req.body.summary || '').slice(0, 100), content: String(req.body.content || '').slice(0, 4000), t: Date.now() };
  if (!entry.type || !entry.summary) return fail(res, 400, 'INVALID', '记录内容不完整');
  userHistory.unshift(entry);
  // 每用户最多留 40 条
  const mine = userHistory.filter((h) => h.token === req.user.token);
  if (mine.length > 40) {
    const drop = mine.slice(40).map((h) => h.id);
    for (let i = userHistory.length - 1; i >= 0; i--) if (drop.includes(userHistory[i].id)) userHistory.splice(i, 1);
  }
  db.persist('userHistory');
  ok(res, { saved: true });
});

// 累加功德值
app.post('/api/user/merit', withUser, (req, res) => {
  if (!req.user) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const add = Number(req.body.add) || 0;
  req.user.merit = Math.round(((req.user.merit || 0) + add) * 10) / 10;
  db.persist('users');
  ok(res, { merit: req.user.merit });
});

// 用免费次数兑换解锁（前端扣本地 credits，后端写 unlock 凭证）
app.post('/api/user/redeem', withUser, (req, res) => {
  if (!req.visitorToken) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const feature = String(req.body.feature || '');
  const valid = ['bazi', 'shouxiang', 'liuyao', 'qiming', 'lingqian'];
  if (!valid.includes(feature)) return fail(res, 400, 'BAD_FEATURE', '功能无效');
  grantUnlock(req.visitorToken, feature, 'FREE-' + Date.now());
  ok(res, { unlocked: feature });
});

// 绑定手机号（纯输入，不验证不发短信）
app.post('/api/user/bind-phone', withUser, (req, res) => {
  if (!req.user) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const phone = normPhone(req.body.phone);
  if (!phone) return fail(res, 400, 'BAD_PHONE', '请输入正确的手机号');
  const taken = users.find((x) => x.phone === phone && x.token !== req.user.token);
  if (taken) return fail(res, 409, 'PHONE_TAKEN', '该手机号已绑定其他记录，请用「找回」恢复');
  req.user.phone = phone;
  db.persist('users');
  ok(res, publicUser(req.user));
});

// 用手机号找回：把历史用户的数据迁移到当前设备 token 下
app.post('/api/user/recover', withUser, (req, res) => {
  if (!req.visitorToken) return fail(res, 400, 'TOKEN_REQUIRED', '缺少访客标识');
  const phone = normPhone(req.body.phone);
  if (!phone) return fail(res, 400, 'BAD_PHONE', '请输入正确的手机号');
  const src = users.find((x) => x.phone === phone);
  if (!src) return fail(res, 404, 'NOT_FOUND', '未找到该手机号的记录');
  const cur = findOrCreateUser(req.visitorToken);
  if (src.token === cur.token) return ok(res, publicUser(cur));
  // 把源账号的历史/订单/功德迁到当前 token
  userHistory.forEach((h) => { if (h.token === src.token) h.token = cur.token; });
  orders.forEach((o) => { if (o.userToken === src.token) o.userToken = cur.token; });
  cur.merit = Math.max(cur.merit || 0, src.merit || 0);
  cur.streak = Math.max(cur.streak || 0, src.streak || 0);
  cur.phone = phone;
  // 源账号置空手机号避免重复绑定（保留记录但不再被找回）
  src.phone = '';
  db.persist('userHistory'); db.persist('orders'); db.persist('users');
  ok(res, publicUser(cur));
});

app.post('/api/orders', withUser, (req, res) => {
  const product = findProduct(req.body.productId);
  if (!product) return fail(res, 400, 'PRODUCT_NOT_FOUND', '产品不存在');
  const payload = req.body.payload || {};
  if (product.type === 'blessing' && !String(payload.wish || '').trim()) {
    return fail(res, 400, 'WISH_REQUIRED', '请写下你的心愿');
  }
  // 金额：reward 类用前端传入金额（受 dynamicAmounts 白名单校验），其余用产品固定价
  let amountCents = product.amountCents;
  if (product.dynamicAmounts) {
    amountCents = Number(req.body.amountCents);
    if (!product.dynamicAmounts.includes(amountCents)) {
      return fail(res, 400, 'BAD_AMOUNT', '金额不在可选范围内');
    }
  }
  const order = {
    id: crypto.randomUUID(),
    orderNo: createOrderNo(),
    productId: product.id,
    productType: product.type,
    feature: product.feature || '',
    title: product.title,
    amountCents,
    paymentStatus: amountCents === 0 ? 'paid' : 'pending',
    payload,
    userToken: req.visitorToken || '',
    createdAt: new Date().toISOString(),
    paidAt: amountCents === 0 ? new Date().toISOString() : null,
  };
  orders.unshift(order);
  db.persist('orders');
  const blessing = order.paymentStatus === 'paid' ? settleEffects(order) : null;
  ok(res, { order, blessing });
});

// 订单结算副作用（已付状态下）：生成祈福记录 / 写解锁凭证。返回 blessing（如有）
function settleEffects(order) {
  if (order.productType === 'blessing') {
    return createBlessingFromOrder(order, order.payload || {});
  }
  if (order.feature) {
    grantUnlock(order.userToken, order.feature, order.orderNo);
  }
  return null;
}

// 把订单标记为已付并执行结算（幂等）。返回 { order, blessing }
function markPaid(order, rawNotify, provider) {
  if (order.paymentStatus !== 'paid') {
    order.paymentStatus = 'paid';
    order.paidAt = new Date().toISOString();
    db.persist('orders');
    paymentNotifications.unshift({ id: crypto.randomUUID(), orderNo: order.orderNo, provider: provider || pay.providerName, raw: rawNotify || {}, createdAt: new Date().toISOString() });
    db.persist('paymentNotifications');
  }
  const blessing = order.productType === 'blessing'
    ? (blessings.find((b) => b.orderNo === order.orderNo) || settleEffects(order))
    : settleEffects(order);
  return { order, blessing };
}

// 发起支付：向 provider 下单，返回收款二维码内容 + 轮询用 orderNo
app.post('/api/payments/create', withUser, async (req, res) => {
  const order = orders.find((o) => o.orderNo === req.body.orderNo);
  if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', '订单不存在');
  if (order.paymentStatus === 'paid') return ok(res, { orderNo: order.orderNo, paid: true, isMock: pay.isMock });
  try {
    const pr = await pay.createPayment(order);
    order.providerOrderId = pr.providerOrderId || '';
    db.persist('orders');
    ok(res, { orderNo: order.orderNo, amountCents: order.amountCents, qrContent: pr.qrContent, payUrl: pr.payUrl, isMock: pay.isMock });
  } catch (e) {
    fail(res, 502, 'PAY_CREATE_FAILED', e.message || '发起支付失败');
  }
});

// 轮询订单支付状态
app.get('/api/payments/status', (req, res) => {
  const order = orders.find((o) => o.orderNo === req.query.orderNo);
  if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', '订单不存在');
  ok(res, { orderNo: order.orderNo, paid: order.paymentStatus === 'paid' });
});

// 异步回调：provider 付款成功后服务端到服务端通知（验签 → 标记已付 → 结算）
app.post('/api/payments/notify', (req, res) => {
  const v = pay.verifyNotify(req.headers, req.body);
  if (!v.ok) return res.status(400).send('FAIL');
  const order = orders.find((o) => o.orderNo === v.orderNo);
  if (!order) return res.status(404).send('FAIL');
  if (v.amountCents !== order.amountCents) return res.status(400).send('FAIL');
  markPaid(order, req.body, pay.providerName);
  res.send('success'); // 多数聚合平台要求回 'success' 才停止重推
});

// 仅 mock：模拟用户已扫码付款，内部触发与真实回调一致的结算
app.post('/api/payments/mock-pay', withUser, (req, res) => {
  if (!pay.isMock) return fail(res, 403, 'NOT_MOCK', '当前非模拟支付模式');
  const order = orders.find((o) => o.orderNo === req.body.orderNo);
  if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', '订单不存在');
  const result = markPaid(order, { simulated: true }, 'mock');
  ok(res, result);
});

// 兼容旧前端：mock-confirm 转调统一结算
app.post('/api/payments/mock-confirm', withUser, (req, res) => {
  const order = orders.find((o) => o.orderNo === req.body.orderNo);
  if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', '订单不存在');
  if (order.paymentStatus !== 'paid') {
    const paidAmountCents = Number(req.body.amountCents);
    if (paidAmountCents !== order.amountCents) return fail(res, 400, 'AMOUNT_MISMATCH', '支付金额与订单金额不一致');
  }
  const result = markPaid(order, req.body, 'mock');
  ok(res, result);
});


app.get('/api/blessings', (req, res) => {
  ok(res, blessings.slice(0, 60).map((b) => ({
    id: b.id,
    orderNo: b.orderNo,
    lampType: b.lampType,
    wishType: b.wishType,
    wish: b.wish,
    displayName: b.displayName,
    tier: b.tier,
    tierTitle: b.tierTitle,
    amountCents: b.amountCents,
    status: b.status,
    createdAt: b.createdAt,
    expiresAt: b.expiresAt,
  })));
});

// 订单号找回：按订单号查记录，返回脱敏摘要 + 关联 blessing（不回传 visitorToken / 完整心愿全文）
app.get('/api/records', (req, res) => {
  const orderNo = String(req.query.orderNo || '').trim().toUpperCase();
  if (!/^PY\d{8}\d{10}$/.test(orderNo)) return fail(res, 400, 'BAD_ORDER_NO', '订单号格式不正确，应形如 PY 开头的一串数字');
  const order = orders.find((o) => o.orderNo === orderNo);
  if (!order) return fail(res, 404, 'ORDER_NOT_FOUND', '未查询到该订单，请核对订单号');
  const blessing = blessings.find((b) => b.orderNo === orderNo) || null;
  ok(res, {
    order: {
      orderNo: order.orderNo,
      title: order.title,
      productType: order.productType,
      amountCents: order.amountCents,
      paymentStatus: order.paymentStatus,
      createdAt: order.createdAt,
      paidAt: order.paidAt,
    },
    blessing: blessing && {
      lampType: blessing.lampType,
      wishType: blessing.wishType,
      displayName: blessing.displayName,
      tierTitle: blessing.tierTitle,
      status: blessing.status,
      createdAt: blessing.createdAt,
      expiresAt: blessing.expiresAt,
    },
  });
});

// 埋点：记录 PV / CTA / 下单 / 支付 等事件，含 UTM 来源。带上限防刷爆。
const EVENT_TYPES = new Set(['page_view', 'click_cta', 'start_order', 'create_order_success', 'payment_success']);
const EVENT_LIMIT = 5000;
app.post('/api/events', (req, res) => {
  const type = String(req.body.type || '');
  if (!EVENT_TYPES.has(type)) return fail(res, 400, 'BAD_EVENT_TYPE', '未知事件类型');
  const utm = req.body.utm || {};
  db.events.unshift({
    type,
    page: String(req.body.page || '').slice(0, 40),
    meta: typeof req.body.meta === 'object' && req.body.meta ? req.body.meta : {},
    utmSource: String(utm.source || '').slice(0, 40),
    utmMedium: String(utm.medium || '').slice(0, 40),
    utmCampaign: String(utm.campaign || '').slice(0, 60),
    referer: String(req.headers.referer || '').slice(0, 200),
    createdAt: new Date().toISOString(),
  });
  if (db.events.length > EVENT_LIMIT) db.events.length = EVENT_LIMIT;
  db.persist('events');
  ok(res, { recorded: true });
});

// 运营自查：事件分类计数 + 按 utm_source 分组
app.get('/api/stats', (req, res) => {
  const byType = {};
  const bySource = {};
  for (const e of db.events) {
    byType[e.type] = (byType[e.type] || 0) + 1;
    const src = e.utmSource || '(direct)';
    bySource[src] = (bySource[src] || 0) + 1;
  }
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  ok(res, {
    events: db.events.length,
    byType,
    bySource,
    orders: { total: orders.length, paid: paidOrders.length },
    blessings: blessings.length,
  });
});

// ==================== 管理后台 API ====================
const ADMIN_KEY = process.env.ADMIN_KEY || 'tianyanzai2024';

function checkAdmin(req, res, next) {
  const key = String(req.query.key || req.headers['x-admin-key'] || '');
  if (key !== ADMIN_KEY) return fail(res, 401, 'UNAUTHORIZED', '管理密钥错误');
  next();
}

// 管理后台：全部订单列表
app.get('/api/admin/orders', checkAdmin, (req, res) => {
  const status = req.query.status; // pending | paid | all
  let list = orders;
  if (status === 'pending') list = orders.filter((o) => o.paymentStatus === 'pending');
  else if (status === 'paid') list = orders.filter((o) => o.paymentStatus === 'paid');
  ok(res, list.map((o) => ({
    id: o.id,
    orderNo: o.orderNo,
    productId: o.productId,
    productType: o.productType,
    title: o.title,
    amountCents: o.amountCents,
    paymentStatus: o.paymentStatus,
    payload: { wish: o.payload?.wish || '', wishType: o.payload?.wishType || '', lampType: o.payload?.lampType || '', name: publicName(o.payload?.name || '') },
    createdAt: o.createdAt,
    paidAt: o.paidAt,
  })));
});

// 管理后台：全部祈福记录
app.get('/api/admin/blessings', checkAdmin, (req, res) => {
  ok(res, blessings.map((b) => ({
    id: b.id,
    orderNo: b.orderNo,
    lampType: b.lampType,
    wishType: b.wishType,
    wish: b.wish,
    displayName: b.displayName,
    tier: b.tier,
    tierTitle: b.tierTitle,
    amountCents: b.amountCents,
    status: b.status,
    createdAt: b.createdAt,
    expiresAt: b.expiresAt,
  })));
});

// 管理后台：删除祈福记录
app.delete('/api/admin/blessings/:id', checkAdmin, (req, res) => {
  const idx = blessings.findIndex((b) => b.id === req.params.id);
  if (idx === -1) return fail(res, 404, 'NOT_FOUND', '祈福记录不存在');
  blessings.splice(idx, 1);
  db.persist('blessings');
  ok(res, { deleted: true });
});

// 管理后台：删除订单
app.delete('/api/admin/orders/:id', checkAdmin, (req, res) => {
  const idx = orders.findIndex((o) => o.id === req.params.id);
  if (idx === -1) return fail(res, 404, 'NOT_FOUND', '订单不存在');
  // 同时删除关联的祈福记录
  const orderNo = orders[idx].orderNo;
  const bIdx = blessings.findIndex((b) => b.orderNo === orderNo);
  if (bIdx !== -1) { blessings.splice(bIdx, 1); db.persist('blessings'); }
  orders.splice(idx, 1);
  db.persist('orders');
  ok(res, { deleted: true });
});

// 师父列表
app.get('/api/masters', (req, res) => {
  res.json(
    Object.values(MASTERS).map((m) => ({
      id: m.id, name: m.name, title: m.title, tagline: m.tagline, desc: m.desc,
    }))
  );
});

function parseInput(body) {
  const year = parseInt(body.year, 10);
  const month = parseInt(body.month, 10);
  const day = parseInt(body.day, 10);
  const hourBranch = String(body.hourBranch || '').trim();
  const gender = body.gender === '男' || body.gender === 1 || body.gender === '1' ? 1 : 0;
  if (!year || year < 1900 || year > 2100) throw new Error('年份需在 1900-2100 之间');
  if (!month || month < 1 || month > 12) throw new Error('月份非法');
  if (!day || day < 1 || day > 31) throw new Error('日期非法');
  return { year, month, day, hourBranch, gender };
}

// 把 SSE 头建立好，返回一个 send 函数
function openSSE(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  return (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// 流式调上游，逐块通过 send('delta') 推给前端；结束 send('done')。出错 send('error')。
async function streamChat(messages, send) {
  try {
    const upstream = await fetch(PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: MODEL, stream: true, messages }),
    });

    if (!upstream.ok || !upstream.body) {
      const txt = await upstream.text().catch(() => '');
      send('error', { message: `上游错误 ${upstream.status}: ${txt.slice(0, 200)}` });
      return;
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith('data:')) continue;
        const payload = s.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const delta = JSON.parse(payload).choices?.[0]?.delta?.content;
          if (delta) send('delta', { text: delta });
        } catch {
          /* 跳过不完整片段 */
        }
      }
    }
    send('done', {});
  } catch (e) {
    send('error', { message: '调用失败: ' + e.message });
  }
}

// 纯排盘（不调 AI）
app.post('/api/bazi', (req, res) => {
  try {
    res.json(computeBazi(parseInput(req.body)));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// 黄历（纯计算，不调 AI）
app.get('/api/huangli', (req, res) => {
  try {
    const today = new Date();
    let year = parseInt(req.query.year, 10);
    let month = parseInt(req.query.month, 10);
    let day = parseInt(req.query.day, 10);
    if (!year || !month || !day) {
      year = today.getFullYear();
      month = today.getMonth() + 1;
      day = today.getDate();
    }
    if (year < 1900 || year > 2100) throw new Error('年份需在 1900-2100 之间');
    res.json(getHuangLi({ year, month, day }));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// 求灵签：抽签（纯随机，不调 AI）
app.get('/api/lingqian/draw', (req, res) => {
  const lot = LOTS[Math.floor(Math.random() * LOTS.length)];
  res.json(lot);
});

// 八字流式解读
app.post('/api/reading', withUser, async (req, res) => {
  let bazi, master;
  try {
    bazi = computeBazi(parseInput(req.body));
    master = MASTERS[req.body.masterId];
    if (!master) throw new Error('请选择一位师父');
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (!gateFullTier(req, res, 'bazi')) return;
  const send = openSSE(res);
  send('bazi', bazi); // 先把排盘结果推给前端展示
  await streamChat(
    [
      { role: 'system', content: master.system },
      { role: 'user', content: buildUserPrompt(bazi, req.body.tier) },
    ],
    send
  );
  res.end();
});

// 解梦流式解读
app.post('/api/jiemeng', async (req, res) => {
  let master, dream;
  try {
    master = MASTERS[req.body.masterId];
    if (!master) throw new Error('请选择一位师父');
    dream = String(req.body.dream || '').trim();
    if (dream.length < 2) throw new Error('请描述一下你的梦境');
    if (dream.length > 1000) throw new Error('梦境描述请控制在 1000 字以内');
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const send = openSSE(res);
  await streamChat(
    [
      { role: 'system', content: master.system },
      { role: 'user', content: buildDreamPrompt(dream) },
    ],
    send
  );
  res.end();
});

// 求灵签流式详解
app.post('/api/lingqian/explain', async (req, res) => {
  let master, lot, question;
  try {
    master = MASTERS[req.body.masterId];
    if (!master) throw new Error('请选择一位师父');
    lot = LOTS.find((l) => l.no === parseInt(req.body.lotNo, 10));
    if (!lot) throw new Error('签号无效');
    question = String(req.body.question || '').trim().slice(0, 200);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const send = openSSE(res);
  await streamChat(
    [
      { role: 'system', content: master.system },
      { role: 'user', content: buildLotPrompt(lot, question) },
    ],
    send
  );
  res.end();
});

// 六爻占卜：起卦 + 流式解卦（一次请求完成）
app.post('/api/liuyao', withUser, async (req, res) => {
  let master, question;
  try {
    master = MASTERS[req.body.masterId];
    if (!master) throw new Error('请选择一位师父');
    question = String(req.body.question || '').trim().slice(0, 200);
    if (question.length < 2) throw new Error('请写下所占之事');
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (!gateFullTier(req, res, 'liuyao')) return;
  const cast = castHexagram();
  const send = openSSE(res);
  send('gua', cast); // 先把卦象推给前端展示
  await streamChat(
    [
      { role: 'system', content: master.system },
      { role: 'user', content: buildHexagramPrompt(cast, question, req.body.tier) },
    ],
    send
  );
  res.end();
});

// 宝宝起名：可选八字，流式给方案
app.post('/api/qiming', withUser, async (req, res) => {
  let master, surname, gender, nameLen, wish, bazi;
  try {
    master = MASTERS[req.body.masterId];
    if (!master) throw new Error('请选择一位师父');
    surname = String(req.body.surname || '').trim().slice(0, 4);
    if (!surname) throw new Error('请填写姓氏');
    gender = req.body.gender === '女' ? '女' : '男';
    nameLen = parseInt(req.body.nameLen, 10) === 2 ? 2 : 3;
    wish = String(req.body.wish || '').trim().slice(0, 60);
    // 若提供完整生辰则排盘
    const y = parseInt(req.body.year, 10);
    const mo = parseInt(req.body.month, 10);
    const d = parseInt(req.body.day, 10);
    const hb = String(req.body.hourBranch || '').trim();
    if (y && mo && d && hb) {
      bazi = computeBazi({ year: y, month: mo, day: d, hourBranch: hb, gender: gender === '男' ? 1 : 0 });
    }
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (!gateFullTier(req, res, 'qiming')) return;
  const send = openSSE(res);
  if (bazi) send('bazi', bazi);
  await streamChat(
    [
      { role: 'system', content: master.system },
      { role: 'user', content: buildNamePrompt({ surname, gender, nameLen, wish, bazi, tier: req.body.tier }) },
    ],
    send
  );
  res.end();
});

// 看手相：上传掌照，多模态流式开示
app.post('/api/shouxiang', withUser, async (req, res) => {
  let master, image, note;
  try {
    master = MASTERS[req.body.masterId];
    if (!master) throw new Error('请选择一位师父');
    image = String(req.body.image || '');
    if (!/^data:image\/(png|jpe?g|webp);base64,/.test(image)) throw new Error('请上传一张清晰的手掌照片');
    note = String(req.body.note || '').trim().slice(0, 100);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (!gateFullTier(req, res, 'shouxiang')) return;
  const send = openSSE(res);
  await streamChat(
    [
      { role: 'system', content: master.system },
      {
        role: 'user',
        content: [
          { type: 'text', text: buildPalmPrompt(note, req.body.tier) },
          { type: 'image_url', image_url: { url: image } },
        ],
      },
    ],
    send
  );
  res.end();
});

app.listen(PORT, () => {  console.log(`天衍斋 running: http://127.0.0.1:${PORT}`);
});
