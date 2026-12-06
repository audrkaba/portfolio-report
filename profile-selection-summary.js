(()=>{'use strict';
 const selectors='input[name="portfolio-scope"],input[name="sale-policy"],select[name="profile-history-regime"]';
 const definitions=[['netSD','netSD',false,1],['mean','Mean daily return',true,1],['Rachev','Rachev (5% tails)',false,1],['Sortino','Sortino (daily)',false,1],['Sharpe','Sharpe (daily)',false,1],['SD','Daily volatility',true,-1],['CVaR95','CVaR 95%',true,-1],['sample_compounded_return','Sample compounded return',true,1]];
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const format=(v,percent=false,change=false)=>!finite(v)?'Unavailable':(change&&v>0?'+':'')+(v*(percent?100:1)).toFixed(percent?4:6)+(percent?(change?' pp':'%'):'');
 let payload,loading;
 function host(){
  const filters=document.querySelector('#analytics-1-1 .profile-filters');if(!filters)return null;
  let box=document.getElementById('profile-selection-performance');
  if(!box){box=document.createElement('section');box.id='profile-selection-performance';box.setAttribute('aria-label','Selected portfolio versus Current');filters.after(box)}
  return box;
 }
 function node(tag,text,className){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n}
 function render(d){
  const box=host();if(!box)return;box.replaceChildren();
  const model=document.querySelector('input[name="portfolio-scope"]:checked')?.value||'CURRENT';
  const policy=document.querySelector('input[name="sale-policy"]:checked')?.value||'NO_SALE';
  const requested=document.querySelector('select[name="profile-history-regime"]')?.value||'FULL';
  const history=requested==='CURRENT'?d.current_regime:requested,context=d.contexts[history];
  box.append(node('h4','Selected portfolio versus Current'));
  if(['ANY','ALL'].includes(model)){box.append(node('p','Select a specific portfolio to compare its historical performance with Current.'));return}
  if(!context){box.append(node('p','Metrics are unavailable for this history.'));return}
  let plans=d.portfolios.filter(p=>p.model===model&&(model==='CURRENT'||policy==='ALL'||p.policy===policy));
  if(model==='NETSD')plans=plans.filter(p=>history==='FULL'?!p.regime:p.regime===history);
  const baseline=d.portfolios.find(p=>p.id==='CURRENT')?.metrics[history];
  box.append(node('p',context.label+' | '+context.first+' to '+context.last+' | '+context.observations+' common observations.','pss-sample'));
  if(!plans.length)box.append(node('p','No saved allocation is available for this portfolio, policy and history.'));
  for(const plan of plans){
   box.append(node('h5',plan.label));const metrics=plan.metrics[history];
   if(plan.status!=='computed'||metrics?.status!=='computed'||baseline?.status!=='computed'){
    box.append(node('p','Matched metrics unavailable; no other model or history has been substituted.'));continue;
   }
   if(metrics.observations!==baseline.observations||metrics.observations!==context.observations){box.append(node('p','Comparison unavailable: observation counts do not match.'));continue}
   const grid=node('div',null,'pss-grid');
   for(const [key,label,percent,direction] of definitions){
    const a=metrics[key],b=baseline[key],delta=finite(a)&&finite(b)?a-b:null;
    const card=node('article',null,'pss-card');card.dataset.metric=key;card.append(node('h6',label));
    const rows=[['Current',format(b,percent)],['Selected',format(a,percent)],['Change',format(delta,percent,true)]];
    const dl=node('dl');for(const [name,value] of rows){dl.append(node('dt',name));const dd=node('dd',value);if(name==='Change'&&finite(delta)&&Math.abs(delta)>1e-12)dd.className=delta*direction>0?'pss-better':'pss-worse';dl.append(dd)}
    card.append(dl);grid.append(card);
   }
   box.append(grid);
  }
  box.append(node('p','Change = selected minus Current; percentage differences are percentage points (pp). Daily Sharpe and Sortino use a zero return threshold. Fixed initial shares/funds holdings on the same historical observations; excludes cash, fixed income and future conditional trades. Sample compounded return uses only the selected observations. This is a historical diagnostic, separate from terminal scenario-tree netSD and rolling IS/OOS.','pss-method'));
 }
 async function update(){
  const box=host();if(!box)return;
  try{
   if(!payload){box.textContent='Loading matched portfolio metrics…';loading??=fetch('profile-selection-summary.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()});payload=await loading}
   render(payload);
  }catch(error){loading=null;box.textContent='Portfolio comparison is unavailable. Re-select the portfolio to retry.';console.warn('Selected portfolio comparison',error)}
 }
 document.addEventListener('change',e=>{if(e.target.matches(selectors))queueMicrotask(update)});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',update);else update();
})();
