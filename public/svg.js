/* ============================================================
 * 天衍斋 · 原创 SVG 资产库
 * 全部为本项目手绘原创（青铜香炉 / 莲花灯 / 菩提叶 / 线性图标），
 * 取材自公共传统文化母题，可商用。渐变 id 统一带 puti- 前缀，
 * 多实例渲染时由 lampSVG(id) 注入唯一后缀避免冲突。
 * 用法：window.PUTI_SVG.censer() / .lamp(type,uid) / .icon(name) / .logo()
 * ============================================================ */
(function () {
  // —— 线性描金图标：viewBox 24，stroke=currentColor，继承父级 color —— //
  const ICONS = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M9.8 19.5v-5.2h4.4v5.2"/>',
    // 太极（八字）
    taiji: '<circle cx="12" cy="12" r="9"/><path d="M12 3a4.5 4.5 0 0 0 0 9 4.5 4.5 0 0 1 0 9"/><circle cx="12" cy="7.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="16.5" r="1.1" fill="none"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M7.5 13h3M13.5 13h3M7.5 16.5h3M13.5 16.5h3"/>',
    // 灵签竹签
    lots: '<path d="M7 21 9.5 5.5M12 21l1-15.5M17 21 14.5 5.5"/><path d="M5.5 6.2 18.5 6.2"/><path d="M9.5 5.5a1 1 0 1 1 .01 0M13 5.5a1 1 0 1 1 .01 0M14.5 5.5a1 1 0 1 1 .01 0"/>',
    // 莲花（我的 / 祈福）
    lotus: '<path d="M12 20c-4 0-7-2.2-7.6-3.4C6 16 9 16.4 12 19c3-2.6 6-3 7.6-2.4C19 17.8 16 20 12 20Z"/><path d="M12 18.4c-1.8-1.6-2.4-3.8-2.4-5.6 0-2 1-3.8 2.4-5 1.4 1.2 2.4 3 2.4 5 0 1.8-.6 4-2.4 5.6Z"/><path d="M9.6 12.8C8 11.8 5.8 12 4.6 12.6c.5 1.6 2 3.2 3.6 3.6M14.4 12.8c1.6.2 3.1.6 4.8.2c.4 1.6-1.2 3.2-2.8 3.6"/>',
    // 周公解梦（月+云）
    moon: '<path d="M20 14.5A8 8 0 1 1 11 4.2a6.4 6.4 0 0 0 9 10.3Z"/><path d="M15 5.5l.6 1.5 1.5.6-1.5.6L15 10l-.6-1.4L12.9 8l1.5-.6Z" fill="currentColor" stroke="none"/>',
    // 手相
    palm: '<path d="M8 21c-1.5-1-2.5-2.6-2.5-4.6V11M8 11V5.4a1.3 1.3 0 0 1 2.6 0V10"/><path d="M10.6 10V4.6a1.3 1.3 0 0 1 2.6 0V10"/><path d="M13.2 10V5.4a1.3 1.3 0 0 1 2.6 0V12"/><path d="M15.8 11.4a1.3 1.3 0 0 1 2.5.5c0 3.4-1 5.6-2.6 7.3"/>',
    // 起名（毛笔）
    brush: '<path d="M14.5 4.5 19.5 9.5"/><path d="M16.8 2.2 21.8 7.2 9.5 19.5 4 21l1.5-5.5Z"/><path d="M5.5 15.5 8.5 18.5"/>',
    // 六爻铜钱
    coin: '<circle cx="12" cy="12" r="8.5"/><rect x="9.5" y="9.5" width="5" height="5" rx="0.6"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/>',
    // 禅坐
    meditate: '<circle cx="12" cy="5.6" r="2.1"/><path d="M12 8.2c-1.2 2-1.5 4-1.2 6M12 8.2c1.2 2 1.5 4 1.2 6"/><path d="M5 18.5c1.8-1.6 4.4-2.4 7-2.4s5.2.8 7 2.4"/><path d="M5 18.5c0 1 .8 1.6 2 1.6h10c1.2 0 2-.6 2-1.6"/>',
    // 香（上香）
    incense: '<path d="M12 21V9"/><path d="M9.5 21h5"/><path d="M12 9c0-1.4.8-2.2.8-3.4 0-1-.8-1.8-.8-2.6 0 .8-.8 1.6-.8 2.6 0 1.2.8 2 .8 3.4Z" fill="currentColor" stroke="none" opacity=".85"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8 14.8 7.2M8.2 13.2l6.6 3.6"/>',
    // 慧明长老：顶光圈 + 慈眉 + 僧袍肩
    m_elder: '<path d="M7.6 5.8a5 5 0 0 1 8.8 0"/><circle cx="12" cy="9.2" r="3.1"/><path d="M9.2 8.8c.6-.4 1.4-.4 2 0M12.8 8.8c.6-.4 1.4-.4 2 0"/><path d="M10.6 11.2c.8.9 2 .9 2.8 0"/><path d="M6 20.5c0-3.3 2.7-5.6 6-5.6s6 2.3 6 5.6"/>',
    // 明心师父：合十双手 + 低眉
    m_monk: '<circle cx="12" cy="7.3" r="3"/><path d="M10.7 8.9c.7.8 1.9.8 2.6 0"/><path d="M12 11.6v4.8"/><path d="M9.8 16.4 12 11.9l2.2 4.5"/><path d="M6.4 20.5c0-2.8 2-4.9 4.4-4.9h2.4c2.4 0 4.4 2.1 4.4 4.9"/>',
    // 玄真道长：发髻 + 长须 + 道袍肩
    m_taoist: '<path d="M12 3.2c-1 0-1.7.7-1.7 1.6 0 .8.7 1.2 1.7 1.2s1.7-.4 1.7-1.2c0-.9-.7-1.6-1.7-1.6Z"/><circle cx="12" cy="9.5" r="3"/><path d="M9.7 11.4c.5 2.4 4.1 2.4 4.6 0"/><path d="M11 12.5 12 18l1-5.5"/><path d="M6.2 20.5c0-3.1 2.6-5.3 5.8-5.3s5.8 2.2 5.8 5.3"/>',
  };

  function icon(name, cls) {
    const inner = ICONS[name] || ICONS.lotus;
    return `<svg class="svg-ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  // —— 菩提叶徽章 logo（原创，对称叶脉）—— //
  function logo(cls) {
    return `<svg class="svg-logo ${cls || ''}" viewBox="0 0 64 64" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M32 5C21 6 12 13 11 23c-1 11 7 21 18 27 0 0 2 2 3 6 1-4 3-6 3-6 11-6 19-16 18-27C52 13 43 6 32 5Z" fill="currentColor" fill-opacity=".10"/>
      <path d="M32 8v50" stroke-width="1.4"/>
      <path d="M32 17c-5 1.5-10 5-13 10M32 17c5 1.5 10 5 13 10"/>
      <path d="M32 30c-6 1.6-11 6-13 11M32 30c6 1.6 11 6 13 11"/>
      <path d="M32 43c-3 2.5-5 5.5-5 9M32 43c3 2.5 5 5.5 5 9"/>
    </svg>`;
  }

  // —— 莲花灯（原创，可按灯型上色）—— //
  // palette: 灯罩主色/亮色
  const LAMP_COLORS = {
    qingxin:   ['#7fb3d5', '#aed6f1'], // 清心 · 青
    zhihui:    ['#c9a05c', '#f3d9a0'], // 智慧 · 金
    changshou: ['#d98a3d', '#f2c08a'], // 长寿 · 橙
    pingan:    ['#5dab7a', '#9bd9b4'], // 平安 · 绿
    yinyuan:   ['#d06a86', '#f0aac0'], // 姻缘 · 粉
    caifu:     ['#c43d3d', '#e8a06a'], // 财福 · 朱金
  };

  // 单盏供灯：金顶 + 发光灯身(径向透光) + 金座 + 外晕。uid 保证渐变 id 唯一。
  function lamp(type, uid) {
    const [c1, c2] = LAMP_COLORS[type] || LAMP_COLORS.caifu;
    const u = 'l' + (uid == null ? '' : uid);
    return `<svg class="svg-lamp" viewBox="0 0 80 104" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="${u}-halo" cx="50%" cy="46%" r="55%">
          <stop offset="0%" stop-color="${c2}" stop-opacity=".7"/>
          <stop offset="60%" stop-color="${c2}" stop-opacity=".18"/>
          <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${u}-glass" cx="50%" cy="42%" r="62%">
          <stop offset="0%" stop-color="#fff6e6"/>
          <stop offset="34%" stop-color="${c2}"/>
          <stop offset="100%" stop-color="${c1}"/>
        </radialGradient>
        <linearGradient id="${u}-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde6a0"/>
          <stop offset="50%" stop-color="#c9a05c"/>
          <stop offset="100%" stop-color="#7c4f1a"/>
        </linearGradient>
      </defs>
      <!-- 外发光晕 -->
      <ellipse cx="40" cy="50" rx="38" ry="44" fill="url(#${u}-halo)"/>
      <!-- 金顶 -->
      <path d="M34 20h12l-2 8H36l-2-8Z" fill="url(#${u}-gold)"/>
      <ellipse cx="40" cy="18" rx="4" ry="3" fill="url(#${u}-gold)"/>
      <!-- 发光灯身（圆润供灯）-->
      <path d="M40 26c14 0 23 11 23 26 0 17-10 28-23 28S17 69 17 52c0-15 9-26 23-26Z" fill="url(#${u}-glass)"/>
      <path d="M40 26c14 0 23 11 23 26 0 17-10 28-23 28S17 69 17 52c0-15 9-26 23-26Z" fill="none" stroke="${c1}" stroke-opacity=".35" stroke-width="1"/>
      <!-- 内焰 -->
      <ellipse cx="40" cy="50" rx="6" ry="9" fill="#fff7e0" opacity=".85"/>
      <!-- 高光 -->
      <ellipse cx="31" cy="42" rx="5" ry="9" fill="#fff" opacity=".35" transform="rotate(-18 31 42)"/>
      <!-- 金座 -->
      <path d="M28 80h24l-4 9H32l-4-9Z" fill="url(#${u}-gold)"/>
      <rect x="33" y="89" width="14" height="4" rx="1.5" fill="#7c4f1a"/>
      <ellipse cx="40" cy="95" rx="15" ry="3" fill="#000" opacity=".22"/>
    </svg>`;
  }

  // —— 青铜香炉（原创，鼓腹双耳三足 + 福字牌 + 香灰）—— //
  function censer(uid) {
    const u = 'c' + (uid == null ? '' : uid);
    return `<svg class="svg-censer" viewBox="0 0 320 360" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${u}-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5a3818"/><stop offset="16%" stop-color="#a87142"/>
          <stop offset="42%" stop-color="#d4a464"/><stop offset="58%" stop-color="#a87142"/>
          <stop offset="82%" stop-color="#6b3f1c"/><stop offset="100%" stop-color="#3a2310"/>
        </linearGradient>
        <linearGradient id="${u}-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde6a0"/><stop offset="50%" stop-color="#c9a05c"/>
          <stop offset="100%" stop-color="#7c4f1a"/>
        </linearGradient>
        <radialGradient id="${u}-ash" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#efe6d6"/><stop offset="100%" stop-color="#b8a888"/>
        </radialGradient>
        <linearGradient id="${u}-shine" x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stop-color="#fff0cc" stop-opacity=".45"/>
          <stop offset="55%" stop-color="#fff0cc" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <!-- 底座投影 -->
      <ellipse cx="160" cy="338" rx="92" ry="16" fill="#000" opacity=".30"/>
      <!-- 双耳 -->
      <path d="M70 150c-26-4-40-14-40-34 0-12 8-20 18-20s16 8 16 18c0 8-5 13-12 13" stroke="url(#${u}-rim)" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M250 150c26-4 40-14 40-34 0-12-8-20-18-20s-16 8-16 18c0 8 5 13 12 13" stroke="url(#${u}-rim)" stroke-width="9" fill="none" stroke-linecap="round"/>
      <!-- 炉口金边 -->
      <ellipse cx="160" cy="150" rx="108" ry="26" fill="url(#${u}-rim)"/>
      <ellipse cx="160" cy="150" rx="92" ry="19" fill="url(#${u}-ash)"/>
      <!-- 炉身（鼓腹）-->
      <path d="M58 152c0 70 22 132 102 132s102-62 102-132c-28 18-66 24-102 24S86 170 58 152Z" fill="url(#${u}-body)"/>
      <path d="M70 160c0 60 20 116 90 116" stroke="url(#${u}-shine)" stroke-width="14" fill="none" stroke-linecap="round"/>
      <!-- 福字牌 -->
      <rect x="132" y="196" width="56" height="56" rx="8" fill="#c43d3d" stroke="url(#${u}-rim)" stroke-width="3"/>
      <text x="160" y="234" text-anchor="middle" font-size="34" fill="#f3d9a0" font-family="STKaiti,KaiTi,serif">福</text>
      <!-- 三足 -->
      <path d="M96 280c-6 16-10 30-8 44 6 2 14 2 20 0 2-14 2-30 0-44Z" fill="url(#${u}-body)"/>
      <path d="M224 280c6 16 10 30 8 44-6 2-14 2-20 0-2-14-2-30 0-44Z" fill="url(#${u}-body)"/>
    </svg>`;
  }

  window.PUTI_SVG = { icon, logo, lamp, censer, LAMP_COLORS };
})();
