/* V3 配置与本地持久化。 */
window.V3Store = (() => {
  const KEY='marriage-picker-v3-config';
  const C=V3Calendar, R=V3Rules, D=V3Domain;

  const PROFILE_FILTERS = {
    balanced:['manualSolar','manualLunar','badLunarDay','lunarMonthRange','tabooYear','coupleClash','familyClash','zhouTang','marriageJi','jianChuFilter'],
    strict:R.filters.map(r=>r.id),
    relaxed:['manualSolar','manualLunar','lunarMonthRange','coupleClash','familyClash','marriageJi']
  };

  function ruleConfig(profile='balanced') {
    const enabled=new Set(PROFILE_FILTERS[profile]||PROFILE_FILTERS.balanced);
    const out={};
    R.filters.forEach(r=>{ out[r.id]={enabled:enabled.has(r.id)}; });
    R.scores.forEach(r=>{ out[r.id]={enabled:true,weight:r.maxWeight}; });
    out.luckMonthScore.smallWeight=1;
    out.badLunarDay.badDays=[...D.DEFAULT_BAD_LUNAR_DAYS];
    return out;
  }
  function defaults() {
    const today=C.formatYmd(new Date());
    return {
      version:3,
      people:{manBirth:'',womanBirth:''},
      range:{start:today,end:C.addDays(today,365)},
      settings:{
        profile:'balanced', lunarMonthStart:0, lunarMonthEnd:0,
        excludedSolar:[], excludedLunar:[], relaxElders:false,
        familyZodiacs:[], preferWeekend:true
      },
      rules:ruleConfig('balanced'),
      grading:{S:.85,A:.70,B:.50}
    };
  }
  function merge(base,saved) {
    if(!saved||saved.version!==3) return base;
    const merged={...base,...saved};
    merged.people={...base.people,...saved.people};
    merged.range={...base.range,...saved.range};
    merged.settings={...base.settings,...saved.settings};
    merged.grading={...base.grading,...saved.grading};
    merged.rules={...base.rules};
    Object.keys(saved.rules||{}).forEach(id=>{ merged.rules[id]={...(base.rules[id]||{}),...saved.rules[id]}; });
    return merged;
  }
  function load(){
    try{return merge(defaults(),JSON.parse(localStorage.getItem(KEY)||'null'));}
    catch(e){return defaults();}
  }
  function save(config){try{localStorage.setItem(KEY,JSON.stringify(config));}catch(e){}}
  function reset(){try{localStorage.removeItem(KEY);}catch(e){} return defaults();}
  function applyProfile(config,profile){
    config.settings.profile=profile;
    const next=ruleConfig(profile);
    // 保留用户设过的权重与忌日列表，只切换开关。
    Object.keys(next).forEach(id=>{
      const old=config.rules[id]||{};
      config.rules[id]={...next[id]};
      if(old.weight!=null) config.rules[id].weight=old.weight;
      if(old.smallWeight!=null) config.rules[id].smallWeight=old.smallWeight;
      if(old.badDays) config.rules[id].badDays=[...old.badDays];
    });
    return config;
  }
  return {load,save,reset,defaults,applyProfile,PROFILE_FILTERS};
})();
