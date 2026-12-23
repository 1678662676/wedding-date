/* V3 规则注册表：规则元数据、计算函数和展示说明放在同一个对象中。 */
window.V3Rules = (() => {
  const D = V3Domain;

  function zhouTang(cal, settings) {
    const position = D.cyclePosition(D.ZHOUTANG_ORDER, cal.lunarDay, cal.isBigMonth);
    const naturallyGood = D.ZHOUTANG_GOOD.includes(position);
    const relaxed = settings.relaxElders && ['翁','姑'].includes(position);
    return { position, pass: naturallyGood || relaxed, relaxed };
  }
  function baiHu(cal) {
    const position = D.cyclePosition(D.BAIHU_ORDER, cal.lunarDay, cal.isBigMonth);
    return {
      position,
      hasWarning: !D.BAIHU_SAFE.includes(position),
      advice: D.BAIHU_ADVICE[position] || '建议结合当地习俗判断。'
    };
  }
  function inLunarMonthRange(month, start, end) {
    if (!start || !end) return true;
    return start <= end ? month >= start && month <= end : month >= start || month <= end;
  }
  function luckMonth(cal, ctx) { return D.luckMonth(ctx.derived.womanZodiac, cal.lunarMonth); }

  const filters = [
    {
      id:'manualSolar', name:'手动排除阳历日期', group:'个人限制',
      brief:'主动排除已确定不能举办婚礼的日期。',
      algorithm:'当天阳历在排除列表中时淘汰。', source:'用户输入',
      evaluate(cal, cfg, ctx) {
        const hit = ctx.settings.excludedSolar.includes(cal.solar);
        return { verdict:hit?'fail':'pass', headline:hit?'在手动排除列表中':'不在手动排除列表中', inputs:[['当天',cal.solar],['排除列表',ctx.settings.excludedSolar.join('、')||'空']] };
      }
    },
    {
      id:'manualLunar', name:'手动排除农历日期', group:'个人限制',
      brief:'按农历月日排除纪念日、忌日等。',
      algorithm:'农历编码（月×100+日）在排除列表中时淘汰。', source:'用户输入',
      evaluate(cal, cfg, ctx) {
        const hit = ctx.settings.excludedLunar.includes(cal.lunarCode);
        return { verdict:hit?'fail':'pass', headline:hit?'命中手动排除的农历日期':'未命中手动排除日期', inputs:[['当天编码',cal.lunarCode],['排除列表',ctx.settings.excludedLunar.join('、')||'空']] };
      }
    },
    {
      id:'badLunarDay', name:'固定婚嫁忌日', group:'传统禁忌',
      brief:'按选定民俗口径排除一组固定农历日。',
      algorithm:'农历“日”命中配置的忌日集合时淘汰。', source:'原系统民俗口径',
      evaluate(cal, cfg) {
        const list = cfg.badDays || D.DEFAULT_BAD_LUNAR_DAYS;
        const hit = list.includes(cal.lunarDay);
        return { verdict:hit?'fail':'pass', headline:hit?`农历${cal.lunarDay}日属于配置的忌日`:'未命中固定忌日', inputs:[['农历日',cal.lunarDay],['忌日集合',list.join('、')]] };
      }
    },
    {
      id:'jieQi', name:'节气交接日', group:'传统禁忌',
      brief:'部分择日口径避开二十四节气交接当天。',
      algorithm:'当天存在节气名称时淘汰。此项并非所有地区通用，平衡模式默认关闭。', source:'可选民俗口径',
      evaluate(cal) {
        return { verdict:cal.isJieQi?'fail':'pass', headline:cal.isJieQi?`当天为节气「${cal.jieQi}」`:'当天不是节气交接日', inputs:[['节气',cal.jieQi||'无']] };
      }
    },
    {
      id:'lunarMonthRange', name:'限定农历月份', group:'个人限制',
      brief:'只在指定农历月份内挑选。未填写时自动通过。',
      algorithm:'农历月不在起止区间时淘汰；支持跨年区间，例如十一月至二月。', source:'用户输入',
      evaluate(cal, cfg, ctx) {
        const s=ctx.settings.lunarMonthStart, e=ctx.settings.lunarMonthEnd;
        const pass=inLunarMonthRange(cal.lunarMonth,s,e);
        return { verdict:pass?'pass':'fail', headline:(!s||!e)?'未限定农历月份':(pass?'在限定月份内':'不在限定月份内'), inputs:[['当天农历月',cal.lunarMonth],['限定范围',(!s||!e)?'不限':`${s}月至${e}月`]] };
      }
    },
    {
      id:'tabooYear', name:'新人忌婚年', group:'生肖关系',
      brief:'按双方生肖判断当天所属农历年是否为忌婚年。',
      algorithm:'当天农历年生肖命中任一方忌婚生肖时淘汰。', source:'原系统男女忌婚年表',
      evaluate(cal, cfg, ctx) {
        const hitMan=cal.yearZodiac===ctx.derived.manTabooYear;
        const hitWoman=cal.yearZodiac===ctx.derived.womanTabooYear;
        return { verdict:(hitMan||hitWoman)?'fail':'pass', headline:hitMan?'命中男方忌婚年':(hitWoman?'命中女方忌婚年':'未犯双方忌婚年'), inputs:[['当天农历年生肖',cal.yearZodiac],['男方忌',ctx.derived.manTabooYear],['女方忌',ctx.derived.womanTabooYear]] };
      }
    },
    {
      id:'coupleClash', name:'避开日冲新人生肖', group:'生肖关系',
      brief:'排除当天日支直接冲男方或女方生肖的日期。',
      algorithm:'lunar.js 计算的当日“冲生肖”若等于任一新人生肖，则淘汰。', source:'lunar.js 日冲数据',
      evaluate(cal, cfg, ctx) {
        const who=[];
        if(cal.clashZodiac===ctx.derived.manZodiac) who.push('男方');
        if(cal.clashZodiac===ctx.derived.womanZodiac) who.push('女方');
        return { verdict:who.length?'fail':'pass', headline:who.length?`当天冲${who.join('和')}生肖`:'当天不冲双方生肖', inputs:[['当天冲',cal.clashZodiac],['男方生肖',ctx.derived.manZodiac],['女方生肖',ctx.derived.womanZodiac]] };
      }
    },
    {
      id:'familyClash', name:'避开日冲重要长辈', group:'生肖关系',
      brief:'可选填双方父母或其他重要长辈生肖，避开当天直接相冲。',
      algorithm:'当天“冲生肖”出现在重要长辈生肖列表中时淘汰；未选择长辈生肖时自动通过。', source:'lunar.js 日冲数据 + 用户选择',
      evaluate(cal, cfg, ctx) {
        const family=ctx.settings.familyZodiacs||[];
        const hit=family.includes(cal.clashZodiac);
        return { verdict:hit?'fail':'pass', headline:hit?`当天冲重要长辈生肖「${cal.clashZodiac}」`:(family.length?'当天不冲已选择的长辈生肖':'未设置重要长辈生肖'), inputs:[['当天冲',cal.clashZodiac],['需避冲生肖',family.join('、')||'未设置']] };
      }
    },
    {
      id:'zhouTang', name:'嫁娶周堂', group:'婚嫁专用',
      brief:'按农历日与大小月顺逆推周堂位。',
      algorithm:'大月从“夫”顺数，小月从“厨”逆数；堂、弟、灶、厨为通过位，翁姑可单独放宽。', source:'嫁娶周堂表',
      evaluate(cal, cfg, ctx) {
        const z=zhouTang(cal,ctx.settings); const b=baiHu(cal);
        return { verdict:z.pass?'pass':'fail', headline:z.pass?`周堂落「${z.position}」${z.relaxed?'（已放宽）':''}`:`周堂落「${z.position}」，不在通过位`, inputs:[['月份',cal.isBigMonth?'大月30天':'小月29天'],['周堂位',z.position],['白虎位',b.position]], note:b.hasWarning?`白虎位提示：${b.advice}`:'白虎位未形成额外提示', extra:{zhouTang:z,baiHu:b} };
      }
    },
    {
      id:'marriageJi', name:'黄历“忌嫁娶”', group:'黄历日课',
      brief:'黄历当日明确列出“忌嫁娶”时排除。',
      algorithm:'读取 lunar.js 当日“忌”列表；包含“嫁娶”即淘汰。', source:'lunar.js 当日宜忌',
      evaluate(cal) {
        return { verdict:cal.marriageJi?'fail':'pass', headline:cal.marriageJi?'当日黄历明确“忌嫁娶”':'当日“忌”中不含嫁娶', inputs:[['当日忌',cal.dayJi.join('、')||'无']] };
      }
    },
    {
      id:'tianShenFilter', name:'十二值神黑道过滤', group:'黄历日课',
      brief:'严格模式可直接排除黑道值神日。',
      algorithm:'由 lunar.js 根据月支与日支推当天值神；值神类型为黑道时淘汰。', source:'lunar.js getDayTianShen',
      evaluate(cal) {
        const pass=cal.tianShenLuck==='吉';
        return { verdict:pass?'pass':'fail', headline:`${cal.tianShen}为${cal.tianShenType}${pass?'，通过':'，严格口径不选'}`, inputs:[['值神',cal.tianShen],['类型',cal.tianShenType],['吉凶',cal.tianShenLuck]] };
      }
    },
    {
      id:'jianChuFilter', name:'建除十二神凶位过滤', group:'黄历日课',
      brief:'排除本系统定义为凶位的建除日。',
      algorithm:'读取 lunar.js 的建除值，再按系统公开的吉/平/凶表判断；凶位淘汰。', source:'lunar.js 建除值 + V3公开分类表',
      evaluate(cal) {
        const item=D.JIANCHU[cal.jianChu]||{luck:'平',summary:'未定义，按平位处理。'};
        return { verdict:item.luck==='凶'?'fail':'pass', headline:`${cal.jianChu}日为${item.luck}位：${item.summary}`, inputs:[['建除',cal.jianChu],['分类',item.luck]] };
      }
    },
    {
      id:'xiuFilter', name:'二十八宿凶宿过滤', group:'黄历日课',
      brief:'严格模式可直接排除 lunar.js 判为凶的星宿。',
      algorithm:'使用 lunar.js 的当日星宿与吉凶；凶宿淘汰。', source:'lunar.js getXiuLuck',
      evaluate(cal) {
        return { verdict:cal.xiuLuck==='吉'?'pass':'fail', headline:`${cal.xiu}宿为${cal.xiuLuck}宿`, inputs:[['星宿',cal.xiu],['吉凶',cal.xiuLuck]], note:cal.xiuSong };
      }
    }
  ];

  const scores = [
    {
      id:'marriageYiScore', name:'黄历宜嫁娶', group:'黄历日课', maxWeight:2,
      brief:'当日黄历“宜”中包含嫁娶，优先加分。', algorithm:'包含“嫁娶”时加配置权重，否则不加分。', source:'lunar.js 当日宜忌',
      evaluate(cal,cfg){ const hit=cal.marriageYi; const w=cfg.weight??2; return { verdict:hit?'add':'neutral', points:hit?w:0, headline:hit?`当日宜嫁娶，+${w}分`:'当日“宜”中没有嫁娶，不加分', inputs:[['当日宜',cal.dayYi.join('、')||'无']] }; }
    },
    {
      id:'luckMonthScore', name:'女方利月', group:'婚嫁专用', maxWeight:2,
      brief:'按女方生肖和农历月判断大利月、小利月。', algorithm:'大利月加大权重，小利月加小权重，普通月不加。', source:'女方利月表',
      evaluate(cal,cfg,ctx){ const type=luckMonth(cal,ctx); const big=cfg.weight??2, small=cfg.smallWeight??1; const p=type==='大利月'?big:(type==='小利月'?small:0); return { verdict:p?'add':'neutral', points:p, headline:p?`${type}，+${p}分`:'普通月，不加分', inputs:[['女方生肖',ctx.derived.womanZodiac],['农历月',cal.lunarMonth],['判定',type]], extra:{luckMonth:type} }; }
    },
    {
      id:'tianShenScore', name:'黄道值神', group:'黄历日课', maxWeight:1,
      brief:'当天为黄道吉神时加分。', algorithm:'lunar.js 判断值神吉凶；黄道吉神加配置权重。', source:'lunar.js getDayTianShen',
      evaluate(cal,cfg){ const hit=cal.tianShenLuck==='吉', w=cfg.weight??1; return { verdict:hit?'add':'neutral', points:hit?w:0, headline:hit?`${cal.tianShen}为黄道吉神，+${w}分`:`${cal.tianShen}为黑道值神，不加分`, inputs:[['值神',cal.tianShen],['类型',cal.tianShenType]] }; }
    },
    {
      id:'jianChuScore', name:'建除吉位', group:'黄历日课', maxWeight:1,
      brief:'建除十二神属于吉位时加分。', algorithm:'按公开分类表，吉位加分，平位和凶位不加。', source:'lunar.js 建除值 + V3公开分类表',
      evaluate(cal,cfg){ const item=D.JIANCHU[cal.jianChu]||{luck:'平'}, hit=item.luck==='吉', w=cfg.weight??1; return { verdict:hit?'add':'neutral', points:hit?w:0, headline:hit?`${cal.jianChu}为吉位，+${w}分`:`${cal.jianChu}为${item.luck}位，不加分`, inputs:[['建除',cal.jianChu],['分类',item.luck]] }; }
    },
    {
      id:'xiuScore', name:'二十八宿吉宿', group:'黄历日课', maxWeight:1,
      brief:'lunar.js 判定为吉宿时加分。', algorithm:'当日星宿吉凶为“吉”则加配置权重。', source:'lunar.js getXiuLuck',
      evaluate(cal,cfg){ const hit=cal.xiuLuck==='吉', w=cfg.weight??1; return { verdict:hit?'add':'neutral', points:hit?w:0, headline:hit?`${cal.xiu}为吉宿，+${w}分`:`${cal.xiu}为凶宿，不加分`, inputs:[['星宿',cal.xiu],['吉凶',cal.xiuLuck]], note:cal.xiuSong }; }
    },
    {
      id:'zhouTangScore', name:'周堂通过', group:'婚嫁专用', maxWeight:1,
      brief:'嫁娶周堂位通过时加分。', algorithm:'周堂落通过位或按设置放宽翁姑位时加配置权重。', source:'嫁娶周堂表',
      evaluate(cal,cfg,ctx){ const z=zhouTang(cal,ctx.settings), w=cfg.weight??1; return { verdict:z.pass?'add':'neutral', points:z.pass?w:0, headline:z.pass?`周堂落「${z.position}」，+${w}分`:`周堂落「${z.position}」，不加分`, inputs:[['周堂位',z.position]] }; }
    }
  ];

  const knowledge = {
    manualSolar:{definition:'把已经确定不能办婚礼的公历日期排除，例如场地没档期、家人不能到场。',formula:'比较 YYYY-MM-DD 字符串是否在用户排除清单中。',boundary:'这是现实约束，优先级高于所有传统吉凶。'},
    manualLunar:{definition:'按农历月日排除忌日、纪念日或当地不用的日期。',formula:'编码=农历月×100+农历日，例如五月初五为 505。',boundary:'闰月与同月共用月日编码；如需区分闰月，应改用阳历排除。'},
    badLunarDay:{definition:'用一组固定农历日作为婚嫁忌日。',formula:'取当天农历“日”，在配置集合中即不选。默认集合为 1、3、7、13、14、15、23、27。',chant:'本项采用查表法，没有全国统一口诀。',boundary:'不同地区表法差异较大，因此允许修改或关闭。'},
    jieQi:{definition:'避开二十四节气交接当天。',formula:'由本地历法库计算当天是否恰逢节气；有节气名称即命中。',chant:'节交气接，部分流派取其气场转换而避用。',boundary:'不是所有婚嫁择日流派都避节气，平衡模式默认关闭。'},
    lunarMonthRange:{definition:'只在指定农历月份内择日，常用于先定大利月再挑具体日子。',formula:'普通区间用“起始月≤当月≤结束月”；跨年区间如十一月至二月，用“当月≥11或当月≤2”。',boundary:'起止都为 0 表示不限制。'},
    tabooYear:{definition:'按男女双方生肖检查当天所属农历年是否为传统忌婚年。',formula:'男方表可理解为本人生肖顺推七位；女方按十二生肖对照表查得。计算用当天农历年生肖，因此跨春节范围会逐日变化。',chant:'男命忌婚年常用顺推七位查法；女命按鼠兔、牛虎、虎牛、兔鼠、龙猪、蛇狗、马鸡、羊猴、猴羊、鸡马、狗蛇、猪龙对照。',boundary:'属于传统年命口径，可按当地习俗关闭。'},
    coupleClash:{definition:'检查当天日支所冲生肖是否直接冲到男方或女方。',formula:'地支六冲：子午、丑未、寅申、卯酉、辰戌、巳亥；由当天日支取对冲地支，再换算生肖。',chant:'子午冲，丑未冲，寅申冲，卯酉冲，辰戌冲，巳亥冲。',boundary:'这里只判断生肖日冲，没有使用出生时辰做完整八字合婚。'},
    familyClash:{definition:'把双方父母或其他重要长辈生肖加入避冲清单。',formula:'当天所冲生肖若出现在长辈清单中，则不选。',chant:'仍使用“子午、丑未、寅申、卯酉、辰戌、巳亥”六冲表。',boundary:'长辈生肖由用户选填；不选择时不影响结果。'},
    zhouTang:{definition:'嫁娶周堂是婚嫁专用查表，按农历日和当月大小月推“夫、姑、堂、翁、弟、灶、妇、厨”八位。',formula:'大月从“夫”起，按日数顺行；小月从“厨”起，按日数逆行。堂、弟、灶、厨为系统通过位；翁、姑可按家庭情况放宽。',chant:'大月从夫向姑顺数，小月从厨向妇逆数；堂、弟、灶、厨为吉位。',boundary:'各地对翁姑位、夫妇位的处理可能不同，本系统把放宽选项明确交给用户。'},
    marriageJi:{definition:'检查黄历当日“忌”项目中是否明确写有嫁娶。',formula:'lunar.js 根据月干支和日干支查当日宜忌表；“忌”数组包含“嫁娶”即命中。',chant:'宜忌属于干支查表法，不使用一句口诀替代完整表。',boundary:'黄历宜忌版本可能因编纂口径不同而有差异，本系统固定使用随程序附带的 lunar.js 数据。'},
    tianShenFilter:{definition:'十二值神分六黄道与六黑道，用于判断日课总体吉凶。',formula:'先按月支确定青龙起位，再按日支顺布十二神：青龙、明堂、天刑、朱雀、金匮、天德、白虎、玉堂、天牢、玄武、司命、勾陈。黑道日严格模式直接排除。',chant:'六黄道：青龙、明堂、金匮、天德、玉堂、司命；其余六神为黑道。',boundary:'V3 使用月支与日支共同推算，不再使用旧版仅按日支静态对应的算法。'},
    jianChuFilter:{definition:'建除十二神也称十二建星，用月支与日支的相对位置判断当日性质。',formula:'以月支所在日为“建”，按日支顺行：建、除、满、平、定、执、破、危、成、收、开、闭。本系统凶位直接排除。',chant:'建除满平定执破危成收开闭，十二日循环。',boundary:'“危”等日的婚嫁取舍存在流派差异，本系统公开分类为吉、平、凶，可关闭过滤。'},
    xiuFilter:{definition:'二十八宿以当天对应星宿判断吉凶。',formula:'由 lunar.js 按内置星宿历表取得当天星宿，再查该宿吉凶；严格模式中凶宿直接排除。',chant:'二十八宿使用逐宿查表与宿歌，不用单一口诀概括；日期详情会展示该宿宿歌。',boundary:'不同通书对个别星宿用于婚嫁的解释可能不同，平衡模式只评分、不硬过滤。'},
    marriageYiScore:{definition:'黄历“宜”中明确出现嫁娶，是最直观的正向条件。',formula:'当日“宜”数组包含“嫁娶”时加配置分值，默认 +2。',chant:'宜嫁娶取其明确列宜；若同时在“忌”中出现，以过滤规则优先。',boundary:'只影响评分；是否硬排除由“忌嫁娶”规则决定。'},
    luckMonthScore:{definition:'女方利月按女方生肖与农历月份判断，大利月优先，小利月次之。',formula:'查生肖—月份对照表；大利月默认 +2，小利月默认 +1，普通月 +0。',chant:'大利月：正七鸡兔，二八虎猴，三九蛇猪，四十龙狗，五十一牛羊，六腊鼠马。小利月：正七龙狗，二八牛羊，三九鼠马，四十鸡兔，五冬虎猴，六腊蛇猪。',boundary:'“冬”指十一月，“腊”指十二月；本系统以女方农历年生肖查表。'},
    tianShenScore:{definition:'十二值神为黄道吉神时给予正向分数。',formula:'值神吉凶由月支和日支推得；黄道默认 +1，黑道 +0。',chant:'青龙、明堂、金匮、天德、玉堂、司命为六黄道。',boundary:'平衡模式把黑道作为不加分而非直接淘汰；严格模式可开启黑道过滤。'},
    jianChuScore:{definition:'建除十二神落在系统吉位时加分。',formula:'除、定、执、成、开为本系统吉位，默认 +1；平位和凶位不加。',chant:'建除满平定执破危成收开闭，按月支起建顺推。',boundary:'本系统的婚嫁分类公开在规则中，并不宣称是唯一流派。'},
    xiuScore:{definition:'当天二十八宿为吉宿时加分。',formula:'取 lunar.js 的星宿和吉凶值；吉宿默认 +1，凶宿 +0。',chant:'采用逐宿宿歌查法；当天详情展示具体宿歌和代入结果。',boundary:'平衡模式只用于评分，严格模式可改成凶宿直接排除。'},
    zhouTangScore:{definition:'嫁娶周堂落在通过位时给予正向分数。',formula:'按大小月和农历日推周堂位；通过则默认 +1。',chant:'大月从夫顺数，小月从厨逆数；堂弟灶厨为通过位。',boundary:'过滤规则关闭时，本评分项仍可独立参与；翁姑放宽设置对两者同时生效。'}
  };
  [...filters,...scores].forEach(rule=>Object.assign(rule,knowledge[rule.id]||{}));

  const byId = Object.fromEntries([...filters,...scores].map(r=>[r.id,r]));
  return { filters, scores, byId, zhouTang, baiHu };
})();
