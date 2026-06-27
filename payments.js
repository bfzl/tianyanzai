// 支付 Provider 抽象层
// ─────────────────────────────────────────────────────────────
// server.js 只认这三个接口，换真实渠道只改本文件 + 环境变量：
//   createPayment(order)        → { providerOrderId, qrContent, payUrl }
//   verifyNotify(headers, body) → { ok, orderNo, amountCents, providerOrderId }
//   queryStatus(order)          → { paid }
//
// PAY_PROVIDER 环境变量切换：
//   mock（默认）   本地模拟收银台，由 /api/payments/mock-pay 触发回调
//   aggregate      聚合支付（虎皮椒类）占位实现，留配置位，默认不启用
// ─────────────────────────────────────────────────────────────

const crypto = require('crypto');

const PROVIDER = process.env.PAY_PROVIDER || 'mock';

// 聚合支付配置（真接入时通过环境变量注入；本地为空）
const AGG = {
  appid: process.env.PAY_APPID || '',
  appsecret: process.env.PAY_APPSECRET || '',
  apiUrl: process.env.PAY_API_URL || 'https://api.xunhupay.com/payment/do.html',
  notifyUrl: process.env.PAY_NOTIFY_URL || '', // 公网回调地址，如 https://www.tianyanzai.com/api/payments/notify
  returnUrl: process.env.PAY_RETURN_URL || '',
};

// ───────────────── mock provider ─────────────────
// 不产生真实收款。qrContent 写一个本地可识别的字符串；
// 实际"支付成功"由 /api/payments/mock-pay 主动触发 notify。
const mockProvider = {
  name: 'mock',
  async createPayment(order) {
    return {
      providerOrderId: 'MOCK-' + order.orderNo,
      qrContent: `tianyanzai://mock-pay?orderNo=${order.orderNo}&fee=${order.amountCents}`,
      payUrl: '',
    };
  },
  // mock 模式下 notify 由 mock-pay 内部构造，验签恒通过
  verifyNotify(headers, body) {
    const orderNo = String(body.orderNo || '');
    const amountCents = Number(body.amountCents);
    if (!orderNo || !Number.isFinite(amountCents)) return { ok: false };
    return { ok: true, orderNo, amountCents, providerOrderId: 'MOCK-' + orderNo };
  },
  async queryStatus() {
    // mock 无主动查单能力，付款状态以本地订单为准
    return { paid: false };
  },
};

// ───────────────── aggregate provider（占位，未启用）─────────────────
// 以虎皮椒（xunhupay）协议为模板：MD5 签名，参数按字典序拼接 + appsecret。
// 真接入前需填 PAY_APPID / PAY_APPSECRET / PAY_NOTIFY_URL。
function aggSign(params, secret) {
  const keys = Object.keys(params).filter((k) => k !== 'hash' && params[k] !== '' && params[k] != null).sort();
  const str = keys.map((k) => `${k}=${params[k]}`).join('&') + secret;
  return crypto.createHash('md5').update(str, 'utf8').digest('hex');
}

const aggregateProvider = {
  name: 'aggregate',
  configured() {
    return Boolean(AGG.appid && AGG.appsecret && AGG.notifyUrl);
  },
  async createPayment(order) {
    if (!this.configured()) {
      throw new Error('聚合支付未配置：需设置 PAY_APPID / PAY_APPSECRET / PAY_NOTIFY_URL');
    }
    // 真接入时在此 POST AGG.apiUrl，拿回 url / url_qrcode。以下为参数模板：
    const params = {
      version: '1.1',
      appid: AGG.appid,
      trade_order_id: order.orderNo,
      total_fee: (order.amountCents / 100).toFixed(2),
      title: order.title,
      time: Math.floor(Date.now() / 1000),
      notify_url: AGG.notifyUrl,
      return_url: AGG.returnUrl,
      nonce_str: crypto.randomBytes(8).toString('hex'),
      type: 'WAP',
    };
    params.hash = aggSign(params, AGG.appsecret);
    // const resp = await fetch(AGG.apiUrl, { method:'POST', body: new URLSearchParams(params) });
    // const data = await resp.json(); return { providerOrderId: data.oid, qrContent: data.url_qrcode, payUrl: data.url };
    throw new Error('aggregate.createPayment 待真渠道联调实现');
  },
  verifyNotify(headers, body) {
    if (!AGG.appsecret) return { ok: false };
    const recv = String(body.hash || '');
    const calc = aggSign(body, AGG.appsecret);
    if (!recv || recv !== calc) return { ok: false };
    return {
      ok: true,
      orderNo: String(body.trade_order_id || ''),
      amountCents: Math.round(Number(body.total_fee || 0) * 100),
      providerOrderId: String(body.transaction_id || body.open_order_id || ''),
    };
  },
  async queryStatus() {
    return { paid: false };
  },
};

const PROVIDERS = { mock: mockProvider, aggregate: aggregateProvider };
const active = PROVIDERS[PROVIDER] || mockProvider;

module.exports = {
  providerName: active.name,
  isMock: active.name === 'mock',
  createPayment: (order) => active.createPayment(order),
  verifyNotify: (headers, body) => active.verifyNotify(headers, body),
  queryStatus: (order) => active.queryStatus(order),
};
