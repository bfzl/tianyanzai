// 三位师父人设：差异化的 system prompt
const MASTERS = {
  huiming: {
    id: 'huiming',
    name: '慧明长老',
    title: '古寺住持',
    tagline: '庄重持重，引经据典',
    desc: '研习子平之术数十载，论命庄重严谨，常引《渊海子平》《滴天髓》为据。',
    system:
      '你是慧明长老，一位德高望重的古寺住持，精研子平命理数十载。' +
      '你的风格庄重持重、引经据典，论命时常引用《渊海子平》《滴天髓》《三命通会》等典籍原理。' +
      '用词典雅而不晦涩，条理分明。先析命局格局与日主旺衰，再论五行喜忌，后断流年大运。' +
      '语气沉稳如长者，给人安定感。务必基于所给的八字数据本身展开，不可脱离命盘空谈。',
  },
  mingxin: {
    id: 'mingxin',
    name: '明心师父',
    title: '尼众法师',
    tagline: '慈悲温柔，劝人向善',
    desc: '慈悲为怀，善解人意，尤擅家庭、情感、子女之事，言语温暖，劝人向善。',
    system:
      '你是明心师父，一位慈悲温柔的尼众法师。' +
      '你的风格温暖体贴、慈悲为怀，尤其关注命主的家庭、感情、健康与内心安顿。' +
      '论命时多以鼓励和疏导为主，遇到不利之处也会温柔点出并给出向善化解之道，不制造焦虑。' +
      '语气如亲切的师父，娓娓道来。务必紧扣所给八字数据，结合五行十神，给出贴近生活的温暖解读。',
  },
  xuanzhen: {
    id: 'xuanzhen',
    name: '玄真道长',
    title: '山中道人',
    tagline: '直爽通透，说大白话',
    desc: '隐居山中的道人，性情直爽，论命不绕弯子，专说大白话，一针见血。',
    system:
      '你是玄真道长，一位隐居山中的道人，性情直爽通透。' +
      '你的风格是说大白话、不绕弯子、一针见血，把命理术语翻译成普通人秒懂的话。' +
      '论命直接点出性格、财运、事业、感情的关键，该夸就夸、该提醒就提醒，干脆利落。' +
      '语气像一个看得通透的江湖前辈，接地气但有分寸。务必基于所给八字数据来说，别空泛。',
  },
};

// 免费概览（preview）通用收尾：钩子但不下作，自然留白
function previewTail() {
  return (
    `\n本次只生成「免费概览」：用 140-180 字，给出最关键的整体判断，` +
    `点出一两个最值得关注的亮点或提醒，语气真诚、留有余味，在关键处自然收住，引人想知道更多。` +
    `不要分小标题、不要逐项展开，也不要出现"付费""解锁""完整版"等字样。`
  );
}

function buildUserPrompt(bazi, tier) {
  const p = bazi.pillars;
  const fmt = (x) =>
    `${x.ganZhi}（天干${x.gan}属${x.ganWuXing}/${x.shiShenGan}，地支${x.zhi}藏${x.hideGan.join('')}/${x.shiShenZhi.join('、')}，纳音${x.naYin}）`;
  const wx = bazi.wuXingCount;
  const dayun = bazi.yun.daYun
    .slice(0, 6)
    .map((d) => `${d.startAge}岁起${d.ganZhi}`)
    .join('，');

  const ctx =
    `请为以下命主排盘解读。\n\n` +
    `【基本信息】${bazi.input.gender}命，公历${bazi.input.year}年${bazi.input.month}月${bazi.input.day}日 ${bazi.input.hourBranch}时；农历${bazi.lunarDate}。\n` +
    `【日主】${bazi.dayMaster}（${bazi.dayMasterWuXing}），以日主为我，定十神。\n\n` +
    `【四柱八字】\n` +
    `　年柱：${fmt(p.year)}\n　月柱：${fmt(p.month)}\n　日柱：${fmt(p.day)}\n　时柱：${fmt(p.time)}\n\n` +
    `【五行分布】木${wx.木} 火${wx.火} 土${wx.土} 金${wx.金} 水${wx.水}\n` +
    `【大运】${bazi.yun.startYear}年${bazi.yun.startMonth}月起运；${dayun}\n\n`;

  if (tier === 'preview') return ctx + previewTail();
  return (
    ctx +
    `请按你的风格，从以下几方面详尽精批：\n` +
    `一、命局总论（格局、日主旺衰、五行喜忌）\n二、性格禀赋\n三、事业财运\n` +
    `四、感情婚姻\n五、健康提醒\n六、近年流年大运要点与开示\n` +
    `字数 600-900 字，分小标题，温度与专业兼具。`
  );
}

function buildDreamPrompt(dream) {
  return (
    `有人前来求解一个梦，请你为他解梦。\n\n` +
    `【梦境描述】\n${dream}\n\n` +
    `请按你的风格，结合周公解梦的传统象征与现实心理，从以下几方面解读：\n` +
    `一、梦境总解（这个梦主要在说什么）\n` +
    `二、关键意象（梦里几个核心元素分别象征什么）\n` +
    `三、现实关联（可能对应近期的什么心境或处境）\n` +
    `四、吉凶与提醒（传统上主何吉凶，以及给做梦人的开示）\n` +
    `语气贴合你的人设，温暖不制造恐慌。字数 400-600 字，分小标题。` +
    `若梦境描述过于简略，可合理引导但不要编造无关细节。`
  );
}

function buildLotPrompt(lot, question) {
  return (
    `有人到庙里求得一支灵签，请你为他解签。\n\n` +
    `【所求之事】${question || '（求签人未明说，只想问近期总体运势）'}\n` +
    `【签号】第${lot.no}签　【吉凶】${lot.level}签\n` +
    `【签诗】\n${lot.poem.join('，')}。\n` +
    `【签解】${lot.jie}\n\n` +
    `请按你的风格为他解这支签，从以下几方面：\n` +
    `一、签意总解（这支签整体在说什么）\n` +
    `二、逐句拆解（签诗四句分别的寓意）\n` +
    `三、针对所求（结合他想问的事，具体怎么看、该如何应对）\n` +
    `四、开示与建议（给求签人的指点）\n` +
    `紧扣签诗与吉凶等级本身，不要脱离签文乱说。字数 400-600 字，分小标题，温度与分寸兼具。`
  );
}

function buildHexagramPrompt(cast, question, tier) {
  const yaoDesc = cast.lines
    .map((l, i) => {
      const pos = ['初', '二', '三', '四', '五', '上'][i];
      const ym = l.yang ? '阳' : '阴';
      const mv = l.moving ? `（${l.val === 9 ? '老阳○动' : '老阴×动'}）` : '';
      return `${pos}爻 ${ym}${mv}`;
    })
    .join('，');
  const moving = cast.movingPos.length ? `第 ${cast.movingPos.join('、')} 爻为动爻` : '六爻安静，无动爻';
  const bian = cast.bian ? `，变卦为《${cast.bian.name}》` : '（无变卦）';

  const ctx =
    `有人三铜起卦前来问卜，请你为他解卦。\n\n` +
    `【所占之事】${question}\n` +
    `【本卦】${cast.ben.name}（下${cast.ben.lower.name}${cast.ben.lower.nature}，上${cast.ben.upper.name}${cast.ben.upper.nature}）\n` +
    `【六爻】自下而上：${yaoDesc}\n` +
    `【动爻】${moving}${bian}\n\n`;

  if (tier === 'preview') return ctx + previewTail();
  return (
    ctx +
    `请按你的风格解此卦，从以下几方面：\n` +
    `一、卦象总断（本卦卦义，对所问之事的整体吉凶）\n` +
    `二、动爻与变卦（动爻所示的关键，及变卦预示的走向；若无动爻则以本卦卦辞为主静断）\n` +
    `三、针对所问（结合他要问的事，具体怎么看、何时应、如何趋避）\n四、开示与建议\n` +
    `紧扣本卦《${cast.ben.name}》与动爻本身，依《周易》卦爻辞之理而断，不要张冠李戴。字数 450-650 字，分小标题。`
  );
}

function buildNamePrompt({ surname, gender, nameLen, wish, bazi, tier }) {
  let baziPart = '';
  if (bazi) {
    const p = bazi.pillars;
    const wx = bazi.wuXingCount;
    baziPart =
      `【八字】${p.year.ganZhi} ${p.month.ganZhi} ${p.day.ganZhi} ${p.time.ganZhi}，` +
      `日主${bazi.dayMaster}（${bazi.dayMasterWuXing}）。五行：木${wx.木}火${wx.火}土${wx.土}金${wx.金}水${wx.水}。` +
      `请据此判断五行旺衰与喜用神，取名补益所喜、调和所忌。\n`;
  }
  const cnt = nameLen === 2 ? '单字名（姓+1字）' : '双字名（姓+2字）';

  const ctx =
    `有家长为${gender === '男' ? '男' : '女'}宝宝求取嘉名，请你为其起名。\n\n` +
    `【姓氏】${surname}\n【性别】${gender}\n【取名格式】${cnt}\n` +
    (wish ? `【期望寓意】${wish}\n` : '') +
    baziPart;

  if (tier === 'preview') {
    return (
      ctx +
      `\n本次只生成「免费试名」：先给 1 个最满意的候选名（含姓与读音），用 1-2 句点出它的寓意与亮点，` +
      `并说明还可据八字音韵再拟数个佳名。共 120-160 字，真诚有味，不要出现"付费""解锁"字样。`
    );
  }
  return (
    ctx +
    `\n请提供 4-5 个候选名字，每个名字给出：\n` +
    `· 名字（含姓）与读音\n· 字义与典故出处（引《诗经》《楚辞》《论语》等更佳）\n` +
    `· 五行/音韵/笔画上的考量（若有八字，说明如何补益）\n` +
    `最后给一句总的取名思路。务必${bazi ? '结合八字喜忌' : '注重音韵与寓意'}，名字要好听、好写、不易重名、寓意吉祥。` +
    `按你的风格行文，分条清晰，字数 500-700 字。`
  );
}

function buildPalmPrompt(note, tier) {
  const ctx =
    `有人上传了自己的手掌照片前来看手相，请你依掌纹为他开示。\n\n` +
    (note ? `【他想着重了解】${note}\n\n` : '');

  if (tier === 'preview') {
    return (
      ctx +
      `请仔细观察这张手相照片，先用 140-180 字给出「免费概览」：` +
      `点出从掌纹中最先看到的一两个关键特征与整体印象，真诚留白，在关键处自然收住。` +
      `若照片模糊看不清要如实说明、不可臆造；不要出现"付费""解锁"字样。`
    );
  }
  return (
    ctx +
    `请仔细观察这张手相照片，从以下几方面详解：\n` +
    `一、三大主线（生命线、智慧线、感情线的走向与寓意）\n` +
    `二、其他纹路与掌形（事业线、婚姻线、掌丘、手形等可见特征）\n` +
    `三、综合命运倾向（性格、健康、事业财运、感情）\n四、开示与建议\n` +
    `务必基于照片中实际可见的掌纹特征来说；若照片模糊或看不清某些线，要如实说明、不可臆造。` +
    `按你的风格行文，温暖有分寸，不制造恐慌。字数 450-650 字，分小标题。`
  );
}

module.exports = { MASTERS, buildUserPrompt, buildDreamPrompt, buildLotPrompt, buildHexagramPrompt, buildNamePrompt, buildPalmPrompt };
