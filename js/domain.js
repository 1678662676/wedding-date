/* V3 领域数据：所有民俗口径集中于此，规则代码不重复定义数据。 */
window.V3Domain = (() => {
  const ZODIACS = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
  const BRANCHES = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  const BRANCH_TO_ZODIAC = Object.fromEntries(BRANCHES.map((b, i) => [b, ZODIACS[i]]));

  // 沿用原系统的男女忌婚年表。索引为本人生肖序号，值为忌婚年地支。
  const MAN_TABOO_BRANCH = ['未','申','酉','戌','亥','子','丑','寅','卯','辰','巳','午'];
  const WOMAN_TABOO_BRANCH = ['卯','寅','丑','子','亥','戌','酉','申','未','午','巳','辰'];

  // 女方大利月 / 小利月。
  // 大利月：正七鸡兔，二八虎猴，三九蛇猪，四十龙狗，五十一牛羊，六腊鼠马。
  // 小利月：鼠马正七月，蛇猪在二八，三九虎与猴，四十牛羊佳，龙狗五十一，鸡兔在六腊。
  const BIG_LUCK_MONTHS = [
    { months:[1,7], zodiacs:['鸡','兔'] },
    { months:[2,8], zodiacs:['虎','猴'] },
    { months:[3,9], zodiacs:['蛇','猪'] },
    { months:[4,10], zodiacs:['龙','狗'] },
    { months:[5,11], zodiacs:['牛','羊'] },
    { months:[6,12], zodiacs:['鼠','马'] }
  ];
  const SMALL_LUCK_MONTHS = [
    { months:[1,7], zodiacs:['鼠','马'] },
    { months:[2,8], zodiacs:['蛇','猪'] },
    { months:[3,9], zodiacs:['虎','猴'] },
    { months:[4,10], zodiacs:['牛','羊'] },
    { months:[5,11], zodiacs:['龙','狗'] },
    { months:[6,12], zodiacs:['鸡','兔'] }
  ];

  const DEFAULT_BAD_LUNAR_DAYS = [1,3,7,13,14,15,23,27];

  const ZHOUTANG_ORDER = ['夫','姑','堂','翁','弟','灶','妇','厨'];
  const ZHOUTANG_GOOD = ['堂','弟','灶','厨'];
  const BAIHU_ORDER = ['灶','堂','床','死','睡','门','路','厨'];
  const BAIHU_SAFE = ['死','睡','厨','灶'];
  const BAIHU_ADVICE = {
    床:'新房床位避开对应煞方；若当地有相关习俗，可另择安床时辰。',
    门:'婚礼当天尽量改由其他门进出，避免把仪式动线设在该门。',
    路:'婚礼车队与主要动线尽量避开对应路线。',
    堂:'仪式位置避开堂屋对应方位。',
    灶:'婚礼主要仪式期间暂不使用对应灶位。',
    死:'该位在本表中不构成实际阻碍。',
    睡:'该位在本表中不构成实际阻碍。',
    厨:'该位在本表中视为安全位。'
  };

  // “建除十二神”采用系统明确口径：吉位加分，平位放行，凶位可过滤。
  const JIANCHU = {
    建:{ luck:'凶', summary:'主开创与变动，婚嫁取其不稳，默认不选。' },
    除:{ luck:'吉', summary:'除旧布新，婚嫁可用。' },
    满:{ luck:'凶', summary:'物极则反，婚嫁默认不选。' },
    平:{ luck:'平', summary:'平稳普通，可作备选。' },
    定:{ luck:'吉', summary:'稳定牢固，婚嫁可用。' },
    执:{ luck:'吉', summary:'坚守长久，婚嫁可用。' },
    破:{ luck:'凶', summary:'破损离散，婚嫁默认不选。' },
    危:{ luck:'平', summary:'需谨慎，按平位放行但不加分。' },
    成:{ luck:'吉', summary:'成就圆满，婚嫁可用。' },
    收:{ luck:'凶', summary:'收敛束缚，婚嫁默认不选。' },
    开:{ luck:'吉', summary:'开启通达，婚嫁可用。' },
    闭:{ luck:'凶', summary:'封闭阻碍，婚嫁默认不选。' }
  };

  const TIANSHEN = {
    青龙:{ type:'黄道', summary:'主吉庆与贵人助力。' },
    明堂:{ type:'黄道', summary:'主光明通达。' },
    金匮:{ type:'黄道', summary:'主稳固与财禄。' },
    天德:{ type:'黄道', summary:'主和合与化解。' },
    玉堂:{ type:'黄道', summary:'主贵人和顺。' },
    司命:{ type:'黄道', summary:'主平安顺遂。' },
    天刑:{ type:'黑道', summary:'主刑克争执。' },
    朱雀:{ type:'黑道', summary:'主口舌是非。' },
    白虎:{ type:'黑道', summary:'主冲突与不利。' },
    天牢:{ type:'黑道', summary:'主阻滞束缚。' },
    玄武:{ type:'黑道', summary:'主暗耗隔阂。' },
    勾陈:{ type:'黑道', summary:'主纠缠反复。' }
  };

  function zodiacOfBranch(branch) { return BRANCH_TO_ZODIAC[branch] || ''; }
  function luckMonth(womanZodiac, month) {
    if (BIG_LUCK_MONTHS.some(x => x.months.includes(month) && x.zodiacs.includes(womanZodiac))) return '大利月';
    if (SMALL_LUCK_MONTHS.some(x => x.months.includes(month) && x.zodiacs.includes(womanZodiac))) return '小利月';
    return '普通月';
  }
  function cyclePosition(order, lunarDay, isBigMonth) {
    const index = isBigMonth ? (lunarDay - 1) % 8 : (7 - ((lunarDay - 1) % 8)) % 8;
    return order[index];
  }

  return {
    ZODIACS, BRANCHES, BRANCH_TO_ZODIAC,
    MAN_TABOO_BRANCH, WOMAN_TABOO_BRANCH,
    BIG_LUCK_MONTHS, SMALL_LUCK_MONTHS, DEFAULT_BAD_LUNAR_DAYS,
    ZHOUTANG_ORDER, ZHOUTANG_GOOD, BAIHU_ORDER, BAIHU_SAFE, BAIHU_ADVICE,
    JIANCHU, TIANSHEN,
    zodiacOfBranch, luckMonth, cyclePosition
  };
})();
