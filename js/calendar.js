/* V3 历法适配层：只从本地 lunar.js 读取历法数据。 */
window.V3Calendar = (() => {
  function parseYmd(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const date = new Date(y, mo - 1, d, 12, 0, 0, 0);
    return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
  }
  function formatYmd(date) {
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  }
  function addDays(ymd, n) {
    const d = parseYmd(ymd);
    if (!d) return '';
    d.setDate(d.getDate() + n);
    return formatYmd(d);
  }
  function daysBetween(start, end) {
    const a = parseYmd(start), b = parseYmd(end);
    if (!a || !b) return NaN;
    return Math.round((b - a) / 86400000);
  }

  function snapshot(ymd) {
    try {
      const date = parseYmd(ymd);
      if (!date) throw new Error('日期格式无效');
      const solar = Solar.fromYmd(date.getFullYear(), date.getMonth()+1, date.getDate());
      const lunar = solar.getLunar();
      const rawMonth = lunar.getMonth();
      const monthNo = Math.abs(rawMonth);
      const monthObj = LunarMonth.fromYm(lunar.getYear(), rawMonth);
      if (!monthObj) throw new Error('无法取得农历月份信息');
      const monthDays = monthObj.getDayCount();
      const xiu = lunar.getXiu();
      const tianShen = lunar.getDayTianShen();
      const dayYi = lunar.getDayYi() || [];
      const dayJi = lunar.getDayJi() || [];

      return {
        solar: ymd,
        weekday: solar.getWeekInChinese(),
        constellation: solar.getXingZuo(),
        lunarText: `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
        lunarFullText: lunar.toString(),
        lunarYear: lunar.getYear(),
        lunarMonth: monthNo,
        lunarMonthRaw: rawMonth,
        lunarDay: lunar.getDay(),
        lunarCode: monthNo * 100 + lunar.getDay(),
        isLeapMonth: rawMonth < 0,
        monthDays,
        isBigMonth: monthDays === 30,
        yearZodiac: lunar.getYearShengXiao(),
        yearGanZhi: lunar.getYearInGanZhi(),
        monthGanZhi: lunar.getMonthInGanZhi(),
        dayGanZhi: lunar.getDayInGanZhi(),
        dayBranch: lunar.getDayZhi(),
        dayZodiac: lunar.getDayShengXiao(),
        clashZodiac: lunar.getDayChongShengXiao(),
        jieQi: lunar.getJieQi() || '',
        isJieQi: !!lunar.getJieQi(),
        jianChu: lunar.getZhiXing(),
        tianShen,
        tianShenType: lunar.getDayTianShenType(),
        tianShenLuck: lunar.getDayTianShenLuck(),
        xiu,
        xiuLuck: lunar.getXiuLuck(),
        xiuSong: lunar.getXiuSong(),
        dayYi,
        dayJi,
        marriageYi: dayYi.includes('嫁娶'),
        marriageJi: dayJi.includes('嫁娶')
      };
    } catch (error) {
      return { solar: ymd, error: error.message };
    }
  }

  return { parseYmd, formatYmd, addDays, daysBetween, snapshot };
})();
