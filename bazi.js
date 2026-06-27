const { Solar } = require('lunar-javascript');

const GAN_WUXING = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
};

const SHICHEN_TO_HOUR = {
  子: 0, 丑: 2, 寅: 4, 卯: 6, 辰: 8, 巳: 10,
  午: 12, 未: 14, 申: 16, 酉: 18, 戌: 20, 亥: 22,
};

function pillar(gan, zhi, hideGan, shiShenGan, shiShenZhi, naYin) {
  return {
    gan,
    zhi,
    ganZhi: gan + zhi,
    ganWuXing: GAN_WUXING[gan],
    hideGan,
    shiShenGan,
    shiShenZhi,
    naYin,
  };
}

// gender: 1 = 男, 0 = 女
function computeBazi({ year, month, day, hourBranch, gender }) {
  const hour = SHICHEN_TO_HOUR[hourBranch];
  if (hour === undefined) throw new Error('非法时辰: ' + hourBranch);

  const solar = Solar.fromYmdHms(year, month, day, hour, 0, 0);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const pillars = {
    year: pillar(ec.getYearGan(), ec.getYearZhi(), ec.getYearHideGan(),
      ec.getYearShiShenGan(), ec.getYearShiShenZhi(), ec.getYearNaYin()),
    month: pillar(ec.getMonthGan(), ec.getMonthZhi(), ec.getMonthHideGan(),
      ec.getMonthShiShenGan(), ec.getMonthShiShenZhi(), ec.getMonthNaYin()),
    day: pillar(ec.getDayGan(), ec.getDayZhi(), ec.getDayHideGan(),
      ec.getDayShiShenGan(), ec.getDayShiShenZhi(), ec.getDayNaYin()),
    time: pillar(ec.getTimeGan(), ec.getTimeZhi(), ec.getTimeHideGan(),
      ec.getTimeShiShenGan(), ec.getTimeShiShenZhi(), ec.getTimeNaYin()),
  };

  // 五行统计：天干各算1，地支藏干各算1
  const wuXingCount = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const key of ['year', 'month', 'day', 'time']) {
    const p = pillars[key];
    wuXingCount[p.ganWuXing]++;
    for (const hg of p.hideGan) wuXingCount[GAN_WUXING[hg]]++;
  }

  // 大运
  const yun = ec.getYun(gender);
  const daYunList = yun.getDaYun().slice(1, 9).map((d) => ({
    ganZhi: d.getGanZhi(),
    startAge: d.getStartAge(),
    startYear: d.getStartYear(),
  }));

  return {
    input: { year, month, day, hourBranch, gender: gender === 1 ? '男' : '女' },
    lunarDate: lunar.toString(),
    dayMaster: ec.getDayGan(),
    dayMasterWuXing: GAN_WUXING[ec.getDayGan()],
    pillars,
    wuXingCount,
    yun: {
      startYear: yun.getStartYear(),
      startMonth: yun.getStartMonth(),
      daYun: daYunList,
    },
  };
}

module.exports = { computeBazi, SHICHEN_TO_HOUR };
