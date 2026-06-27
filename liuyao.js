// 六爻：三铜起卦。每爻掷三枚铜钱，背为阳(3)、字为阴(2)，三钱之和定爻：
// 6 老阴(×动)、7 少阳、8 少阴、9 老阳(○动)。动爻变出之卦为变卦。

// 八卦：下到上三爻 [初,中,上]，阳=1 阴=0
const TRIGRAMS = {
  '111': { name: '乾', nature: '天', sym: '☰' },
  '110': { name: '兑', nature: '泽', sym: '☱' },
  '101': { name: '离', nature: '火', sym: '☲' },
  '100': { name: '震', nature: '雷', sym: '☳' },
  '011': { name: '巽', nature: '风', sym: '☴' },
  '010': { name: '坎', nature: '水', sym: '☵' },
  '001': { name: '艮', nature: '山', sym: '☶' },
  '000': { name: '坤', nature: '地', sym: '☷' },
};

// 64 卦表：键 = 下卦name + 上卦name
const HEXAGRAMS = {
  乾乾: '乾为天', 兑乾: '泽天夬', 离乾: '火天大有', 震乾: '雷天大壮', 巽乾: '风天小畜', 坎乾: '水天需', 艮乾: '山天大畜', 坤乾: '地天泰',
  乾兑: '天泽履', 兑兑: '兑为泽', 离兑: '火泽睽', 震兑: '雷泽归妹', 巽兑: '风泽中孚', 坎兑: '水泽节', 艮兑: '山泽损', 坤兑: '地泽临',
  乾离: '天火同人', 兑离: '泽火革', 离离: '离为火', 震离: '雷火丰', 巽离: '风火家人', 坎离: '水火既济', 艮离: '山火贲', 坤离: '地火明夷',
  乾震: '天雷无妄', 兑震: '泽雷随', 离震: '火雷噬嗑', 震震: '震为雷', 巽震: '风雷益', 坎震: '水雷屯', 艮震: '山雷颐', 坤震: '地雷复',
  乾巽: '天风姤', 兑巽: '泽风大过', 离巽: '火风鼎', 震巽: '雷风恒', 巽巽: '巽为风', 坎巽: '水风井', 艮巽: '山风蛊', 坤巽: '地风升',
  乾坎: '天水讼', 兑坎: '泽水困', 离坎: '火水未济', 震坎: '雷水解', 巽坎: '风水涣', 坎坎: '坎为水', 艮坎: '山水蒙', 坤坎: '地水师',
  乾艮: '天山遁', 兑艮: '泽山咸', 离艮: '火山旅', 震艮: '雷山小过', 巽艮: '风山渐', 坎艮: '水山蹇', 艮艮: '艮为山', 坤艮: '地山谦',
  乾坤: '天地否', 兑坤: '泽地萃', 离坤: '火地晋', 震坤: '雷地豫', 巽坤: '风地观', 坎坤: '水地比', 艮坤: '山地剥', 坤坤: '坤为地',
};

function hexName(lines) {
  // lines: 6 个 {yang:bool}，自初爻(0)到上爻(5)
  const lower = lines.slice(0, 3).map((l) => (l.yang ? '1' : '0')).join('');
  const upper = lines.slice(3, 6).map((l) => (l.yang ? '1' : '0')).join('');
  const lo = TRIGRAMS[lower], up = TRIGRAMS[upper];
  return { name: HEXAGRAMS[lo.name + up.name], lower: lo, upper: up };
}

function castHexagram() {
  const lines = [];
  for (let i = 0; i < 6; i++) {
    // 三枚铜钱，背(阳)概率 0.5，记背数 b ∈ 0..3 → 值 6+b
    let backs = 0;
    for (let c = 0; c < 3; c++) if (Math.random() < 0.5) backs++;
    const val = 6 + backs; // 6老阴 7少阳 8少阴 9老阳
    lines.push({ val, yang: val % 2 === 1, moving: val === 6 || val === 9 });
  }
  const ben = hexName(lines);
  const movingPos = lines.map((l, i) => (l.moving ? i + 1 : 0)).filter(Boolean);

  let bian = null;
  if (movingPos.length) {
    const changed = lines.map((l) => (l.moving ? { yang: !l.yang } : { yang: l.yang }));
    bian = hexName(changed);
  }

  return {
    lines, // 初→上
    ben: { name: ben.name, lower: ben.lower, upper: ben.upper },
    bian: bian ? { name: bian.name } : null,
    movingPos,
  };
}

module.exports = { castHexagram };
