// 零依赖 JSON 文件持久化层。
// 作为日后迁移 Supabase / 其他数据库的抽象边界：业务代码只认 db.orders / db.persist()，
// 换存储只需重写本文件，server.js 不动。
//
// 设计取舍：MVP 数据量小（点灯/订单/事件），用进程内数组 + 落盘 JSON 足够。
// 每次变更后调一次 db.persist('集合名') 同步落盘；用临时文件 + rename 原子替换，避免半截文件。

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');

// 集合名 -> 文件名
const FILES = {
  orders: 'orders.json',
  blessings: 'blessings.json',
  paymentNotifications: 'payment_notifications.json',
  events: 'events.json',
  users: 'users.json',
  userHistory: 'user_history.json',
  unlocks: 'unlocks.json',
};

// 内存中的集合（均为数组，保持 server.js 现有 .unshift/.find/.filter 用法不变）
const db = {
  orders: [],
  blessings: [],
  paymentNotifications: [],
  events: [],
  users: [],
  userHistory: [],
  unlocks: [],
};

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function fileFor(name) {
  if (!FILES[name]) throw new Error('未知集合: ' + name);
  return path.join(DATA_DIR, FILES[name]);
}

// 启动时把磁盘内容读回内存。文件不存在 / 解析失败则保持空数组（不抛，不影响启动）。
function load() {
  ensureDir();
  for (const name of Object.keys(FILES)) {
    const file = fileFor(name);
    try {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Array.isArray(parsed)) db[name].push(...parsed);
      }
    } catch (e) {
      console.warn(`[store] 读取 ${FILES[name]} 失败，按空集合启动：`, e.message);
    }
  }
}

// 原子落盘：先写临时文件再 rename 覆盖，避免写一半进程被杀导致 JSON 损坏。
function persist(name) {
  if (!db[name]) throw new Error('未知集合: ' + name);
  ensureDir();
  const file = fileFor(name);
  const tmp = file + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(db[name]), 'utf8');
    fs.renameSync(tmp, file);
  } catch (e) {
    console.error(`[store] 写入 ${FILES[name]} 失败：`, e.message);
  }
}

load();

db.persist = persist;
module.exports = db;
