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
  if(['ANY','ALL'].includes(model)){box.append(node('p','Select a specific portfolio to compare its historical performance with Current.'));return}
  if(!context){box.append(node('p','Metrics are unavailable for this history.'));return}
  let plans=d.portfolios.filter(p=>p.model===model&&(model==='CURRENT'||policy==='ALL'||p.policy===policy));
  if(model==='NETSD')plans=plans.filter(p=>history==='FULL'?!p.regime:p.regime===history);
  const baseline=d.portfolios.find(p=>p.id==='CURRENT')?.metrics[history];
  if(!plans.length){box.append(node('p','No saved allocation is available for this portfolio, policy and history.'));return}
  const wrap=node('div',null,'pss-table-wrap');wrap.tabIndex=0;wrap.setAttribute('aria-label','Portfolio comparison; scroll horizontally if needed');
  const table=node('table',null,'pss-table');
  const caption=node('caption','Selected portfolio versus Current · '+(plans.length===1?plans[0].label+' · ':'')+context.label+' · '+context.first+'–'+context.last+' · n='+context.observations);
  caption.title='Change = selected minus Current; percentage differences are percentage points (pp). Daily Sharpe and Sortino use a zero return threshold. Fixed initial shares/funds on matched historical observations; excludes cash, fixed income and future conditional trades. Sample compounded return uses the selected observations. Historical diagnostics are separate from terminal scenario-tree netSD and rolling IS/OOS.';
  table.append(caption);const head=node('thead'),header=node('tr');
  if(plans.length>1){
   const groups=node('tr'),blank=node('th');blank.rowSpan=2;blank.scope='col';groups.append(blank);
   for(const plan of plans){const cell=node('th',plan.label);cell.colSpan=definitions.length;cell.scope='colgroup';groups.append(cell)}
   head.append(groups);
  }else{const blank=node('th');blank.scope='col';header.append(blank)}
  for(const plan of plans)for(const [key,label] of definitions){const cell=node('th',label);cell.scope='col';cell.dataset.metric=key;header.append(cell)}
  head.append(header);table.append(head);const body=node('tbody');
  for(const name of ['Current','Selected','Change']){
   const row=node('tr');row.dataset.row=name;const label=node('th',name);label.scope='row';row.append(label);
   for(const plan of plans){
    const metrics=plan.metrics[history],matched=plan.status==='computed'&&metrics?.status==='computed'&&baseline?.status==='computed'&&metrics.observations===baseline.observations&&metrics.observations===context.observations;
    for(const [key,,percent,direction] of definitions){
     const a=matched?metrics[key]:null,b=baseline?.status==='computed'&&baseline.observations===context.observations?baseline[key]:null,delta=finite(a)&&finite(b)?a-b:null;
     const value=name==='Current'?b:name==='Selected'?a:delta,cell=node('td',format(value,percent,name==='Change'));
     cell.dataset.metric=key;cell.dataset.portfolio=plan.id;
     if(name==='Change'&&finite(delta)&&Math.abs(delta)>1e-12)cell.className=delta*direction>0?'pss-better':'pss-worse';
     row.append(cell);
    }
   }
   body.append(row);
  }
  table.append(body);wrap.append(table);box.append(wrap);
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
