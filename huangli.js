const { Solar } = require('lunar-javascript');

function getHuangLi({ year, month, day }) {
  const solar = Solar.fromYmd(year, month, day);
  const d = solar.getLunar();
  const week = '日一二三四五六'[solar.getWeek()];

  return {
    solar: { year, month, day, week: '星期' + week },
    lunar: d.toString(),
    lunarMonthDay: d.getMonthInChinese() + '月' + d.getDayInChinese(),
    ganZhi: {
      year: d.getYearInGanZhi(),
      month: d.getMonthInGanZhi(),
      day: d.getDayInGanZhi(),
    },
    shengXiao: d.getYearShengXiao(),
    yi: d.getDayYi(),
    ji: d.getDayJi(),
    zhiShen: d.getZhiXing(),
    chong: d.getDayChongShengXiao(),
    chongGanZhi: d.getDayChongDesc(),
    sha: '煞' + d.getDaySha(),
    naYin: d.getDayNaYin(),
    position: {
      xi: d.getDayPositionXiDesc(),
      cai: d.getDayPositionCaiDesc(),
      fu: d.getDayPositionFuDesc(),
    },
    pengZu: [d.getPengZuGan(), d.getPengZuZhi()],
    jiShen: d.getDayJiShen(),
    xiongSha: d.getDayXiongSha(),
    xiu: d.getXiu() + d.getZheng() + d.getAnimal(),
    jieQi: d.getJieQi() || '',
  };
}

module.exports = { getHuangLi };
