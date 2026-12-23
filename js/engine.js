/* V3 计算引擎：无 UI 依赖，可单独测试。 */
window.V3Engine = (() => {
  const D=V3Domain, C=V3Calendar, R=V3Rules;

  function derive(config){
    const man=C.snapshot(config.people.manBirth);
    const woman=C.snapshot(config.people.womanBirth);
    if(man.error||woman.error) throw new Error('新人生日无法转换为农历');
    const mi=D.ZODIACS.indexOf(man.yearZodiac);
    const wi=D.ZODIACS.indexOf(woman.yearZodiac);
    return {
      manZodiac:man.yearZodiac,
      womanZodiac:woman.yearZodiac,
      manTabooYear:mi>=0?D.zodiacOfBranch(D.MAN_TABOO_BRANCH[mi]):'',
      womanTabooYear:wi>=0?D.zodiacOfBranch(D.WOMAN_TABOO_BRANCH[wi]):''
    };
  }

  function maxScore(config){
    return R.scores.reduce((sum,rule)=>{
      const cfg=config.rules[rule.id]||{};
      return sum+(cfg.enabled===false?0:(Number(cfg.weight) || 0));
    },0);
  }

  function grade(score,max,grading){
    if(max<=0) return {level:'P',label:'通过',rate:null,ratePct:null};
    const rate=score/max;
    if(rate>=grading.S) return {level:'S',label:'S级·优选',rate,ratePct:Math.round(rate*100)};
    if(rate>=grading.A) return {level:'A',label:'A级·推荐',rate,ratePct:Math.round(rate*100)};
    if(rate>=grading.B) return {level:'B',label:'B级·可选',rate,ratePct:Math.round(rate*100)};
    return {level:'C',label:'C级·普通',rate,ratePct:Math.round(rate*100)};
  }

  function normalizeRecord(rule,cfg,out,kind){
    return {
      ruleId:rule.id, ruleName:rule.name, group:rule.group, kind,
      enabled:cfg.enabled!==false, source:rule.source,
      verdict:out.verdict, headline:out.headline||'', inputs:out.inputs||[],
      note:out.note||'', points:out.points||0, extra:out.extra||null
    };
  }

  function prepare(config){
    return {config,derived:derive(config),maxScore:maxScore(config),settings:config.settings};
  }

  function evaluateDay(ymd,ctx){
    const cal=C.snapshot(ymd);
    if(cal.error){
      return {solar:ymd,cal,excluded:true,failures:[`历法转换失败：${cal.error}`],filterRecords:[],scoreRecords:[],score:0,maxScore:ctx.maxScore,level:'X',label:'无法计算'};
    }
    const filterRecords=[];
    const failures=[];
    R.filters.forEach(rule=>{
      const cfg=ctx.config.rules[rule.id]||{enabled:false};
      if(cfg.enabled===false){
        filterRecords.push(normalizeRecord(rule,cfg,{verdict:'skip',headline:'此规则未参与本次计算'},'filter'));
        return;
      }
      try{
        const out=rule.evaluate(cal,cfg,ctx);
        const record=normalizeRecord(rule,cfg,out,'filter');
        filterRecords.push(record);
        if(out.verdict==='fail') failures.push(out.headline);
      }catch(e){
        filterRecords.push(normalizeRecord(rule,cfg,{verdict:'error',headline:`规则执行异常：${e.message}`},'filter'));
        failures.push(`${rule.name}执行异常`);
      }
    });

    let score=0;
    const scoreRecords=[];
    let luckMonth='普通月';
    R.scores.forEach(rule=>{
      const cfg=ctx.config.rules[rule.id]||{enabled:false};
      if(cfg.enabled===false){
        scoreRecords.push(normalizeRecord(rule,cfg,{verdict:'skip',headline:'此规则未参与本次评分'},'score'));
        return;
      }
      try{
        const out=rule.evaluate(cal,cfg,ctx);
        score+=Number(out.points)||0;
        if(out.extra&&out.extra.luckMonth) luckMonth=out.extra.luckMonth;
        scoreRecords.push(normalizeRecord(rule,cfg,out,'score'));
      }catch(e){
        scoreRecords.push(normalizeRecord(rule,cfg,{verdict:'error',headline:`规则执行异常：${e.message}`},'score'));
      }
    });

    const excluded=failures.length>0;
    const g=grade(score,ctx.maxScore,ctx.config.grading);
    const positives=scoreRecords.filter(r=>r.points>0).sort((a,b)=>b.points-a.points).map(r=>r.headline);
    const zhou=filterRecords.find(r=>r.ruleId==='zhouTang'&&r.extra);
    return {
      solar:ymd, cal, excluded, failures,
      filterRecords, scoreRecords, score, maxScore:ctx.maxScore,
      rate:g.rate, ratePct:g.ratePct,
      level:excluded?'X':g.level,
      label:excluded?'已排除':g.label,
      luckMonth, positives,
      baiHu:zhou&&zhou.extra?zhou.extra.baiHu:null
    };
  }

  function run(config){
    const ctx=prepare(config);
    const days=[];
    let current=config.range.start;
    const total=V3Calendar.daysBetween(config.range.start,config.range.end)+1;
    for(let i=0;i<total;i++){
      days.push(evaluateDay(current,ctx));
      current=C.addDays(current,1);
    }
    return finish(days,ctx);
  }

  function finish(days,ctx){
    const selected=days.filter(d=>!d.excluded).sort((a,b)=>{
      const ar=a.rate==null?-1:a.rate, br=b.rate==null?-1:b.rate;
      if(br!==ar) return br-ar;
      if(b.score!==a.score) return b.score-a.score;
      if(ctx.settings.preferWeekend){
        const aw=['六','日'].includes(a.cal.weekday)?1:0, bw=['六','日'].includes(b.cal.weekday)?1:0;
        if(bw!==aw)return bw-aw;
      }
      return a.solar.localeCompare(b.solar);
    });
    const levels={S:0,A:0,B:0,C:0,P:0};
    selected.forEach(d=>{levels[d.level]=(levels[d.level]||0)+1;});
    return {days,selected,excludedCount:days.length-selected.length,levels,context:ctx};
  }

  return {derive,maxScore,grade,prepare,evaluateDay,run,finish};
})();
