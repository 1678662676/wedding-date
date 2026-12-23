/* V3 应用层：默认流程只有填写、测算、看结果；高级能力按需展开。 */
(() => {
  const $=id=>document.getElementById(id);
  const C=V3Calendar, E=V3Engine, R=V3Rules, S=V3Store;
  let config=S.load(), advancedDraft=null, result=null, cancelled=false, lastFocus=null;
  let recommendLimit=12, calendarMonthIndex=0;

  function esc(v){return String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
  function deep(v){return JSON.parse(JSON.stringify(v));}
  function dateCN(ymd,withYear=true){const [y,m,d]=ymd.split('-');return `${withYear?y+'年':''}${+m}月${+d}日`;}
  function addMonths(ymd,n){const d=C.parseYmd(ymd)||new Date();const day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));return C.formatYmd(d);}
  function setView(name){$('startView').classList.toggle('active',name==='start');$('resultView').classList.toggle('active',name==='result');window.scrollTo({top:0,behavior:'smooth'});}

  function syncPreset(){
    const today=C.formatYmd(new Date());
    document.querySelectorAll('[data-months]').forEach(b=>{
      const expected=C.addDays(addMonths(today,+b.dataset.months),-1);
      b.classList.toggle('active',config.range.start===today&&config.range.end===expected);
    });
  }
  function fillMain(){
    $('manBirth').value=config.people.manBirth;$('womanBirth').value=config.people.womanBirth;
    $('startDate').value=config.range.start;$('endDate').value=config.range.end;
    updateZodiac('man');updateZodiac('woman');updateModeHint();syncPreset();
  }
  function readMain(){
    config.people.manBirth=$('manBirth').value;config.people.womanBirth=$('womanBirth').value;
    config.range.start=$('startDate').value;config.range.end=$('endDate').value;
  }
  function updateZodiac(who){
    const input=$(who+'Birth'), out=$(who+'Zodiac');
    if(!C.parseYmd(input.value)){out.textContent='填写后自动识别生肖';return;}
    const snap=C.snapshot(input.value);
    out.textContent=snap.error?'无法识别':`${snap.yearGanZhi}年 · 属${snap.yearZodiac}`;
  }
  function updateModeHint(){
    const names={balanced:'平衡模式',strict:'严格模式',relaxed:'宽松模式',custom:'自定义模式'};
    const count=R.filters.filter(r=>config.rules[r.id]?.enabled!==false).length;
    $('calcHint').textContent=`${names[config.settings.profile]||'自定义模式'} · ${count} 项过滤规则参与`;
  }
  function validate(){
    readMain();let msg='';const today=C.formatYmd(new Date());
    ['manBirth','womanBirth','startDate','endDate'].forEach(id=>$(id).classList.remove('invalid'));
    if(!C.parseYmd(config.people.manBirth)){msg='请填写男方有效生日';$('manBirth').classList.add('invalid');}
    else if(!C.parseYmd(config.people.womanBirth)){msg='请填写女方有效生日';$('womanBirth').classList.add('invalid');}
    else if(config.people.manBirth>today||config.people.womanBirth>today){msg='生日不能晚于今天';}
    else if(!C.parseYmd(config.range.start)||!C.parseYmd(config.range.end)){msg='请选择有效的测算日期范围';}
    else if(config.range.start>config.range.end){msg='结束日期不能早于开始日期';}
    else if(C.daysBetween(config.range.start,config.range.end)>1095){msg='为了操作流畅，一次最多测算 3 年';}
    $('formError').textContent=msg;return !msg;
  }

  function calculate(){
    if(!validate()){setView('start');return;}
    S.save(config);cancelled=false;
    let ctx;
    try{ctx=E.prepare(config);}catch(e){$('formError').textContent=e.message;setView('start');return;}
    $('loadingMask').classList.remove('hidden');$('progressBar').style.width='0%';
    const total=C.daysBetween(config.range.start,config.range.end)+1;
    const days=[];let i=0,current=config.range.start;
    function tick(){
      if(cancelled){$('loadingMask').classList.add('hidden');return;}
      const end=Math.min(i+24,total);
      for(;i<end;i++){days.push(E.evaluateDay(current,ctx));current=C.addDays(current,1);}
      const pct=Math.round(i/total*100);$('progressBar').style.width=pct+'%';$('loadingText').textContent=`已推算 ${i} / ${total} 天（${pct}%）`;
      if(i<total) setTimeout(tick,0);
      else{
        result=E.finish(days,ctx);recommendLimit=12;
        $('loadingMask').classList.add('hidden');renderResult();setView('result');
      }
    }
    setTimeout(tick,0);
  }

  function renderResult(){
    const empty=result.selected.length===0;
    $('emptyResult').classList.toggle('hidden',!empty);
    $('resultContent').classList.remove('hidden');
    $('bestCard').classList.toggle('hidden',empty);
    $('statsRow').classList.toggle('hidden',empty);
    if(empty){
      $('allFilter').value='excluded';
      renderMonthOptions();renderCalendar();renderAll();
      document.querySelector('[data-tab="all"]').click();
      return;
    }
    const best=result.selected[0];
    $('bestDate').textContent=`${dateCN(best.solar)} · 周${best.cal.weekday}`;
    $('bestLunar').textContent=`农历${best.cal.lunarText} · ${best.cal.dayGanZhi}日 · ${best.cal.tianShen}`;
    $('bestGrade').textContent=best.level==='P'?'通':best.level;
    $('bestReasons').innerHTML=(best.positives.slice(0,4).map(x=>`<span>${esc(x.replace(/，\+\d+分/,''))}</span>`).join('')||'<span>通过全部启用的过滤规则</span>');
    $('bestScore').textContent=best.maxScore?`得分 ${best.score}/${best.maxScore} · ${best.ratePct}%`:'已通过过滤规则';
    $('bestDetail').onclick=()=>openDetail(best.solar);
    $('statsRow').innerHTML=[['入选',result.selected.length],['S 级',result.levels.S||0],['A 级',result.levels.A||0],['排除',result.excludedCount]].map(([l,n])=>`<div class="stat-card"><b>${n}</b><span>${l}</span></div>`).join('');
    renderRecommend();renderMonthOptions();renderCalendar();renderAll();
  }

  function cardHtml(d){
    const why=d.positives.slice(0,2).map(x=>x.replace(/，\+\d+分/,'')).join(' · ')||'通过全部过滤规则';
    return `<button type="button" class="date-card" data-date="${d.solar}" aria-label="查看${dateCN(d.solar)}的完整推算"><div class="grade-pill level-${d.level}">${d.level==='P'?'通':d.level}</div><div class="main"><h3>${dateCN(d.solar)} · 周${d.cal.weekday}</h3><p>农历${esc(d.cal.lunarText)} · ${esc(why)}</p></div><div class="score"><b>${d.maxScore?d.ratePct+'%':'通过'}</b>${d.score}/${d.maxScore}</div></button>`;
  }
  function renderRecommend(){
    const lv=$('levelFilter').value;const list=result.selected.filter(d=>lv==='all'||d.level===lv);
    $('recommendList').innerHTML=list.slice(0,recommendLimit).map(cardHtml).join('')||'<div class="result-empty">没有这个等级的日期</div>';
    $('showMore').classList.toggle('hidden',list.length<=recommendLimit);
    $('recommendList').querySelectorAll('[data-date]').forEach(x=>x.onclick=()=>openDetail(x.dataset.date));
  }

  function monthKeys(){return [...new Set(result.days.map(d=>d.solar.slice(0,7)))];}
  function renderMonthOptions(){
    const keys=monthKeys();calendarMonthIndex=Math.max(0,Math.min(calendarMonthIndex,keys.length-1));
    $('monthSelect').innerHTML=keys.map((k,i)=>`<option value="${i}" ${i===calendarMonthIndex?'selected':''}>${dateCN(k+'-01').replace('1日','')}</option>`).join('');
    $('prevMonth').disabled=calendarMonthIndex===0;$('nextMonth').disabled=calendarMonthIndex===keys.length-1;
  }
  function renderCalendar(){
    if(!result)return;const keys=monthKeys(),key=keys[calendarMonthIndex];if(!key)return;
    const [y,m]=key.split('-').map(Number),first=new Date(y,m-1,1),count=new Date(y,m,0).getDate();
    const map=Object.fromEntries(result.days.map(d=>[d.solar,d]));
    let h=['日','一','二','三','四','五','六'].map(x=>`<div class="weekday">${x}</div>`).join('');
    for(let i=0;i<first.getDay();i++)h+='<div class="cal-day blank"></div>';
    for(let day=1;day<=count;day++){
      const ds=`${y}-${String(m).padStart(2,'0')}-${String(day).padStart(2,'0')}`,d=map[ds];
      if(!d){h+=`<div class="cal-day"><b>${day}</b></div>`;continue;}
      const lv=d.excluded?'X':d.level;
      h+=`<button class="cal-day clickable ${d.excluded?'excluded':''}" data-date="${ds}"><b>${day}</b><small>${esc(d.cal.lunarText)}</small><i class="mini-grade level-${lv}">${lv==='P'?'通':lv}</i></button>`;
    }
    $('calendarGrid').innerHTML=h;$('calendarGrid').querySelectorAll('[data-date]').forEach(x=>x.onclick=()=>openDetail(x.dataset.date));
  }

  function renderAll(){
    const f=$('allFilter').value;let list=result.days;
    if(f==='selected')list=list.filter(d=>!d.excluded);if(f==='excluded')list=list.filter(d=>d.excluded);
    $('allList').innerHTML=list.map(d=>`<button type="button" class="compact-row" data-date="${d.solar}" aria-label="查看${dateCN(d.solar)}的推算详情"><b>${dateCN(d.solar,false)} 周${d.cal.weekday}</b><span>${d.excluded?`排除：${esc(d.failures[0])}`:`${d.label} · ${d.score}/${d.maxScore}分`}</span><small class="right">农历${esc(d.cal.lunarText)} ›</small></button>`).join('');
    $('allList').querySelectorAll('[data-date]').forEach(x=>x.onclick=()=>openDetail(x.dataset.date));
  }

  function openDetail(ymd){
    const d=result.days.find(x=>x.solar===ymd);if(!d)return;
    $('detailHead').classList.toggle('excluded',d.excluded);
    $('detailStatus').textContent=d.excluded?`不建议 · 命中 ${d.failures.length} 项过滤条件`:d.label;
    $('detailDate').textContent=`${dateCN(d.solar)} · 周${d.cal.weekday}`;
    $('detailLunar').textContent=`农历${d.cal.lunarText} · ${d.cal.dayGanZhi}日`;
    const summary=d.excluded?`这一天被排除。首要原因：${esc(d.failures[0])}`:`这一天通过了所有启用的过滤规则，评分 ${d.score}/${d.maxScore}${d.maxScore?`（${d.ratePct}%）`:''}。`;
    const facts=[['女方利月',d.luckMonth],['值神',`${d.cal.tianShen}·${d.cal.tianShenType}`],['建除',`${d.cal.jianChu}·${V3Domain.JIANCHU[d.cal.jianChu]?.luck||'平'}`],['星宿',`${d.cal.xiu}·${d.cal.xiuLuck}`],['当天冲',d.cal.clashZodiac],['宜/忌嫁娶',d.cal.marriageYi?'宜嫁娶':(d.cal.marriageJi?'忌嫁娶':'未列明')]];
    let h=`<div class="detail-summary">${summary}</div><div class="fact-grid">${facts.map(([a,b])=>`<div class="fact"><b>${esc(b)}</b><span>${a}</span></div>`).join('')}</div>`;
    h+=`<h3 class="evidence-title">过滤依据</h3><div class="evidence">${d.filterRecords.map(recordHtml).join('')}</div>`;
    h+=`<h3 class="evidence-title">评分明细</h3><div class="evidence">${d.scoreRecords.map(recordHtml).join('')}</div>`;
    const totalText=d.excluded
      ? `最终结论：<b>排除</b>，共命中 ${d.failures.length} 项。`
      : `最终得分：<b>${d.score}/${d.maxScore}</b>${d.maxScore?`，得分率 <b>${d.ratePct}%</b>，评为 <b>${d.label}</b>`:''}`;
    h+=`<div class="score-total">${totalText}</div>`;
    if(d.baiHu?.hasWarning)h+=`<div class="source-note">白虎位提示：${esc(d.baiHu.advice)}</div>`;
    h+='<p class="source-note">历法值由本地 lunar.js 计算；规则结论按“规则与设置”中公开的口径生成。</p>';
    $('detailBody').innerHTML=h;openSide('detail');
  }
  function recordHtml(r){
    const inputs=r.inputs.map(([k,v])=>`${esc(k)}：${esc(Array.isArray(v)?v.join('、'):v)}`).join('　');
    const rule=R.byId[r.ruleId]||{};
    const chant=rule.chant?`<p><b>口诀 / 查表：</b>${esc(rule.chant)}</p>`:'';
    const knowledge=(rule.definition||rule.formula)?`<details class="record-knowledge"><summary>查看这项的定义与算法</summary><p><b>定义：</b>${esc(rule.definition||rule.brief||'')}</p><p><b>计算：</b>${esc(rule.formula||rule.algorithm||'')}</p>${chant}${rule.boundary?`<p><b>边界：</b>${esc(rule.boundary)}</p>`:''}</details>`:'';
    return `<div class="record ${r.verdict}"><span class="points">${r.points?'+'+r.points:''}</span><b>${esc(r.ruleName)}</b><p>${esc(r.headline)}</p>${inputs?`<small>${inputs}</small>`:''}${r.note?`<small class="note">${esc(r.note)}</small>`:''}<small>来源：${esc(r.source)}</small>${knowledge}</div>`;
  }

  function openSide(kind){
    const detail=kind==='detail';
    const drawer=$(detail?'detailDrawer':'advancedDrawer');
    lastFocus=document.activeElement;
    drawer.inert=false;drawer.setAttribute('aria-hidden','false');
    $(detail?'detailMask':'advancedMask').classList.remove('hidden');
    setTimeout(()=>{drawer.classList.add('open');const close=$(detail?'closeDetail':'closeAdvanced');close.focus();},0);
    document.body.style.overflow='hidden';
  }
  function closeSide(kind){
    const detail=kind==='detail',drawer=$(detail?'detailDrawer':'advancedDrawer'),mask=$(detail?'detailMask':'advancedMask');
    if(!drawer.classList.contains('open')&&drawer.getAttribute('aria-hidden')==='true')return;
    drawer.classList.remove('open');drawer.setAttribute('aria-hidden','true');drawer.inert=true;
    setTimeout(()=>mask.classList.add('hidden'),250);document.body.style.overflow='';
    if(lastFocus&&typeof lastFocus.focus==='function')lastFocus.focus();
  }

  function openAdvanced(){advancedDraft=deep(config);fillAdvanced();openSide('advanced');}
  function fillAdvanced(){
    $('advancedError').classList.add('hidden');$('advancedError').textContent='';
    $('lunarMonthStart').value=advancedDraft.settings.lunarMonthStart;$('lunarMonthEnd').value=advancedDraft.settings.lunarMonthEnd;
    $('excludedSolar').value=advancedDraft.settings.excludedSolar.join(', ');$('excludedLunar').value=advancedDraft.settings.excludedLunar.join(', ');
    $('relaxElders').checked=advancedDraft.settings.relaxElders;
    $('preferWeekend').checked=advancedDraft.settings.preferWeekend!==false;
    $('familyZodiacChips').innerHTML=V3Domain.ZODIACS.map(z=>`<label><input type="checkbox" value="${z}" ${(advancedDraft.settings.familyZodiacs||[]).includes(z)?'checked':''}><span>${z}</span></label>`).join('');
    $('gradeS').value=advancedDraft.grading.S;$('gradeA').value=advancedDraft.grading.A;$('gradeB').value=advancedDraft.grading.B;
    document.querySelectorAll('[data-profile]').forEach(b=>b.classList.toggle('active',b.dataset.profile===advancedDraft.settings.profile));
    renderRuleSettings();
  }
  function updateRuleCounts(){
    const fc=R.filters.filter(r=>advancedDraft.rules[r.id]?.enabled!==false).length;
    const sc=R.scores.filter(r=>advancedDraft.rules[r.id]?.enabled!==false).length;
    $('filterCount').textContent=`已启用 ${fc}/${R.filters.length}`;
    $('scoreCount').textContent=`已启用 ${sc}/${R.scores.length}`;
    document.querySelectorAll('[data-profile]').forEach(b=>b.classList.toggle('active',b.dataset.profile===advancedDraft.settings.profile));
  }
  function renderRuleSettings(){
    const render=(rules,host,kind)=>{
      $(host).innerHTML=rules.map(r=>{
        const cfg=advancedDraft.rules[r.id]||{};const weight=kind==='score'?`<label>权重 <input class="weight-input" data-weight="${r.id}" type="number" min="0" value="${cfg.weight??r.maxWeight}"></label>`:'';
        const special=r.id==='badLunarDay'?`<p>忌日集合：<input data-baddays="1" value="${esc((cfg.badDays||V3Domain.DEFAULT_BAD_LUNAR_DAYS).join(','))}" style="width:180px"></p>`:'';
        const chant=r.chant?`<p><b>口诀 / 查表法：</b>${esc(r.chant)}</p>`:'';
        const boundary=r.boundary?`<p><b>使用边界：</b>${esc(r.boundary)}</p>`:'';
        return `<div class="rule-row"><div class="rule-top"><label class="switch"><input data-rule="${r.id}" type="checkbox" ${cfg.enabled!==false?'checked':''}><i></i></label><div class="meta"><b>${esc(r.name)}</b><small>${esc(r.brief)}</small></div>${weight}</div><div class="rule-info"><details><summary>定义、算法与口诀</summary><p><b>定义：</b>${esc(r.definition||r.brief)}</p><p><b>怎么算：</b>${esc(r.formula||r.algorithm)}</p>${chant}<p><b>系统如何使用：</b>${esc(r.algorithm)}</p><p><b>数据来源：</b>${esc(r.source)}</p>${boundary}${special}</details></div></div>`;
      }).join('');
    };
    render(R.filters,'filterRuleList','filter');render(R.scores,'scoreRuleList','score');
    updateRuleCounts();
    document.querySelectorAll('[data-rule]').forEach(el=>el.onchange=()=>{advancedDraft.rules[el.dataset.rule].enabled=el.checked;advancedDraft.settings.profile='custom';updateRuleCounts();});
    document.querySelectorAll('[data-weight]').forEach(el=>el.onchange=()=>{advancedDraft.rules[el.dataset.weight].weight=Math.max(0,+el.value||0);advancedDraft.settings.profile='custom';updateRuleCounts();});
    document.querySelectorAll('[data-baddays]').forEach(el=>el.onchange=()=>{advancedDraft.rules.badLunarDay.badDays=el.value.split(/[,，\s]+/).map(Number).filter(n=>n>=1&&n<=30);advancedDraft.settings.profile='custom';updateRuleCounts();});
  }
  function readAdvanced(){
    const errors=[];
    const ms=Number($('lunarMonthStart').value||0), me=Number($('lunarMonthEnd').value||0);
    if(ms<0||ms>12||me<0||me>12) errors.push('农历月份必须在 0 到 12 之间');
    if((ms===0)!==(me===0)) errors.push('农历起始月和结束月要同时填写，或都填 0');

    const solarTokens=$('excludedSolar').value.split(/[,，\s]+/).filter(Boolean);
    const badSolar=solarTokens.filter(x=>!C.parseYmd(x));
    if(badSolar.length) errors.push(`无效阳历日期：${badSolar.join('、')}`);

    const lunarTokens=$('excludedLunar').value.split(/[,，\s]+/).filter(Boolean);
    const lunarNums=lunarTokens.map(Number);
    const badLunar=lunarTokens.filter((x,i)=>{
      const n=lunarNums[i],m=Math.floor(n/100),d=n%100;
      return !Number.isInteger(n)||m<1||m>12||d<1||d>30;
    });
    if(badLunar.length) errors.push(`无效农历编码：${badLunar.join('、')}`);

    const s=Number($('gradeS').value),a=Number($('gradeA').value),b=Number($('gradeB').value);
    if(!Number.isFinite(s)||!Number.isFinite(a)||!Number.isFinite(b)||b<0||s>1||!(s>a&&a>b)) errors.push('等级阈值须满足 1 ≥ S > A > B ≥ 0');

    $('advancedError').textContent=errors.join('；');
    $('advancedError').classList.toggle('hidden',errors.length===0);
    if(errors.length)return false;

    advancedDraft.settings.lunarMonthStart=ms;advancedDraft.settings.lunarMonthEnd=me;
    advancedDraft.settings.excludedSolar=solarTokens;
    advancedDraft.settings.excludedLunar=lunarNums;
    advancedDraft.settings.relaxElders=$('relaxElders').checked;
    advancedDraft.settings.familyZodiacs=[...$('familyZodiacChips').querySelectorAll('input:checked')].map(x=>x.value);
    advancedDraft.settings.preferWeekend=$('preferWeekend').checked;
    advancedDraft.grading.S=s;advancedDraft.grading.A=a;advancedDraft.grading.B=b;
    return true;
  }
  function saveAdvanced(){
    if(!readAdvanced())return;
    const shouldRecalculate=!!result&&$('resultView').classList.contains('active');
    config=advancedDraft;S.save(config);updateModeHint();closeSide('advanced');
    if(shouldRecalculate)setTimeout(calculate,280);
  }

  function exportResult(){
    if(!result?.selected.length)return;
    let text='婚嫁择吉日 V3 测算结果\n'+'='.repeat(60)+'\n';
    text+=`区间：${config.range.start} 至 ${config.range.end}\n模式：${config.settings.profile}\n\n`;
    result.selected.forEach((d,i)=>{text+=`${i+1}. ${d.solar} 周${d.cal.weekday}｜农历${d.cal.lunarText}｜${d.label}｜${d.score}/${d.maxScore}分${d.ratePct!=null?'｜'+d.ratePct+'%':''}\n`;});
    const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`婚嫁择吉日_${config.range.start}_${config.range.end}.txt`;a.click();URL.revokeObjectURL(a.href);
  }

  function trapFocus(e){
    if(e.key!=='Tab')return;
    const drawer=$('detailDrawer').classList.contains('open')?$('detailDrawer'):($('advancedDrawer').classList.contains('open')?$('advancedDrawer'):null);
    if(!drawer)return;
    const focusable=[...drawer.querySelectorAll('button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&!x.hidden);
    if(!focusable.length)return;
    const first=focusable[0],last=focusable[focusable.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }

  function bind(){
    $('manBirth').onchange=()=>updateZodiac('man');$('womanBirth').onchange=()=>updateZodiac('woman');
    ['startDate','endDate'].forEach(id=>$(id).addEventListener('input',()=>document.querySelectorAll('[data-months]').forEach(x=>x.classList.remove('active'))));
    document.querySelectorAll('[data-months]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-months]').forEach(x=>x.classList.toggle('active',x===b));const s=C.formatYmd(new Date());$('startDate').value=s;$('endDate').value=C.addDays(addMonths(s,+b.dataset.months),-1);});
    $('calculateBtn').onclick=calculate;$('recalculateBtn').onclick=calculate;$('cancelCalc').onclick=()=>cancelled=true;
    $('backToEdit').onclick=()=>setView('start');$('exportBtn').onclick=exportResult;
    $('openAdvanced').onclick=openAdvanced;$('openAdvancedTop').onclick=openAdvanced;$('emptyAdvanced').onclick=openAdvanced;
    $('closeAdvanced').onclick=()=>closeSide('advanced');$('advancedMask').onclick=()=>closeSide('advanced');$('saveAdvanced').onclick=saveAdvanced;
    $('resetSettings').onclick=()=>{advancedDraft=S.defaults();advancedDraft.people=deep(config.people);advancedDraft.range=deep(config.range);fillAdvanced();};
    document.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>{if(!readAdvanced())return;S.applyProfile(advancedDraft,b.dataset.profile);fillAdvanced();});
    $('closeDetail').onclick=()=>closeSide('detail');$('detailMask').onclick=()=>closeSide('detail');
    document.querySelectorAll('.result-tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.result-tabs button').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.tab-panel').forEach(x=>x.classList.remove('active'));$('tab'+b.dataset.tab[0].toUpperCase()+b.dataset.tab.slice(1)).classList.add('active');});
    $('levelFilter').onchange=()=>{recommendLimit=12;renderRecommend();};$('showMore').onclick=()=>{recommendLimit+=20;renderRecommend();};
    $('allFilter').onchange=renderAll;$('monthSelect').onchange=()=>{calendarMonthIndex=+$('monthSelect').value;renderMonthOptions();renderCalendar();};
    $('prevMonth').onclick=()=>{calendarMonthIndex--;renderMonthOptions();renderCalendar();};$('nextMonth').onclick=()=>{calendarMonthIndex++;renderMonthOptions();renderCalendar();};
    $('useRelaxed').onclick=()=>{S.applyProfile(config,'relaxed');S.save(config);updateModeHint();calculate();};
    $('seeExclusions').onclick=()=>{document.querySelector('[data-tab="all"]').click();$('allFilter').value='excluded';renderAll();$('tabAll').scrollIntoView({behavior:'smooth'});};
    document.addEventListener('keydown',e=>{trapFocus(e);if(e.key==='Escape'){if($('detailDrawer').classList.contains('open'))closeSide('detail');else if($('advancedDrawer').classList.contains('open'))closeSide('advanced');}});
  }

  fillMain();bind();
  document.body.dataset.appReady='true';
})();
