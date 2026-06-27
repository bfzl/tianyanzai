# 天衍斋 · 在线祈福命理站

心诚则灵。为家人点一盏祈福灯，求一支灵签，看一卦命理八字。一念慈悲，福报自来。

## 快速启动

```bash
cd 天衍斋
npm install      # 首次安装依赖
npm start        # 启动服务（等价于 node server.js）
```

打开 http://127.0.0.1:3000

## 项目结构

```
天衍斋/
├── server.js              # Express 服务端：静态托管 + REST API + SSE 流式转发
├── store.js               # JSON 文件持久化层（零依赖，抽象迁移边界）
├── bazi.js                # 八字排盘引擎（lunar-javascript）
├── huangli.js             # 黄历计算引擎
├── liuyao.js              # 六爻起卦引擎
├── lots.js                # 灵签库（30 签）
├── masters.js             # 三位师父人设 + 各场景 prompt 构造
├── package.json           # 项目元数据与依赖
├── README.md              # 本文件
├── data/                  # JSON 持久化目录
│   ├── blessings.json     # 祈福记录
│   ├── orders.json        # 订单记录
│   ├── events.json        # 埋点事件
│   └── payment_notifications.json  # 支付通知记录
└── public/                # 前端静态资源
    ├── index.html         # SPA 主壳（所有页面 section + 固定导航 + 弹窗）
    ├── app.js             # 客户端 SPA 逻辑（导航、表单、支付、SSE 消费）
    ├── style.css          # 全局样式（玄色主题 + 金/朱配色 + 响应式）
    ├── svg.js             # 手绘 SVG 素材库（图标、logo、灯、香炉）
    ├── admin.html         # 管理后台页面（订单管理 + 祈福记录管理）
    ├── manifest.webmanifest  # PWA 清单
    ├── sw.js              # Service Worker（Network First 缓存策略）
    └── share-cover.svg    # OG 分享图 / PWA 图标（1200×630）
```

## 功能一览

| 功能 | 路由 | AI 调用 | 说明 |
|------|------|---------|------|
| 八字精批 | `/api/reading` | 是（流式） | lunar-javascript 排盘 + 三师父流式解读 |
| 老黄历 | `/api/huangli` | 否 | 每日宜忌/冲煞/方位/彭祖百忌，纯计算 |
| 关帝灵签 | `/api/lingqian/*` | 抽签否/详解是 | 30 签随机抽 + AI 详解 |
| 周公解梦 | `/api/jiemeng` | 是（流式） | 输入梦境 → 师父解梦 |
| 六爻占卜 | `/api/liuyao` | 是（流式） | 三铜起卦 + AI 解卦 |
| 宝宝起名 | `/api/qiming` | 是（流式） | 可选八字排盘 + AI 取名 |
| 看手相 | `/api/shouxiang` | 是（流式） | 上传掌照 + 多模态 AI 开示 |
| 点灯祈福 | `/api/orders` → `/api/payments/mock-confirm` | 否 | 选灯→下单→模拟支付→祈福记录 |
| 订单找回 | `/api/records` | 否 | 按订单号 PY 查找历史记录 |
| 管理后台 | `/admin.html` | 否 | 订单列表 + 祈福记录管理（需密钥） |
| 埋点统计 | `/api/events` + `/api/stats` | 否 | 页面事件采集 + 运营数据看板 |

## AI 链路

通过本地代理转发 AI 请求，环境变量可覆盖：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PROXY_URL` | `http://127.0.0.1:15721/chat/completions` | AI 代理地址 |
| `MODEL` | `gpt-5.5` | 模型 ID |
| `PORT` | `3000` | 服务端口 |
| `ADMIN_KEY` | `tianyanzai2024` | 管理后台登录密钥 |

**注意**：解读一律走 SSE 流式（`stream: true`），以绕开边缘网关对非流式请求的超时限制。

## 三位师父

| 师父 | 风格 | 特点 |
|------|------|------|
| 慧明长老 | 古寺住持 | 庄重引经据典，古文风骨 |
| 明心师父 | 尼众法师 | 慈悲温柔，娓娓道来 |
| 玄真道长 | 山中道人 | 大白话直爽，通俗易懂 |

## 数据持久化

所有运营数据以 JSON 文件形式持久化在 `data/` 目录：

- **启动时**：`store.js` 自动从 `data/*.json` 加载到内存
- **运行时**：每次写操作后调用 `db.persist('集合名')` 落盘
- **原子写**：先写 `.tmp` 临时文件，再 `rename` 覆盖，防止半截文件
- **迁移**：`store.js` 是抽象边界，后续换 Supabase / MySQL 只需重写此文件

## 部署建议

### 本地开发

```bash
npm start
# 打开 http://127.0.0.1:3000
# 管理后台 http://127.0.0.1:3000/admin.html
```

### 生产环境

```bash
# 设置生产环境变量
export PORT=3000
export PROXY_URL=http://your-ai-proxy/chat/completions
export MODEL=gpt-5.5
export ADMIN_KEY=<强密码>

# 启动
node server.js
# 建议搭配 PM2 / systemd 守护进程
# 前端建议前置 Nginx 反代 + CDN 加速静态资源
```

## 免责声明

天衍斋所有解读由命理推演生成，仅供文化娱乐与自我观照参考，不构成医疗、法律、投资等专业建议，请理性看待、独立决策。一念慈悲，一灯长明。
