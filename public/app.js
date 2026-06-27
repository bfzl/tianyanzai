const HOURS = [
  ['子', '子时 (23:00-01:00)'], ['丑', '丑时 (01:00-03:00)'], ['寅', '寅时 (03:00-05:00)'],
  ['卯', '卯时 (05:00-07:00)'], ['辰', '辰时 (07:00-09:00)'], ['巳', '巳时 (09:00-11:00)'],
  ['午', '午时 (11:00-13:00)'], ['未', '未时 (13:00-15:00)'], ['申', '申时 (15:00-17:00)'],
  ['酉', '酉时 (17:00-19:00)'], ['戌', '戌时 (19:00-21:00)'], ['亥', '亥时 (21:00-23:00)'],
];
const MASTER_AVATARS = { huiming: 'm_elder', mingxin: 'm_monk', xuanzhen: 'm_taoist' };
const MERIT_KEY = 'tianyanzai_merit';
let qifuReady = false;

// —— 会员状态（服务端为准，localStorage 作离线回退）——
let USER = null;
// 全局 fetch 包装：所有 /api/ 请求自动带上访客 token
(function patchFetch() {
  const _fetch = window.fetch.bind(window);
  window.fetch = (url, opts = {}) => {
    if (typeof url === 'string' && url.startsWith('/api/')) {
      opts.headers = { ...(opts.headers || {}), 'X-Visitor-Token': getVisitorToken() };
    }
    return _fetch(url, opts);
  };
})();

function getMerit() { return USER ? (USER.merit || 0) : parseFloat(localStorage.getItem(MERIT_KEY) || '0'); }
function addMerit(amt) {
  const v = +amt || 0;
  const next = +((getMerit() + v).toFixed(1));
  localStorage.setItem(MERIT_KEY, String(next));
  if (USER) USER.merit = next;
  // 同步到服务端（失败不影响本地）
  fetch('/api/user/merit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ add: v }) })
    .then((r) => r.json()).then((j) => { if (j && j.success && USER) USER.merit = j.data.merit; }).catch(() => {});
}

// 启动：识别/注册用户，并把本地历史与功德值迁移到服务端
async function initUser() {
  try {
    const localHistory = loadHistory();
    const localMerit = parseFloat(localStorage.getItem(MERIT_KEY) || '0');
    const r = await fetch('/api/user/init', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localMerit, localHistory }),
    });
    const j = await r.json();
    if (j && j.success) { USER = j.data; localStorage.setItem(MERIT_KEY, String(USER.merit || 0)); }
  } catch { /* 离线则用 localStorage 回退 */ }
}

// 每个容器各自记录选中的师父 id
const selectedMasters = {};

// ---------- 统一导航 ----------
const GATES = [
  { page: 'qifu', ic: 'lotus', nm: '为家人祈福', tag: '镇宅祈福', desc: '点一盏灯，挂家人姓名。随喜供灯，心愿长明。' },
  { page: 'huangli', ic: 'calendar', nm: '今日黄历', tag: '每日打卡', desc: '干支宜忌、神煞冲煞、十二时辰一目了然。' },
  { page: 'jiemeng', ic: 'moon', nm: '周公解梦', tag: '新增', desc: '百梦皆有意，古今相参证，直看吉凶。', new: true },
  { page: 'lingqian', ic: 'lots', nm: '关帝灵签', tag: '传统签谱', desc: '心诚则灵，一签一事，传统签诗参考解读。' },
  { page: 'bazi', ic: 'taiji', nm: '八字精批', tag: '传家技艺', desc: '立春节气真排盘，看命格根骨与气运起伏。' },
  { page: 'liuyao', ic: 'coin', nm: '六爻占卜', tag: '周易卦例', desc: '心起一念，三铜起卦，观爻象之变。' },
  { page: 'qiming', ic: 'brush', nm: '宝宝起名', tag: '传家', desc: '结合八字喜忌、音韵笔画、典故诗词。' },
  { page: 'chanzuo', ic: 'meditate', nm: '静心禅坐', tag: '新增', desc: '钟磬古乐、佛号梵音，日日一坐。', new: true },
  { page: 'shouxiang', ic: 'palm', nm: '手相图解', tag: '图解', desc: '上传清晰掌心照，依传统手相学逐线开示。' },
];

const PAGE_TITLES = {
  bazi: '八字精批', huangli: '老黄历', jiemeng: '周公解梦', lingqian: '关帝灵签',
  liuyao: '六爻占卜', qiming: '宝宝起名', chanzuo: '静心禅坐', qifu: '点灯祈福', wode: '我的', home: '首页',
};

function goToPage(page) {
  if (!page) return;
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  const el = document.getElementById('page-' + page);
  if (!el) return;
  el.classList.add('active');
  document.querySelectorAll('.bottomnav a').forEach((a) =>
    a.classList.toggle('active', a.dataset.page === page)
  );
  document.querySelectorAll('.topnav a').forEach((a) =>
    a.classList.toggle('on', a.dataset.page === page)
  );
  window.scrollTo(0, 0);
  if (page === 'huangli') ensureHuangLi();
  if (page === 'qifu') ensureQiFu();
  if (page === 'wode') renderWode();
  if (page === 'chanzuo') czStop();
  if (page === 'home') { renderDaily(); renderShareStat(); }
  track('page_view', page);
}

function bindPageLinks(root) {
  root.querySelectorAll('[data-page]').forEach((el) => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      goToPage(el.dataset.page);
    });
  });
}
bindPageLinks(document);

// 九大善门卡片
const SVG = window.PUTI_SVG || { icon: () => '', logo: () => '', lamp: () => '', censer: () => '' };
document.getElementById('gate-grid').innerHTML = GATES.map(
  (g) => `<div class="gate-card${g.soon ? ' soon' : ''}" data-page="${g.page}">
    <div class="g-top"><span class="g-ic">${SVG.icon(g.ic)}</span><span class="g-tag${g.new ? ' new' : ''}">${g.tag}</span></div>
    <div class="g-nm">${g.nm}</div>
    <div class="g-desc">${g.desc}</div>
  </div>`
).join('');
bindPageLinks(document.getElementById('gate-grid'));

// 注入品牌 logo + 所有 [data-ic] SVG 图标
function injectIcons(root) {
  (root || document).querySelectorAll('[data-ic]').forEach((el) => {
    if (el.dataset.icDone) return;
    el.innerHTML = SVG.icon(el.dataset.ic);
    el.dataset.icDone = '1';
  });
}
(function injectChromeSVG() {
  const bl = document.getElementById('brand-logo');
  if (bl) bl.innerHTML = SVG.logo();
  injectIcons(document);
  const mb = document.getElementById('music-btn');
  if (mb) mb.innerHTML = SVG.icon('music');
  const cs = document.getElementById('censer-stage');
  if (cs) cs.innerHTML = SVG.censer('home');
})();

// 飘升香火粒子
(function makeEmbers() {
  const box = document.getElementById('embers');
  if (!box) return;
  for (let i = 0; i < 14; i++) {
    const e = document.createElement('span');
    e.className = 'ember';
    e.style.left = (5 + i * 6.6) + '%';
    e.style.animationDuration = (7 + (i % 5) * 2) + 's';
    e.style.animationDelay = (i * 0.9) + 's';
    box.appendChild(e);
  }
})();

// 顶部禅修音乐与 PWA 安装
let ambientAudio = null;
let musicOn = false;
function getAmbientAudio() {
  if (ambientAudio) return ambientAudio;
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const gain = audioCtx.createGain();
  gain.gain.value = 0.035;
  gain.connect(audioCtx.destination);
  const oscillators = [136.1, 204.15, 272.2].map((freq) => {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(gain);
    osc.start();
    return osc;
  });
  ambientAudio = { audioCtx, gain, oscillators };
  return ambientAudio;
}
function setMusic(on) {
  const btn = document.getElementById('music-btn');
  if (!btn) return;
  musicOn = on;
  if (on) {
    const audio = getAmbientAudio();
    audio.audioCtx.resume();
    audio.gain.gain.setTargetAtTime(0.035, audio.audioCtx.currentTime, 0.5);
    btn.classList.add('on');
    btn.textContent = '🔔';
    toast('禅修音乐已开启');
  } else {
    if (ambientAudio) ambientAudio.gain.gain.setTargetAtTime(0, ambientAudio.audioCtx.currentTime, 0.25);
    btn.classList.remove('on');
    btn.textContent = '🎵';
    toast('禅修音乐已关闭');
  }
}
const musicBtn = document.getElementById('music-btn');
if (musicBtn) musicBtn.addEventListener('click', () => setMusic(!musicOn));

let deferredInstallPrompt = null;
const installBtn = document.getElementById('install-btn');
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (installBtn) installBtn.hidden = false;
});
if (installBtn) installBtn.addEventListener('click', async () => {
  if (!deferredInstallPrompt) {
    toast('浏览器菜单中可选择“添加到桌面”');
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice.catch(() => null);
  deferredInstallPrompt = null;
  installBtn.hidden = true;
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// ========== 分享裂变 ==========
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
function getRefCode() {
  let c = localStorage.getItem('tianyanzai_ref');
  if (!c) { c = 'PT' + Math.floor(100000 + Math.random() * 899999); localStorage.setItem('tianyanzai_ref', c); }
  return c;
}
function shareLink() { return `${location.origin}/?ref=${getRefCode()}`; }
function getCredits() { return parseInt(localStorage.getItem('tianyanzai_credits') || '0', 10); }
function addCredits(n) { localStorage.setItem('tianyanzai_credits', String(Math.max(0, getCredits() + n))); }
function getInvited() { return parseInt(localStorage.getItem('tianyanzai_invited') || '0', 10); }

// ================= 埋点与 UTM =================
// 进站解析 utm_*（小红书链接带 ?utm_source=xiaohongshu），存下来随每个事件上报。
// 必须在 welcomeReferral 清掉 query 之前执行。
const UTM_KEY = 'tianyanzai_utm';
(function captureUtm() {
  const q = new URLSearchParams(location.search);
  const source = q.get('utm_source');
  if (!source) return; // 非投放入口（如直链/分享）不覆盖既有归因
  const utm = { source, medium: q.get('utm_medium') || '', campaign: q.get('utm_campaign') || '' };
  try { localStorage.setItem(UTM_KEY, JSON.stringify(utm)); } catch {}
})();
function getUtm() {
  try { return JSON.parse(localStorage.getItem(UTM_KEY) || '{}'); } catch { return {}; }
}
// 轻量上报：sendBeacon 优先（不阻塞、页面卸载也能发），回退 fetch keepalive。失败静默。
function track(type, page, meta) {
  const payload = JSON.stringify({ type, page: page || '', meta: meta || {}, utm: getUtm() });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/events', new Blob([payload], { type: 'application/json' }));
      return;
    }
  } catch {}
  try { fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }); } catch {}
}

// 新人落地：带 ?ref= 进来赠 1 次免费精批
(function welcomeReferral() {
  const ref = new URLSearchParams(location.search).get('ref');
  if (!ref) return;
  if (ref !== getRefCode() && !localStorage.getItem('tianyanzai_welcomed')) {
    localStorage.setItem('tianyanzai_welcomed', ref);
    addCredits(1);
    setTimeout(() => toast('好友邀你同修，已赠 1 次免费精批 🎁'), 800);
  }
  history.replaceState(null, '', location.pathname); // 清掉 ref 参数
})();

// 分享：每成功分享一次，记一次邀请并奖励（每日上限 3，避免刷）
function grantShareReward() {
  const today = todayStr();
  let s;
  try { s = JSON.parse(localStorage.getItem('tianyanzai_sharelog') || 'null'); } catch { s = null; }
  if (!s || s.date !== today) s = { date: today, count: 0 };
  if (s.count >= 3) { toast('今日分享奖励已领满，明日再来 🙏'); return; }
  s.count++;
  localStorage.setItem('tianyanzai_sharelog', JSON.stringify(s));
  addCredits(1);
  addMerit(10);
  localStorage.setItem('tianyanzai_invited', String(getInvited() + 1));
  toast('感谢分享善缘 🪷 功德 +10，并得 1 次免费精批');
  renderShareStat();
}

const shareMask = document.getElementById('share-mask');
function openShare(opts) {
  opts = opts || {};
  document.getElementById('share-title').textContent = opts.title || '天衍斋';
  document.getElementById('share-sub').textContent = opts.sub || '把这份心安，传给你挂念的人';
  document.getElementById('share-link').textContent = shareLink();
  shareMask.classList.add('show');
}
function closeShare() { shareMask.classList.remove('show'); }
document.getElementById('share-close').addEventListener('click', closeShare);
shareMask.addEventListener('click', (e) => { if (e.target === shareMask) closeShare(); });

document.querySelectorAll('.share-ch').forEach((b) => {
  b.addEventListener('click', async () => {
    const ch = b.dataset.ch;
    const link = shareLink();
    if (ch === 'copy') {
      try { await navigator.clipboard.writeText(link); toast('链接已复制，去粘贴给好友吧'); }
      catch { toast('复制失败，请手动复制链接'); }
    } else if (navigator.share) {
      try { await navigator.share({ title: '天衍斋 · 在线祈福命理', text: '我在天衍斋问道，邀你同修', url: link }); }
      catch { /* 用户取消 */ return; }
    } else {
      try { await navigator.clipboard.writeText(link); } catch {}
      toast('链接已复制，去' + (ch === 'wx' ? '微信' : ch === 'pyq' ? '朋友圈' : '抖音') + '分享吧');
    }
    grantShareReward();
    closeShare();
  });
});

function renderShareStat() {
  const box = document.getElementById('share-stat');
  if (box) box.innerHTML =
    `<div class="ss"><div class="n">${getInvited()}</div><div class="l">已邀同修</div></div>` +
    `<div class="ss"><div class="n">${getCredits()}</div><div class="l">免费精批次数</div></div>` +
    `<div class="ss"><div class="n">${getMerit()}</div><div class="l">功德值</div></div>`;
}
// 浮动分享按钮
const fab = document.getElementById('share-fab');
if (fab) fab.addEventListener('click', () => openShare({}));
const shareHomeBtn = document.getElementById('share-home-btn');
if (shareHomeBtn) shareHomeBtn.addEventListener('click', () => openShare({}));
renderShareStat();

// 解读后挂分享按钮
function mountShareResult(afterEl, title) {
  if (afterEl.parentNode.querySelector('.share-result')) return;
  const sr = document.createElement('div');
  sr.className = 'share-result';
  sr.innerHTML = `<span class="sr-btn">🪷 分享这次开示 · 邀友得免费精批</span>`;
  afterEl.insertAdjacentElement('afterend', sr);
  sr.querySelector('.sr-btn').addEventListener('click', () => openShare({ title: title || '分享开示', sub: '把这份开示分享给挂念的人' }));
}

// 在线上香
let incenseCount = 0;
document.getElementById('incense-btn').addEventListener('click', () => {
  const smoke = document.getElementById('incense-smoke');
  for (let i = 0; i < 6; i++) {
    const p = document.createElement('div');
    p.className = 'smoke-p';
    p.style.left = (Math.random() * 8 - 4) + 'px';
    p.style.animationDelay = (i * 0.18) + 's';
    smoke.appendChild(p);
    setTimeout(() => p.remove(), 3200);
  }
  incenseCount++;
  document.getElementById('incense-tip').textContent =
    ['香烟袅袅，心愿上达 🙏', '一炷清香，福生无量', '诚心所至，自有感应', '心香一瓣，菩提自在'][incenseCount % 4];
});


// ---------- 填充下拉 ----------
function fillSelect(el, items, selected) {
  el.innerHTML = items
    .map(([v, label]) => `<option value="${v}"${v == selected ? ' selected' : ''}>${label}</option>`)
    .join('');
}
const nowY = 1995;
fillSelect(document.getElementById('sel-year'),
  Array.from({ length: 2025 - 1940 + 1 }, (_, i) => { const y = 2025 - i; return [y, y + '年']; }), nowY);
fillSelect(document.getElementById('sel-month'),
  Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + '月']), 1);
fillSelect(document.getElementById('sel-day'),
  Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '日']), 1);
fillSelect(document.getElementById('sel-hour'), HOURS, '子');

// ---------- 师父卡片（通用，可用于多个容器） ----------
let mastersCache = null;
async function loadMasters() {
  mastersCache = mastersCache || (await fetch('/api/masters').then((r) => r.json()));
  return mastersCache;
}
async function renderMasterCards(containerId) {
  const masters = await loadMasters();
  const box = document.getElementById(containerId);
  box.innerHTML = masters
    .map(
      (m) => `<div class="master-card" data-id="${m.id}">
        <div class="avatar">${SVG.icon(MASTER_AVATARS[m.id] || 'meditate')}</div>
        <div class="m-name">${m.name}</div>
        <div class="m-title">${m.title}</div>
        <div class="m-tag">${m.tagline}</div>
        <div class="m-desc">${m.desc}</div>
      </div>`
    )
    .join('');
  box.querySelectorAll('.master-card').forEach((card) => {
    card.addEventListener('click', () => {
      box.querySelectorAll('.master-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedMasters[containerId] = card.dataset.id;
    });
  });
  const first = box.querySelector('.master-card');
  if (first) { first.classList.add('selected'); selectedMasters[containerId] = first.dataset.id; }
}
renderMasterCards('masters');
renderMasterCards('masters-jm');

// ---------- 通用 SSE 消费器 ----------
async function consumeSSE(resp, onEvent) {
  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split('\n\n');
    buf = parts.pop();
    for (const part of parts) {
      const ev = /event: (.+)/.exec(part);
      const dm = /data: (.+)/s.exec(part);
      if (!ev || !dm) continue;
      onEvent(ev[1].trim(), JSON.parse(dm[1]));
    }
  }
}

// ========== 商业化基础设施 ==========
const PRICES = {
  bazi: { price: 39.9, old: 99, title: '完整八字精批', items: ['命局格局 · 日主旺衰 · 五行喜忌', '事业财运 · 感情婚姻 · 健康详批', '近年流年大运逐年要点与开示'] },
  shouxiang: { price: 29.9, old: 68, title: '完整手相精解', items: ['三大主线逐线详解', '掌丘掌形 · 事业婚姻纹', '性格健康财运感情综合开示'] },
  liuyao: { price: 19.9, old: 49, title: '完整六爻断卦', items: ['卦象总断 · 吉凶详解', '动爻变卦 · 应期推断', '针对所问的趋避方略'] },
  qiming: { price: 49.9, old: 128, title: '完整起名方案', items: ['4-5 个精选嘉名', '字义典故 · 音韵笔画', '结合八字喜用逐名详解'] },
};

function getVisitorToken() {
  let token = localStorage.getItem('tianyanzai_visitor_token');
  if (!token) {
    token = 'VIS' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8).toUpperCase();
    localStorage.setItem('tianyanzai_visitor_token', token);
  }
  return token;
}
async function apiJson(url, options) {
  const resp = await fetch(url, options);
  const json = await resp.json().catch(() => null);
  if (!resp.ok || !json || json.success === false) {
    throw new Error(json?.error?.message || json?.error || '请求失败');
  }
  return json.data;
}

// ———— 真支付流：建单 → /payments/create 拿二维码 → 轮询 /payments/status ————
const payMask = document.getElementById('pay-mask');
let payResolve = null;
let payPollTimer = null;
let payOrderNo = null;
let payIsMock = false;

// 极简二维码绘制（不引第三方库）：把内容哈希成点阵，仅作"可扫"视觉占位。
// 真实聚合支付应改用 payUrl 生成标准二维码；本地 mock 无需真正可扫。
function renderFakeQR(text) {
  const box = document.getElementById('pay-qr');
  const N = 25, cell = 6;
  let h = 0; const seeds = [];
  for (let i = 0; i < text.length; i++) { h = (h * 31 + text.charCodeAt(i)) >>> 0; }
  for (let i = 0; i < N * N; i++) { h = (h * 1103515245 + 12345) >>> 0; seeds.push((h >>> 16) & 1); }
  let rects = '';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const finder = (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
    const on = finder ? ((x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4)) ? 1 : 0) : seeds[y * N + x];
    if (on) rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}"/>`;
  }
  box.innerHTML = `<svg width="${N * cell}" height="${N * cell}" viewBox="0 0 ${N * cell} ${N * cell}" fill="#2c2c2c">${rects}</svg>`;
}

// 发起支付并等待结果。返回 Promise<boolean>（是否支付成功）
function payOrder(order, { title, desc } = {}) {
  document.getElementById('pay-title').textContent = title || order.title || '确认支付';
  document.getElementById('pay-desc').textContent = desc || `订单号 ${order.orderNo}`;
  document.getElementById('pay-amount').textContent = '¥' + (order.amountCents / 100).toFixed(2);
  document.getElementById('pay-status').textContent = '正在生成支付二维码…';
  document.getElementById('pay-qr').innerHTML = '<span>· · ·</span>';
  payMask.classList.add('show');
  payOrderNo = order.orderNo;

  return new Promise(async (resolve) => {
    payResolve = resolve;
    let create;
    try {
      create = await apiJson('/api/payments/create', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNo: order.orderNo }),
      });
    } catch (e) {
      document.getElementById('pay-status').textContent = '发起支付失败：' + e.message;
      return;
    }
    if (create.paid) { closePay(true); return; }
    payIsMock = !!create.isMock;
    renderFakeQR(create.qrContent || create.payUrl || order.orderNo);
    const goBtn = document.getElementById('pay-go');
    const mockEl = document.getElementById('pay-mock');
    if (payIsMock) {
      mockEl.style.display = '';
      mockEl.textContent = '演示环境 · 点「我已支付」模拟扫码付款，不会真实扣款';
      goBtn.textContent = '我已支付（模拟）';
      document.getElementById('pay-status').textContent = '扫码或点下方按钮完成支付';
    } else {
      mockEl.style.display = 'none';
      goBtn.textContent = '我已支付，刷新状态';
      document.getElementById('pay-status').textContent = '请使用微信 / 支付宝扫码支付';
    }
    // 轮询订单状态
    payPollTimer = setInterval(async () => {
      try {
        const st = await apiJson('/api/payments/status?orderNo=' + encodeURIComponent(order.orderNo));
        if (st.paid) closePay(true);
      } catch { /* 忽略单次失败 */ }
    }, 1500);
  });
}

function stopPoll() { if (payPollTimer) { clearInterval(payPollTimer); payPollTimer = null; } }

function closePay(paid) {
  stopPoll();
  payMask.classList.remove('show');
  const r = payResolve; payResolve = null; payOrderNo = null;
  if (r) r(paid);
}

// 「我已支付」：mock 模式触发模拟付款；真实模式手动刷新一次状态
document.getElementById('pay-go').addEventListener('click', async () => {
  if (!payOrderNo) return;
  if (payIsMock) {
    try {
      await apiJson('/api/payments/mock-pay', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNo: payOrderNo }),
      });
      closePay(true);
    } catch (e) { document.getElementById('pay-status').textContent = '模拟支付失败：' + e.message; }
  } else {
    try {
      const st = await apiJson('/api/payments/status?orderNo=' + encodeURIComponent(payOrderNo));
      if (st.paid) closePay(true);
      else document.getElementById('pay-status').textContent = '尚未收到支付，请扫码完成后再点此刷新';
    } catch { /* ignore */ }
  }
});
document.getElementById('pay-cancel').addEventListener('click', () => closePay(false));
payMask.addEventListener('click', (e) => { if (e.target === payMask) closePay(false); });

// 统一下单+支付：建单→（免费直接完成 / 付费走 payOrder）。返回 settle 结果或 null（取消/失败）
async function buyProduct({ productId, amountCents, payload, title, desc }) {
  const body = { productId, payload: payload || {} };
  if (amountCents != null) body.amountCents = amountCents;
  const orderData = await apiJson('/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (orderData.order.paymentStatus === 'paid') return orderData; // 免费即成交
  const paid = await payOrder(orderData.order, { title, desc });
  if (!paid) return null;
  return orderData; // 已付；blessing/解锁由服务端结算，前端按需重新拉取
}

// 通用流式：把解读流进 el，特殊事件回调 onSpecial；返回完整文本
async function streamInto(endpoint, body, el, onSpecial) {
  el.innerHTML = '<span class="cursor">&nbsp;</span>';
  const resp = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const e = await resp.json().catch(() => ({ error: '请求失败' }));
    throw new Error(e.error || '请求失败');
  }
  let text = '';
  await consumeSSE(resp, (event, data) => {
    if (event === 'delta') {
      text += data.text;
      el.innerHTML = escapeHtml(text) + '<span class="cursor">&nbsp;</span>';
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (event === 'error') {
      el.innerHTML = escapeHtml(text) + `<div class="err">⚠ ${data.message}</div>`;
    } else if (event === 'done') {
      el.innerHTML = escapeHtml(text);
    } else if (onSpecial) {
      onSpecial(event, data);
    }
  });
  return text;
}

// 付费墙 key → 后端商品 id / feature
const UNLOCK_PRODUCT = {
  bazi: { productId: 'bazi_unlock', feature: 'bazi' },
  shouxiang: { productId: 'palm_unlock', feature: 'shouxiang' },
  liuyao: { productId: 'liuyao_unlock', feature: 'liuyao' },
  qiming: { productId: 'naming_unlock', feature: 'qiming' },
};

// 在解读后挂付费墙；解锁后用 tier:full 重新流式覆盖
function mountPaywall(afterEl, { key, endpoint, fullBody, el, onSpecial, histType, histSummary }) {
  const cfg = PRICES[key];
  const prod = UNLOCK_PRODUCT[key];
  const credits = getCredits();
  const pw = document.createElement('div');
  pw.className = 'paywall';
  pw.innerHTML = `
    <div class="pw-fade"></div>
    <div class="pw-body">
      <div class="pw-lock">🔒</div>
      <div class="pw-title">${cfg.title} · 完整版</div>
      <div class="pw-sub">以上为免费概览，更深的天机藏在完整精批里：</div>
      <ul class="pw-list">${cfg.items.map((i) => `<li>${i}</li>`).join('')}</ul>
      <button class="pw-unlock"><span class="pw-price">解锁完整精批 ¥${cfg.price}</span><span class="pw-old">¥${cfg.old}</span></button>
      ${credits > 0 ? `<button class="pw-free">用免费次数解锁（剩 ${credits} 次）</button>` : `<div class="pw-note" style="margin-top:10px">邀好友同修可得免费精批次数 →</div>`}
      <div class="pw-note">一次解锁，永久保存于「我的」</div>
    </div>`;
  afterEl.insertAdjacentElement('afterend', pw);

  const doUnlock = async () => {
    pw.remove();
    try {
      const full = await streamInto(endpoint, { ...fullBody, tier: 'full' }, el, onSpecial);
      addHistory(histType, histSummary, full);
      mountReward(el);
      mountShareResult(el, histType + '开示');
    } catch (e) {
      el.innerHTML += `<div class="err">⚠ ${e.message}</div>`;
    }
  };

  pw.querySelector('.pw-unlock').addEventListener('click', async () => {
    try {
      const result = await buyProduct({ productId: prod.productId, title: cfg.title, desc: '解锁后即可查看完整精批' });
      if (result) doUnlock();
    } catch (e) { toast('下单失败：' + e.message); }
  });
  const freeBtn = pw.querySelector('.pw-free');
  if (freeBtn) freeBtn.addEventListener('click', async () => {
    try {
      await apiJson('/api/user/redeem', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feature: prod.feature }),
      });
      addCredits(-1);
      toast('已用 1 次免费精批 · 剩 ' + getCredits() + ' 次');
      doUnlock();
    } catch (e) { toast('解锁失败：' + e.message); }
  });
  return pw;
}

// 打赏师父
function mountReward(afterEl) {
  if (afterEl.parentNode.querySelector('.reward')) return;
  const rw = document.createElement('div');
  rw.className = 'reward';
  rw.innerHTML = `<div class="rw-q">这次开示对你有帮助吗？添一份香油钱谢师父 🙏</div>
    <div class="rw-btns">
      <span class="rw-btn" data-c="660">¥6.6</span>
      <span class="rw-btn" data-c="880">¥8.8</span>
      <span class="rw-btn" data-c="1880">¥18.8</span>
      <span class="rw-btn" data-c="6600">¥66</span>
    </div>`;
  afterEl.insertAdjacentElement('afterend', rw);
  rw.querySelectorAll('.rw-btn').forEach((b) => {
    b.addEventListener('click', async () => {
      const cents = parseInt(b.dataset.c, 10);
      const yuan = (cents / 100).toFixed(1).replace(/\.0$/, '');
      try {
        const result = await buyProduct({ productId: 'reward', amountCents: cents, title: '打赏师父', desc: '一份心意，师父领受' });
        if (result) { addMerit(cents / 100); rw.querySelector('.rw-btns').outerHTML = '<div class="rw-done">🙏 香油已奉，福生无量　功德 +' + yuan + '</div>'; }
      } catch (e) { toast('打赏失败：' + e.message); }
    });
  });
}


// ---------- 渲染命盘 ----------
function renderBoard(b) {
  document.getElementById('board-meta').textContent =
    `${b.input.gender}命　公历 ${b.input.year}-${b.input.month}-${b.input.day} ${b.input.hourBranch}时　农历 ${b.lunarDate}　日主 ${b.dayMaster}（${b.dayMasterWuXing}）`;

  const cols = ['year', 'month', 'day', 'time'];
  const p = b.pillars;
  const rows = [
    ['天干十神', cols.map((c) => p[c].shiShenGan)],
    ['干支', cols.map((c) => `<span class="ganzhi-text">${p[c].ganZhi}</span>`), 'ganzhi'],
    ['藏干', cols.map((c) => p[c].hideGan.join(' '))],
    ['支中十神', cols.map((c) => p[c].shiShenZhi.join(' '))],
    ['纳音', cols.map((c) => p[c].naYin)],
  ];
  document.getElementById('pillars-body').innerHTML = rows
    .map(([label, vals, cls]) =>
      `<tr><td class="row-label">${label}</td>${vals
        .map((v) => `<td class="${cls || ''}">${v}</td>`)
        .join('')}</tr>`
    )
    .join('');

  const wx = b.wuXingCount;
  document.getElementById('wuxing').innerHTML = Object.entries(wx)
    .map(([k, v]) => `<span class="wx-item wx-${k}">${k} ${v}</span>`)
    .join('');

  document.getElementById('dayun').innerHTML =
    `<b>大运</b>（${b.yun.startYear}年${b.yun.startMonth}月起运）　` +
    b.yun.daYun.map((d) => `<span class="du">${d.startAge}岁 ${d.ganZhi}</span>`).join('');
}

// ---------- 提交 ----------
const form = document.getElementById('bazi-form');
const btn = document.getElementById('submit-btn');
const readingEl = document.getElementById('reading');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const selectedMaster = selectedMasters['masters'];
  if (!selectedMaster) { alert('请先选择一位师父'); return; }

  const fd = new FormData(form);
  const body = {
    year: fd.get('year'), month: fd.get('month'), day: fd.get('day'),
    hourBranch: fd.get('hourBranch'), gender: fd.get('gender'), masterId: selectedMaster,
  };

  btn.disabled = true;
  btn.textContent = '师父掐指推算中…';
  document.getElementById('result').classList.remove('hidden');
  cleanupExtras(readingEl);
  const masterName = document.querySelector('#masters .master-card.selected .m-name').textContent;
  document.getElementById('reading-master').textContent = masterName;
  document.getElementById('result').scrollIntoView({ behavior: 'smooth' });

  try {
    await streamInto('/api/reading', { ...body, tier: 'preview' }, readingEl, (ev, data) => {
      if (ev === 'bazi') renderBoard(data);
    });
    mountPaywall(readingEl, {
      key: 'bazi', endpoint: '/api/reading', fullBody: body, el: readingEl,
      onSpecial: (ev, data) => { if (ev === 'bazi') renderBoard(data); },
      histType: '八字', histSummary: `${body.year}年${body.month}月${body.day}日 ${body.hourBranch}时 · ${body.gender}`,
    });
  } catch (err) {
    readingEl.innerHTML = `<div class="err">⚠ ${err.message}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = '请师父排盘';
  }
});

// 清掉解读框后面挂的付费墙/打赏（重新生成时）
function cleanupExtras(el) {
  let n = el.nextElementSibling;
  while (n && (n.classList.contains('paywall') || n.classList.contains('reward'))) {
    const next = n.nextElementSibling; n.remove(); n = next;
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

// ================= 黄历 =================
const hlDate = document.getElementById('hl-date');
const hlBox = document.getElementById('huangli');

function pad(n) { return String(n).padStart(2, '0'); }

async function loadHuangLi(y, m, d) {
  hlBox.innerHTML = '<div style="text-align:center;color:#6b5d4d;padding:40px">翻黄历中…</div>';
  try {
    const h = await fetch(`/api/huangli?year=${y}&month=${m}&day=${d}`).then((r) => r.json());
    if (h.error) throw new Error(h.error);
    renderHuangLi(h);
  } catch (e) {
    hlBox.innerHTML = `<div class="err" style="text-align:center;padding:40px">⚠ ${e.message}</div>`;
  }
}

function renderHuangLi(h) {
  const yiItems = h.yi.length ? h.yi.map((x) => `<span>${x}</span>`).join('') : '<span>诸事不宜</span>';
  const jiItems = h.ji.length ? h.ji.map((x) => `<span>${x}</span>`).join('') : '<span>百无禁忌</span>';
  const cell = (k, v) => `<div class="hl-cell"><div class="k">${k}</div><div class="v">${v}</div></div>`;

  hlBox.innerHTML = `
    <div class="hl-top">
      <div class="hl-solar">${h.solar.year}年${h.solar.month}月${h.solar.day}日 ${h.solar.week}</div>
      <div class="hl-big">${h.lunarMonthDay}</div>
      <div class="hl-lunar">${h.lunar}　【${h.shengXiao}年】</div>
      <div class="hl-gz">${h.ganZhi.year}年 ${h.ganZhi.month}月 ${h.ganZhi.day}日</div>
      ${h.jieQi ? `<div class="hl-jieqi">${h.jieQi}</div>` : ''}
    </div>
    <div class="hl-yiji">
      <div class="col yi"><h3>宜</h3><div class="items">${yiItems}</div></div>
      <div class="col ji"><h3>忌</h3><div class="items">${jiItems}</div></div>
    </div>
    <div class="hl-grid">
      ${cell('冲煞', `冲${h.chong} ${h.sha}`)}
      ${cell('值神', h.zhiShen)}
      ${cell('喜神', h.position.xi)}
      ${cell('财神', h.position.cai)}
      ${cell('福神', h.position.fu)}
      ${cell('纳音', h.naYin)}
      ${cell('星宿', h.xiu)}
      ${cell('彭祖百忌', h.pengZu.join('　'))}
      ${cell('吉神宜趋', h.jiShen.join(' ') || '—')}
      ${cell('凶煞宜忌', h.xiongSha.join(' ') || '—')}
    </div>`;
}

function setHLDate(dt) {
  hlDate.value = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  loadHuangLi(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}
function curHLDate() {
  const [y, m, d] = hlDate.value.split('-').map(Number);
  return new Date(y, m - 1, d);
}
document.getElementById('hl-prev').addEventListener('click', () => { const dt = curHLDate(); dt.setDate(dt.getDate() - 1); setHLDate(dt); });
document.getElementById('hl-next').addEventListener('click', () => { const dt = curHLDate(); dt.setDate(dt.getDate() + 1); setHLDate(dt); });
document.getElementById('hl-today').addEventListener('click', () => setHLDate(new Date()));
hlDate.addEventListener('change', () => setHLDate(curHLDate()));

let huangliLoaded = false;
function ensureHuangLi() { if (!huangliLoaded) { huangliLoaded = true; setHLDate(new Date()); } }

// ================= 解梦 =================
const jmForm = document.getElementById('jm-form');
const jmBtn = document.getElementById('jm-btn');
const jmDream = document.getElementById('jm-dream');
const jmReading = document.getElementById('jm-reading');
jmDream.addEventListener('input', () => {
  document.getElementById('jm-len').textContent = jmDream.value.length;
});

jmForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const masterId = selectedMasters['masters-jm'];
  if (!masterId) { alert('请先选择一位师父'); return; }
  const dream = jmDream.value.trim();
  if (dream.length < 2) { alert('请描述一下你的梦境'); return; }

  jmBtn.disabled = true;
  jmBtn.textContent = '师父凝神解梦中…';
  document.getElementById('jm-result').classList.remove('hidden');
  jmReading.innerHTML = '<span class="cursor">&nbsp;</span>';
  document.getElementById('jm-master').textContent =
    document.querySelector('#masters-jm .master-card.selected .m-name').textContent;
  document.getElementById('jm-result').scrollIntoView({ behavior: 'smooth' });

  let text = '';
  try {
    const resp = await fetch('/api/jiemeng', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ masterId, dream }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ error: '请求失败' }));
      throw new Error(err.error || '请求失败');
    }
    await consumeSSE(resp, (event, data) => {
      if (event === 'delta') {
        text += data.text;
        jmReading.innerHTML = escapeHtml(text) + '<span class="cursor">&nbsp;</span>';
        jmReading.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (event === 'error') {
        jmReading.innerHTML = escapeHtml(text) + `<div class="err">⚠ ${data.message}</div>`;
      } else if (event === 'done') {
        jmReading.innerHTML = escapeHtml(text);
        addHistory('解梦', dream.slice(0, 30), text);
      }
    });
  } catch (err) {
    jmReading.innerHTML = `<div class="err">⚠ ${err.message}</div>`;
  } finally {
    jmBtn.disabled = false;
    jmBtn.textContent = '请师父解梦';
  }
});

// ================= 求灵签 =================
const lqForm = document.getElementById('lq-form');
const lqBtn = document.getElementById('lq-btn');
const lqTube = document.getElementById('lq-tube');
const lqCard = document.getElementById('lq-card');
let currentLot = null;
let lqMastersReady = false;

lqForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  lqBtn.disabled = true;
  lqTube.classList.add('shaking');
  lqBtn.textContent = '签筒摇动中…';
  document.getElementById('lq-result').classList.add('hidden');

  try {
    // 摇签动画至少持续 1.2s，营造仪式感
    const [lot] = await Promise.all([
      fetch('/api/lingqian/draw').then((r) => r.json()),
      new Promise((r) => setTimeout(r, 1200)),
    ]);
    currentLot = lot;
    renderLot(lot);
    document.getElementById('lq-result').classList.remove('hidden');
    // 重置详解区
    document.getElementById('lq-explain-panel').classList.add('hidden');
    document.getElementById('lq-explain-btn').classList.remove('hidden');
    document.getElementById('lq-reading').innerHTML = '';
    document.getElementById('lq-result').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    alert('求签失败：' + err.message);
  } finally {
    lqTube.classList.remove('shaking');
    lqBtn.disabled = false;
    lqBtn.textContent = '再求一签';
  }
});

function renderLot(lot) {
  lqCard.innerHTML = `
    <div class="lq-no">第 ${lot.no} 签</div>
    <div class="lq-level lv-${lot.level}">${lot.level}签</div>
    <div class="lq-poem">${lot.poem.map((l) => l).join('<br>')}</div>
    <div class="lq-jie"><b>签解：</b>${lot.jie}</div>`;
}

// 展开“请师父详解”
document.getElementById('lq-explain-btn').addEventListener('click', async () => {
  document.getElementById('lq-explain-btn').classList.add('hidden');
  document.getElementById('lq-explain-panel').classList.remove('hidden');
  if (!lqMastersReady) {
    await renderMasterCards('masters-lq');
    lqMastersReady = true;
    // 选中即触发详解
    document.querySelectorAll('#masters-lq .master-card').forEach((card) => {
      card.addEventListener('click', () => explainLot(card.dataset.id));
    });
  }
  // 默认用当前选中的师父立即解一次
  explainLot(selectedMasters['masters-lq']);
});

let lqExplaining = false;
async function explainLot(masterId) {
  if (!currentLot || !masterId || lqExplaining) return;
  lqExplaining = true;
  const el = document.getElementById('lq-reading');
  el.innerHTML = '<span class="cursor">&nbsp;</span>';
  let text = '';
  try {
    const resp = await fetch('/api/lingqian/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        masterId,
        lotNo: currentLot.no,
        question: document.getElementById('lq-question').value.trim(),
      }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ error: '请求失败' }));
      throw new Error(err.error || '请求失败');
    }
    await consumeSSE(resp, (event, data) => {
      if (event === 'delta') {
        text += data.text;
        el.innerHTML = escapeHtml(text) + '<span class="cursor">&nbsp;</span>';
      } else if (event === 'error') {
        el.innerHTML = escapeHtml(text) + `<div class="err">⚠ ${data.message}</div>`;
      } else if (event === 'done') {
        el.innerHTML = escapeHtml(text);
        addHistory('灵签', `第${currentLot.no}签 ${currentLot.level}签`, text);
      }
    });
  } catch (err) {
    el.innerHTML = `<div class="err">⚠ ${err.message}</div>`;
  } finally {
    lqExplaining = false;
  }
}

// ================= 祈福 =================
const QF_RELATIONS = [
  { id: 'father', label: '父亲' }, { id: 'mother', label: '母亲' },
  { id: 'spouse', label: '爱人' }, { id: 'child', label: '孩子' },
  { id: 'grandchild', label: '孙辈' }, { id: 'friend', label: '朋友' },
  { id: 'self', label: '自己' },
];
const QF_LAMPS = [
  { id: 'qingxin', icon: '🪷', name: '清心灯', desc: '祈愿身心安宁、烦恼消解' },
  { id: 'zhihui', icon: '💡', name: '智慧灯', desc: '祈愿学业精进、心智明朗' },
  { id: 'changshou', icon: '🕯️', name: '长寿灯', desc: '祈愿身体康健、福寿绵长' },
  { id: 'pingan', icon: '🛡️', name: '平安灯', desc: '祈愿出入平安、家宅安宁' },
  { id: 'yinyuan', icon: '🌸', name: '姻缘灯', desc: '祈愿良缘早至、感情和顺' },
  { id: 'caifu', icon: '💰', name: '财福灯', desc: '祈愿财源广进、生意顺遂' },
];
const QF_TIERS = [
  { id: 'month', productId: 'blessing_month', price: 3.9, tt: '一月供奉', td: '30天' },
  { id: 'hundred', productId: 'blessing_hundred', price: 5.9, tt: '百日供奉', td: '100天' },
  { id: 'year', productId: 'blessing_year', price: 9.9, tt: '一年供奉', td: '365天' },
  { id: 'forever', productId: 'blessing_forever', price: 19.9, tt: '永久长明', td: '永不熄灭' },
];
const QF_KEY = 'tianyanzai_wishes';
let qfRelation = QF_RELATIONS[0].id;
let qfLamp = QF_LAMPS[0].id;
let qfTier = QF_TIERS[0];

// 关系选择
const qfRelBox = document.getElementById('qf-relations');
qfRelBox.innerHTML = QF_RELATIONS.map(
  (r) => `<div class="qf-rel${r.id === qfRelation ? ' selected' : ''}" data-id="${r.id}">${r.label}</div>`
).join('');
qfRelBox.querySelectorAll('.qf-rel').forEach((el) => {
  el.addEventListener('click', () => {
    qfRelBox.querySelectorAll('.qf-rel').forEach((x) => x.classList.remove('selected'));
    el.classList.add('selected');
    qfRelation = el.dataset.id;
  });
});

// 灯型选择
const qfLampsBox = document.getElementById('qf-lamps');
qfLampsBox.innerHTML = QF_LAMPS.map(
  (l) => `<div class="qf-lamp-card${l.id === qfLamp ? ' selected' : ''}" data-id="${l.id}">
    <div class="lamp-icon">${SVG.lamp(l.id, 'pick-' + l.id)}</div><div class="lamp-name">${l.name}</div><div class="lamp-desc">${l.desc}</div></div>`
).join('');
qfLampsBox.querySelectorAll('.qf-lamp-card').forEach((el) => {
  el.addEventListener('click', () => {
    qfLampsBox.querySelectorAll('.qf-lamp-card').forEach((x) => x.classList.remove('selected'));
    el.classList.add('selected');
    qfLamp = el.dataset.id;
  });
});

// 供奉时长
let qfTierIdx = 0;
const qfTiersBox = document.getElementById('qf-tiers');
qfTiersBox.innerHTML = QF_TIERS.map(
  (t, i) => `<div class="qf-tier${i === 0 ? ' selected' : ''}" data-i="${i}">
    <div class="tt">${t.tt}</div><div class="tp">¥${t.price}</div><div class="td">${t.td}</div></div>`
).join('');
qfTiersBox.querySelectorAll('.qf-tier').forEach((el) => {
  el.addEventListener('click', () => {
    qfTiersBox.querySelectorAll('.qf-tier').forEach((x) => x.classList.remove('selected'));
    el.classList.add('selected');
    qfTierIdx = +el.dataset.i;
    qfTier = QF_TIERS[qfTierIdx];
    document.getElementById('qf-btn').textContent = `需供奉 ¥${qfTier.price}`;
  });
});

let serverBlessings = [];
function loadWishes() {
  try { return JSON.parse(localStorage.getItem(QF_KEY) || '[]'); } catch { return []; }
}
function saveWishes(list) { localStorage.setItem(QF_KEY, JSON.stringify(list.slice(0, 60))); }
function normalizeBlessing(b) {
  return {
    lampType: b.lampType,
    wishType: b.wishType,
    wish: b.wish,
    name: b.displayName,
    mine: false,
    tier: b.tier,
    td: b.tierTitle,
    t: new Date(b.createdAt).getTime() || Date.now(),
    orderNo: b.orderNo,
  };
}
async function loadServerBlessings() {
  const data = await apiJson('/api/blessings');
  serverBlessings = data.map(normalizeBlessing);
}

// 走马灯
function renderMarquee(list) {
  const el = document.getElementById('qf-marquee');
  if (!list.length) { el.innerHTML = ''; return; }
  const items = list.slice(0, 15).map((w) => {
    const lamp = QF_LAMPS.find((l) => l.id === w.lampType) || QF_LAMPS[0];
    const rel = QF_RELATIONS.find((r) => r.id === w.wishType);
    const forName = rel ? '为' + rel.label + '点亮' : '点亮';
    return `<span class="qf-marquee-item"><span class="mq-name">${escapeHtml(w.name || '善信')}</span><span class="mq-dot">·</span>${forName}${lamp.name}</span>`;
  }).join('');
  el.innerHTML = `<div class="qf-marquee-track">${items}${items}</div>`;
}

function renderWall() {
  const localList = loadWishes();
  const localByOrder = new Map(localList.filter((w) => w.orderNo).map((w) => [w.orderNo, w]));
  const serverOrderNos = new Set(serverBlessings.map((w) => w.orderNo).filter(Boolean));
  const mergedServer = serverBlessings.map((w) => localByOrder.has(w.orderNo) ? { ...w, mine: true } : w);
  const list = mergedServer.concat(localList.filter((w) => !w.orderNo || !serverOrderNos.has(w.orderNo)));
  document.getElementById('qf-count').textContent = list.length;
  // 今日新增
  const todayStart = new Date(); todayStart.setHours(0,0,0,0);
  document.getElementById('qf-today').textContent = list.filter((w) => w.t >= todayStart.getTime()).length;
  renderMarquee(list);
  const wall = document.getElementById('qf-wall');
  if (!list.length) {
    wall.innerHTML = '<div class="qf-empty">还没有点亮的心灯，来点第一盏吧 🪔</div>';
    return;
  }
  wall.innerHTML = list
    .map((w) => {
      const lamp = QF_LAMPS.find((l) => l.id === w.lampType) || QF_LAMPS[0];
      const rel = QF_RELATIONS.find((r) => r.id === w.wishType);
      const forLabel = rel ? '为' + rel.label : '';
      return `<div class="qf-lamp">
        <div class="lamp-avatar">${SVG.lamp(lamp.id, 'wall-' + (w.orderNo || w.t || Math.round(w.t || 0)))}</div>
        <div class="qf-by">${escapeHtml(w.name || '善信')}</div>
        <div class="qf-for">${forLabel}敬奉</div>
        ${w.wish ? `<div class="qf-lamp-type">${escapeHtml(w.wish)}</div>` : ''}
      </div>`;
    })
    .join('');
}

// 供奉成功后在祈福页顶部展示"心灯已点亮"结果卡
function showBlessingCard(blessing, orderNo) {
  const lamp = QF_LAMPS.find((l) => l.id === blessing.lampType) || QF_LAMPS[0];
  const rel = QF_RELATIONS.find((r) => r.id === blessing.wishType);
  const forLabel = rel ? '为' + rel.label : '';
  const name = blessing.displayName || blessing.name || '善信';
  const tierTitle = blessing.tierTitle || blessing.td || '';
  const form = document.getElementById('qf-form');
  let card = document.getElementById('qf-result');
  if (!card) {
    card = document.createElement('div');
    card.id = 'qf-result';
    card.className = 'qf-result';
    form.insertAdjacentElement('afterend', card);
  }
  card.innerHTML = `
    <div class="qf-result-flame">${SVG.lamp(lamp.id, 'result')}</div>
    <div class="qf-result-title">心灯已点亮</div>
    <div class="qf-result-line">${escapeHtml(name)} · ${forLabel}敬奉 · ${lamp.name}</div>
    ${blessing.wish ? `<div class="qf-result-wish">「${escapeHtml(blessing.wish)}」</div>` : ''}
    ${tierTitle ? `<div class="qf-result-tier">${escapeHtml(tierTitle)}</div>` : ''}
    <div class="qf-result-order">订单号 ${escapeHtml(orderNo)}</div>
    <button type="button" class="qf-result-btn" id="qf-result-close">查看祈福墙</button>`;
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const closeBtn = document.getElementById('qf-result-close');
  if (closeBtn) closeBtn.addEventListener('click', () => {
    document.getElementById('qf-wall').scrollIntoView({ behavior: 'smooth' });
  });
}

document.getElementById('qf-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  const wish = document.getElementById('qf-wish').value.trim();
  const name = document.getElementById('qf-name').value.trim();
  const btn = document.getElementById('qf-btn');

  btn.disabled = true;
  btn.textContent = '正在创建祈福订单…';
  track('start_order', 'qifu', { productId: qfTier.productId });
  try {
    const orderData = await apiJson('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: qfTier.productId,
        payload: { wishType: qfRelation, lampType: qfLamp, wish, name, visitorToken: getVisitorToken() },
      }),
    });
    track('create_order_success', 'qifu', { orderNo: orderData.order.orderNo });
    let blessing = orderData.blessing;
    if (orderData.order.paymentStatus !== 'paid') {
      const ok = await payOrder(orderData.order, {
        title: orderData.order.title,
        desc: `订单号 ${orderData.order.orderNo}`,
      });
      if (!ok) return;
      addMerit(qfTier.price);
      track('payment_success', 'qifu', { orderNo: orderData.order.orderNo, amountCents: orderData.order.amountCents });
    }
    await loadServerBlessings();
    if (!blessing) blessing = serverBlessings.find((w) => w.orderNo === orderData.order.orderNo) || null;
    const list = loadWishes();
    if (blessing) list.unshift({ ...normalizeBlessing(blessing), mine: true });
    saveWishes(list);
    document.getElementById('qf-wish').value = '';
    renderWall();
    toast(`心灯已点亮 · 订单 ${orderData.order.orderNo}`);
    if (blessing) showBlessingCard(blessing, orderData.order.orderNo);
    else document.getElementById('qf-wall').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    alert('点灯失败：' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = `需供奉 ¥${qfTier.price}`;
  }
});

// 首次进入祈福页时渲染墙
async function ensureQiFu() {
  if (qifuReady) return;
  qifuReady = true;
  try { await loadServerBlessings(); }
  catch (e) { toast('祈福墙服务暂不可用，先显示本机记录'); }
  renderWall();
}

// ================= 历史记录 =================
const HIST_KEY = 'tianyanzai_history';
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch { return []; }
}
function addHistory(type, summary, content) {
  const list = loadHistory();
  list.unshift({ type, summary, content, t: Date.now() });
  localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 40)));
  // 同步到服务端（换设备可恢复）
  fetch('/api/user/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, summary, content }) }).catch(() => {});
}
async function fetchHistory() {
  try {
    const r = await fetch('/api/user/history');
    const j = await r.json();
    if (j && j.success && Array.isArray(j.data)) return j.data;
  } catch { /* 回退本地 */ }
  return loadHistory();
}
function fmtTime(t) {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
async function renderWode() {
  const list = await fetchHistory();
  const wishes = loadWishes();
  document.getElementById('wode-stat').innerHTML = `
    <div class="ws"><div class="n">${list.length}</div><div class="l">问道记录</div></div>
    <div class="ws"><div class="n">${wishes.filter((w) => w.mine).length}</div><div class="l">所点心灯</div></div>
    <div class="ws"><div class="n">${getMerit()}</div><div class="l">功德值</div></div>
    <div class="ws"><div class="n">${getInvited()}</div><div class="l">已邀同修</div></div>
    <div class="ws"><div class="n">${getCredits()}</div><div class="l">免费精批</div></div>`;
  renderAccountBox();
  const box = document.getElementById('wode-list');
  if (!list.length) {
    box.innerHTML = '<div class="wode-empty">还没有记录，去求一卦或排个八字吧 🪷</div>';
    return;
  }
  box.innerHTML = list
    .map(
      (h, i) => `<div class="wode-item" data-i="${i}">
      <div class="wi-head"><span class="wi-type">${h.type}</span><span class="wi-time">${fmtTime(h.t)}</span></div>
      <div class="wi-body"><b>${escapeHtml(h.summary)}</b><br>${escapeHtml(h.content.slice(0, 80))}…<br><span style="color:var(--gold-deep);cursor:pointer">点击查看全文 ›</span></div>
    </div>`
    )
    .join('');
  box.querySelectorAll('.wode-item').forEach((it) => {
    it.addEventListener('click', () => {
      const h = list[+it.dataset.i];
      it.querySelector('.wi-body').innerHTML =
        `<b>${escapeHtml(h.summary)}</b><br><div style="white-space:pre-wrap;margin-top:8px">${escapeHtml(h.content)}</div>`;
    });
  });
}

// —— 账号绑定/找回（手机号，仅作跨设备标识，不验证）——
function renderAccountBox() {
  const box = document.getElementById('wode-account');
  if (!box) return;
  const bound = USER && USER.phone;
  if (bound) {
    box.innerHTML = `<div class="acct-row"><span class="acct-label">已绑定手机</span><span class="acct-phone">${USER.phone}</span></div>
      <div class="acct-tip">换设备时在新设备输入此手机号即可找回记录。</div>`;
    return;
  }
  box.innerHTML = `
    <div class="acct-title">绑定手机号 · 跨设备找回</div>
    <div class="acct-tip">绑定后换手机/清缓存也能找回你的记录与功德。仅作标识，不发短信。</div>
    <div class="acct-form">
      <input id="acct-phone" class="text-in" type="tel" inputmode="numeric" maxlength="11" placeholder="输入手机号" />
      <button id="acct-bind" class="btn-gold">绑定</button>
    </div>
    <div class="acct-recover">已绑定过？<a id="acct-recover-link">用手机号找回 ›</a></div>`;
  const phoneEl = document.getElementById('acct-phone');
  document.getElementById('acct-bind').onclick = async () => {
    const phone = (phoneEl.value || '').trim();
    if (!/^1\d{10}$/.test(phone)) { alert('请输入正确的 11 位手机号'); return; }
    try {
      const u = await apiJson('/api/user/bind-phone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) });
      USER = u; alert('绑定成功'); renderAccountBox();
    } catch (e) { alert(e.message || '绑定失败'); }
  };
  document.getElementById('acct-recover-link').onclick = async () => {
    const phone = prompt('输入此前绑定的手机号以找回记录：');
    if (!phone || !/^1\d{10}$/.test(phone.trim())) { if (phone !== null) alert('手机号格式不对'); return; }
    try {
      const u = await apiJson('/api/user/recover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: phone.trim() }) });
      USER = u; localStorage.setItem(MERIT_KEY, String(USER.merit || 0));
      alert('找回成功，记录已恢复'); renderWode();
    } catch (e) { alert(e.message || '找回失败'); }
  };
}

// ================= 六爻占卜 =================
renderMasterCards('masters-ly');
const lyForm = document.getElementById('ly-form');
const lyBtn = document.getElementById('ly-btn');
const lyCoins = document.getElementById('ly-coins');
const lyReading = document.getElementById('ly-reading');

lyForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const masterId = selectedMasters['masters-ly'];
  if (!masterId) { alert('请先选择一位师父'); return; }
  const question = document.getElementById('ly-question').value.trim();
  if (question.length < 2) { alert('请写下所占之事'); return; }

  lyBtn.disabled = true;
  lyCoins.classList.add('tossing');
  lyBtn.textContent = '铜钱起卦中…';
  document.getElementById('ly-result').classList.add('hidden');
  document.getElementById('ly-master').textContent =
    document.querySelector('#masters-ly .master-card.selected .m-name').textContent;

  await new Promise((r) => setTimeout(r, 1300)); // 起卦仪式感
  lyCoins.classList.remove('tossing');
  cleanupExtras(lyReading);

  let gua = null;
  const onGua = (ev, data) => {
    if (ev === 'gua') {
      gua = data;
      renderGua(data);
      document.getElementById('ly-result').classList.remove('hidden');
      document.getElementById('ly-result').scrollIntoView({ behavior: 'smooth' });
    }
  };
  try {
    await streamInto('/api/liuyao', { masterId, question, tier: 'preview' }, lyReading, onGua);
    const guaName = gua ? `${gua.ben.name}${gua.bian ? '之' + gua.bian.name : ''}` : '六爻';
    mountPaywall(lyReading, {
      key: 'liuyao', endpoint: '/api/liuyao', fullBody: { masterId, question }, el: lyReading,
      onSpecial: onGua, histType: '六爻', histSummary: `${question.slice(0, 20)} · ${guaName}`,
    });
  } catch (err) {
    lyReading.innerHTML = `<div class="err">⚠ ${err.message}</div>`;
  } finally {
    lyBtn.disabled = false;
    lyBtn.textContent = '再摇一卦';
  }
});

function renderGua(g) {
  const linesHtml = g.lines
    .map((l, i) => {
      const pos = ['初', '二', '三', '四', '五', '上'][i];
      const yao = l.yang
        ? '<div class="yao"><i></i></div>'
        : '<div class="yao"><i></i><i></i></div>';
      const mark = l.moving ? (l.val === 9 ? '○' : '×') : '';
      return `<div class="ly-line ${l.yang ? 'yang' : 'yin'}">
        <span class="mark">${mark}</span>${yao}<span class="pos">${pos}爻</span></div>`;
    })
    .join('');
  document.getElementById('ly-gua').innerHTML = `
    <div class="gua-name">${g.ben.upper.sym}${g.ben.lower.sym}　${g.ben.name}</div>
    <div class="gua-sub">上${g.ben.upper.name}${g.ben.upper.nature}　下${g.ben.lower.name}${g.ben.lower.nature}${g.bian ? '　·　变卦 ' + g.bian.name : '　·　六爻安静'}</div>
    <div class="ly-lines">${linesHtml}</div>`;
}

// ================= 宝宝起名 =================
renderMasterCards('masters-qm');
fillSelect(document.getElementById('qm-year'),
  Array.from({ length: 2026 - 2000 + 1 }, (_, i) => { const y = 2026 - i; return [y, y + '年']; }), 2024);
fillSelect(document.getElementById('qm-month'), Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + '月']), 1);
fillSelect(document.getElementById('qm-day'), Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '日']), 1);
fillSelect(document.getElementById('qm-hour'), [['', '不详/不用八字']].concat(HOURS), '');

const qmForm = document.getElementById('qm-form');
const qmBtn = document.getElementById('qm-btn');
const qmReading = document.getElementById('qm-reading');

qmForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const masterId = selectedMasters['masters-qm'];
  if (!masterId) { alert('请先选择一位师父'); return; }
  const surname = document.getElementById('qm-surname').value.trim();
  if (!surname) { alert('请填写姓氏'); return; }

  const body = {
    masterId, surname,
    gender: document.getElementById('qm-gender').value,
    nameLen: document.getElementById('qm-len').value,
    wish: document.getElementById('qm-wish').value.trim(),
    year: document.getElementById('qm-year').value,
    month: document.getElementById('qm-month').value,
    day: document.getElementById('qm-day').value,
    hourBranch: document.getElementById('qm-hour').value,
  };

  qmBtn.disabled = true;
  qmBtn.textContent = '师父斟酌赐名中…';
  document.getElementById('qm-result').classList.remove('hidden');
  cleanupExtras(qmReading);
  document.getElementById('qm-master').textContent =
    document.querySelector('#masters-qm .master-card.selected .m-name').textContent;
  document.getElementById('qm-result').scrollIntoView({ behavior: 'smooth' });

  try {
    await streamInto('/api/qiming', { ...body, tier: 'preview' }, qmReading, null);
    mountPaywall(qmReading, {
      key: 'qiming', endpoint: '/api/qiming', fullBody: body, el: qmReading,
      onSpecial: null, histType: '起名', histSummary: `${surname}姓 ${body.gender}宝宝`,
    });
  } catch (err) {
    qmReading.innerHTML = `<div class="err">⚠ ${err.message}</div>`;
  } finally {
    qmBtn.disabled = false;
    qmBtn.textContent = '请师父赐名';
  }
});

// ================= 静心禅坐 =================
let czTotal = 300, czLeft = 300, czTimer = null, czAudio = null;
const czRing = document.getElementById('cz-ring');
const czBreath = document.getElementById('cz-breath');
const czTimerEl = document.getElementById('cz-timer');
const czToggle = document.getElementById('cz-toggle');

document.getElementById('cz-durations').querySelectorAll('.cz-dur').forEach((b) => {
  b.addEventListener('click', () => {
    if (czTimer) return;
    document.querySelectorAll('.cz-dur').forEach((x) => x.classList.remove('selected'));
    b.classList.add('selected');
    czTotal = czLeft = parseInt(b.dataset.min, 10) * 60;
    updateCzTimer();
  });
});
function updateCzTimer() {
  czTimerEl.textContent = `${pad(Math.floor(czLeft / 60))}:${pad(czLeft % 60)}`;
}
// Web Audio 合成钟磬（无需音频文件）
function bell() {
  try {
    czAudio = czAudio || new (window.AudioContext || window.webkitAudioContext)();
    const ctx = czAudio;
    const now = ctx.currentTime;
    [528, 792, 1056].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.25 / (i + 1), now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      o.connect(g).connect(ctx.destination);
      o.start(now); o.stop(now + 3.3);
    });
  } catch (e) { /* 静默 */ }
}
document.getElementById('cz-bell').addEventListener('click', bell);

let czBreathPhase = 0;
function czTick() {
  czLeft--;
  updateCzTimer();
  // 呼吸引导：吸4秒-呼4秒
  const inhale = Math.floor(czLeft / 4) % 2 === 0;
  czRing.classList.toggle('inhale', inhale);
  czRing.classList.toggle('exhale', !inhale);
  czBreath.textContent = inhale ? '吸 气' : '呼 气';
  if (czLeft <= 0) { bell(); czStop(true); }
}
function czStart() {
  if (czTimer) return;
  if (czLeft <= 0) czLeft = czTotal;
  bell();
  czTimer = setInterval(czTick, 1000);
  czToggle.textContent = '结束静坐';
  document.querySelectorAll('.cz-dur').forEach((x) => (x.style.opacity = '.5'));
}
function czStop(finished) {
  if (czTimer) { clearInterval(czTimer); czTimer = null; }
  czRing.classList.remove('inhale', 'exhale');
  czBreath.textContent = finished ? '圆满' : '准备';
  czToggle.textContent = '开始静坐';
  document.querySelectorAll('.cz-dur').forEach((x) => (x.style.opacity = '1'));
  if (finished) { czLeft = czTotal; setTimeout(updateCzTimer, 1500); }
}
czToggle.addEventListener('click', () => (czTimer ? czStop() : czStart()));
updateCzTimer();

// ================= 每日修行 + 每日一签 =================
function todayStr() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

function checkinStreak() {
  let s;
  try { s = JSON.parse(localStorage.getItem('tianyanzai_streak') || 'null'); } catch { s = null; }
  const today = todayStr();
  if (!s) s = { last: '', count: 0 };
  if (s.last !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    s.count = s.last === ymd(y) ? s.count + 1 : 1;
    s.last = today;
    localStorage.setItem('tianyanzai_streak', JSON.stringify(s));
  }
  return s.count;
}

async function renderDaily() {
  const d = new Date();
  document.getElementById('daily-date').textContent = `${d.getMonth() + 1}月${d.getDate()}日`;
  const cnt = checkinStreak();
  document.getElementById('daily-streak').innerHTML = `${cnt}<small> 天</small>`;
  document.getElementById('daily-sub').textContent =
    cnt >= 7 ? '七日精进，心愈明净 🪷' : cnt > 1 ? `已连续修行 ${cnt} 天，继续保持` : '今日已签到，明日再来 +1';

  // 每日一签：每天缓存一支
  let ds;
  try { ds = JSON.parse(localStorage.getItem('tianyanzai_dailysign') || 'null'); } catch { ds = null; }
  if (ds && ds.date === todayStr()) {
    showDailySign(ds.lot);
  }
}

function showDailySign(lot) {
  const lv = document.getElementById('daily-sign-lv');
  lv.textContent = lot.level + '签';
  lv.className = 'ds-lv lv-' + lot.level;
  document.getElementById('daily-sign-poem').textContent = lot.poem.slice(0, 2).join('，');
  const btn = document.getElementById('daily-sign-btn');
  btn.textContent = '查看签解 ›';
  btn.onclick = () => { currentLot = lot; renderLot(lot); document.getElementById('lq-result').classList.remove('hidden'); goToPage('lingqian'); };
}

document.getElementById('daily-sign-btn').addEventListener('click', async function once() {
  // 仅当今日未抽时此按钮触发抽签；抽过后被 showDailySign 改写为“查看签解”
  let ds;
  try { ds = JSON.parse(localStorage.getItem('tianyanzai_dailysign') || 'null'); } catch { ds = null; }
  if (ds && ds.date === todayStr()) { showDailySign(ds.lot); return; }
  const lot = await fetch('/api/lingqian/draw').then((r) => r.json());
  localStorage.setItem('tianyanzai_dailysign', JSON.stringify({ date: todayStr(), lot }));
  showDailySign(lot);
});

renderDaily();

// 启动识别会员身份并迁移本地数据；完成后若正停在「我的」则刷新
initUser().then(() => {
  const wode = document.getElementById('page-wode');
  if (wode && wode.classList.contains('active')) renderWode();
});

// ================= 看手相 =================
renderMasterCards('masters-sx');
const sxFile = document.getElementById('sx-file');
const sxForm = document.getElementById('sx-form');
const sxBtn = document.getElementById('sx-btn');
const sxReading = document.getElementById('sx-reading');
let sxImage = null; // 压缩后的 data url

sxFile.addEventListener('change', () => {
  const f = sxFile.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      // 客户端压图：长边限 1024，JPEG 0.85，控制上传体积
      const max = 1024;
      let { width, height } = img;
      if (width > max || height > max) {
        const s = max / Math.max(width, height);
        width = Math.round(width * s); height = Math.round(height * s);
      }
      const cv = document.createElement('canvas');
      cv.width = width; cv.height = height;
      cv.getContext('2d').drawImage(img, 0, 0, width, height);
      sxImage = cv.toDataURL('image/jpeg', 0.85);
      const prev = document.getElementById('sx-preview');
      prev.src = sxImage;
      prev.classList.remove('hidden');
      document.getElementById('sx-placeholder').classList.add('hidden');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(f);
});

sxForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const masterId = selectedMasters['masters-sx'];
  if (!masterId) { alert('请先选择一位师父'); return; }
  if (!sxImage) { alert('请先上传一张手掌照片'); return; }

  sxBtn.disabled = true;
  sxBtn.textContent = '师父端详掌纹中…';
  document.getElementById('sx-result').classList.remove('hidden');
  cleanupExtras(sxReading);
  document.getElementById('sx-master').textContent =
    document.querySelector('#masters-sx .master-card.selected .m-name').textContent;
  document.getElementById('sx-result').scrollIntoView({ behavior: 'smooth' });

  const note = document.getElementById('sx-note').value.trim();
  const baseBody = { masterId, image: sxImage, note };
  try {
    await streamInto('/api/shouxiang', { ...baseBody, tier: 'preview' }, sxReading, null);
    mountPaywall(sxReading, {
      key: 'shouxiang', endpoint: '/api/shouxiang', fullBody: baseBody, el: sxReading,
      onSpecial: null, histType: '手相', histSummary: note || '掌纹开示',
    });
  } catch (err) {
    sxReading.innerHTML = `<div class="err">⚠ ${err.message}</div>`;
  } finally {
    sxBtn.disabled = false;
    sxBtn.textContent = '请师父看相';
  }
});
