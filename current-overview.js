(()=>{
'use strict';
const root=document.getElementById('current-portfolio-overview');if(!root||root.dataset.reportState==='under-update')return;
const $=id=>document.getElementById(id);
// Keep chart controls beside the full-height indicator stack, never below an
// overflowing plot. Older progressive templates receive the same arrangement.
const sidebar=root.querySelector('.co-portfolio-picker');
const chartControls=root.querySelector(':scope > .co-controls');
if(sidebar&&chartControls)sidebar.prepend(chartControls);
root.querySelector('#co-comparison-method')?.remove();
root.querySelector('#co-selected-lines')?.remove();
root.querySelector('#co-baltic')?.closest('label')?.remove();
if(sidebar){
 let footer=sidebar.querySelector('.co-sidebar-footer');
 if(!footer){footer=document.createElement('div');footer.className='co-sidebar-footer';sidebar.append(footer)}
 const bands=root.querySelector('#co-bands')?.closest('label');
 const download=root.querySelector('a[download][href="current-overview.json"]');
 if(bands)footer.append(bands);if(download)footer.append(download);
}


let data,loaded,rendering=false,pending=false,performanceWindow="FULL",performanceWindows,modelManifest;
const regimeColors=['#e5eaef','#86b8d3','#e6bd77','#b8a0d3','#dd8f8d'];
const regimeNames=['Unclassified','R1: Baltic calm; world calm','R2: Baltic stress; world calm','R3: Baltic calm; world stress','R4: Baltic stress; world stress'];
const pct=x=>x==null?'—':(100*x).toFixed(2)+'%';
const num=x=>x==null?'—':Number(x).toFixed(3);
const exact=x=>x==null?'—':Number(x).toFixed(6);
const eur=x=>x==null?'—':new Intl.NumberFormat('en',{style:'currency',currency:'EUR',maximumFractionDigits:2}).format(x);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cfg={responsive:true,displaylogo:false,scrollZoom:false,modeBarButtonsToRemove:['select2d','lasso2d'],toImageButtonOptions:{format:'png',scale:2}};
async function plotly(){if(window.Plotly)return;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='vendor/plotly/plotly-3.1.0.min.js';s.onload=resolve;s.onerror=reject;document.head.appendChild(s)});}
function layout(title,height){return {title:{text:title,font:{size:13},x:.02},height,autosize:true,margin:{l:56,r:15,t:65,b:40},paper_bgcolor:'#fafcfd',plot_bgcolor:'#fff',font:{family:'system-ui',size:11,color:'#263c48'},xaxis:{type:'date',automargin:true},yaxis:{automargin:true},legend:{orientation:'h',x:0,y:1.12,font:{size:10}},hovermode:'x unified'};}
function line(name,x,y,color,extra={}){return {type:'scatter',mode:'lines',name,x,y,line:{color,width:1.6},connectgaps:false,...extra};}
let compositionRows;
function renderComposition(rows=compositionRows){
 if(!rows)return;compositionRows=rows;
 const raw=data.composition, periods=['day','month','YTD','since_last_buy'];
 const groups=[['Baltic shares',r=>!r.fixed_income&&!r.cash&&r.asset!=='CURRENT'&&!r.asset.startsWith('US_')&&!/^SE[0-9]/.test(r.asset)],['US shares',r=>r.asset.startsWith('US_')],['Funds',r=>/^SE[0-9]/.test(r.asset)],['Bonds',r=>r.fixed_income&&!r.asset.startsWith('VTL')],['Savings notes',r=>r.fixed_income&&r.asset.startsWith('VTL')],['Cash',r=>r.cash]];
 const output=[],classes=[];
 const add=(cells,cls)=>{output.push(cells);classes.push(cls||'');};
 const subtotal=(label,items,kind)=>{
  const value=items.reduce((v,r)=>v+r.value_EUR,0);
  const changes=periods.map(k=>{
   if(!items.length||items.some(r=>!Number.isFinite(r.changes?.[k])||r.changes[k]<=-1))return '—';
   const baseline=items.reduce((v,r)=>v+r.value_EUR/(1+r.changes[k]),0);
   if(k==='since_last_buy'&&baseline>0)return changeCell(value/baseline-1);
   return baseline>0?changeCell(value/baseline-1):'—';
  });
  const cost=items.length&&items.every(r=>Number.isFinite(r.cost_basis_EUR))?items.reduce((sum,r)=>sum+r.cost_basis_EUR,0):null;
  return ['<strong>'+esc(label)+'</strong>','—','—','—',...changes,eur(value),initialValueCell(cost),kind==='invested'?pct(items.reduce((v,r)=>v+(r.weight||0),0)):'—','—'];
 };
 let invested=[];
 for(const [g,[label,predicate]] of groups.entries()){
  const items=raw.filter(predicate);if(!items.length)continue;
  for(const r of items)add(rows[raw.indexOf(r)],r.cash?'co-cash-row':r.fixed_income?'co-fixed-income-row':'');
  add(subtotal(label+' subtotal',items,g<3?'invested':'other'),'co-subtotal '+(g===5?'co-cash-row':g>=3?'co-fixed-income-row':''));
  if(g<3)invested.push(...items);
  if(g===2)add(subtotal('Shares and funds total',invested,'invested'),'co-invested-total');
 }
 const account=raw.find(r=>r.asset==='CURRENT');
 if(account){
  const cells=[...rows[raw.indexOf(account)]];cells[0]='<strong>Total account value</strong>';cells[10]='—';
  if(account.partial_changes)for(const [i,k] of periods.entries())cells[i+4]='<span title="'+esc((account.change_notes?.[k]||'')+' Known value change: '+eur(account.change_amounts_EUR?.[k]))+'">'+changeCell(account.changes[k])+(account.changes[k]==null?'':'*')+'</span>';
  add(cells,'co-grand-total');
 }
 const headings=['Asset','Units','Unit value, EUR','Initial unit value','Day','Month','Year to date','Since last buy','Current value','Initial value','Shares/funds weight','Quote date'];
 $('co-holdings').innerHTML=table(headings,output).replace('<table>','<table class="horizontal-summary-group co-composition-table">');
 $('co-holdings').querySelectorAll('tbody tr').forEach((tr,i)=>{tr.className=classes[i];});
}

function refreshCompositionCells(){
  const compRows=data.composition.map(r=>{
    const name=r.asset==='CURRENT'?'<strong>Current portfolio</strong>':r.cash?'Cash — EUR':r.fixed_income?'<a class="co-fixed-income-link" href="#co-fi-'+esc(r.asset)+'">'+esc(r.asset+' — '+r.name)+'</a>':'<a class="co-asset-link" href="'+esc(data.profile_links[r.asset])+'">'+esc(r.asset+' — '+r.name)+'</a>';
    return [name,r.units==null?'—':String(r.units),r.price_EUR==null?'—':Number(r.price_EUR).toFixed(4),r.average_acquisition_price_EUR==null?'—':Number(r.average_acquisition_price_EUR).toFixed(5).replace(/0+$/,'').replace(/\.$/,''),...['day','month','YTD','since_last_buy'].map(k=>k==='since_last_buy'?acquisitionCell(r):'<span title="'+esc(r.price_change_notes?.[k]||'')+'">'+changeCell(r.changes[k])+'</span>'),eur(r.value_EUR),initialValueCell(r.cost_basis_EUR),pct(r.weight),r.date?'<time datetime="'+esc(r.date)+'" title="'+esc(r.date)+'">'+esc(r.date.slice(8,10)+'-'+r.date.slice(5,7))+'</time>':'—'];
  });
  renderComposition(compRows);
}

function table(headers,rows){return '<table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<'+(i?'td':'th scope="row"')+' data-label="'+esc(headers[i])+'">'+v+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</tbody></table>';}
function changeCell(x){return x==null?'—':'<span class="'+(x<0?'co-negative':'co-positive')+'">'+pct(x)+'</span>';}
function fitVisibleValueAxis(plot){
 const range=plot._fullLayout?.xaxis?.range;if(!range)return;
 const axis=plot._fullLayout.xaxis,start=axis.r2l(range[0]),end=axis.r2l(range[1]);if(!Number.isFinite(start)||!Number.isFinite(end))return;
 let low=Infinity,high=-Infinity;
 const include=y=>{if(Number.isFinite(y)){low=Math.min(low,y);high=Math.max(high,y);}};
 for(const trace of plot.data){
  if((trace.yaxis&&trace.yaxis!=='y')||trace.visible===false||trace.visible==='legendonly'||trace.type!=='scatter')continue;
  let previous;
  for(let i=0;i<trace.x.length;i++){
   const x=axis.d2l(trace.x[i]),y=trace.y[i];
   if(y==null||!Number.isFinite(y)){previous=null;continue;}
   if(x>=start&&x<=end)include(y);
   if(previous&&x>previous.x){
    for(const edge of [start,end])if(previous.x<edge&&edge<x)include(previous.y+(y-previous.y)*(edge-previous.x)/(x-previous.x));
   }
   previous={x,y};
  }
 }
 if(!Number.isFinite(low))return;
 const padding=high>low?(high-low)*.06:Math.max(Math.abs(low)*.005,1e-6),next=[low-padding,high+padding],old=plot.layout.yaxis.range;
 if(plot._coYBounds){next[0]=Math.max(plot._coYBounds[0],next[0]);next[1]=Math.min(plot._coYBounds[1],next[1]);}
 if(old&&next.every((v,i)=>Math.abs(v-old[i])<1e-8))return;
 return Plotly.relayout(plot,{'yaxis.range':next,'yaxis.autorange':false});
}
function bindValueAutoscale(plot){
 if(plot._coValueAutoscale)return;plot._coValueAutoscale=true;
 let queued=false;
 const schedule=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;Promise.resolve(fitVisibleValueAxis(plot)).catch(console.error);});};
 plot.on('plotly_relayout',event=>{if(Object.keys(event).some(k=>k.startsWith('xaxis.range')||k==='xaxis.autorange'))schedule();});
 plot.on('plotly_restyle',schedule);
}
// Stable rainbow colours identify a portfolio; stroke identifies its sales policy.
const portfolioStyleKeys=['MODEL:STOCHASTIC','MODEL:STOCHASTIC2','MODEL:STOCHA','MODEL:STOCH2A','MODEL:MARKOWITZ','MODEL:MINIMAX','MODEL:ROBUST','MODEL:UPDATE2','MODEL:UPDATE3','MODEL:NETSD','REGIME:NETSD:R1','REGIME:NETSD:R2','REGIME:NETSD:R3','REGIME:NETSD:R4'];
function comparisonStyle(p){
 if(window.ChartEntityStyles)return ChartEntityStyles.style(p.id||p.label);
 const policy=String(p.policy||String(p.id).split(':').at(-1)).toUpperCase();
 const key=String(p.id||p.model||p.label).replace(/:(NO_INITIAL_SALES|NO_SALE|SALE)$/i,'').toUpperCase();
 const index=portfolioStyleKeys.indexOf(key);
 let hash=0;for(const char of key)hash=(hash*31+char.charCodeAt(0))>>>0;
 const hue=index>=0?Math.round(index*330/portfolioStyleKeys.length):hash%360;
 return {color:'hsl('+hue+', 78%, 38%)',dash:(policy==='NO_SALE'||policy==='BENCHMARK')?'solid':policy==='NO_INITIAL_SALES'?'dot':'dash'};
}
function setupPortfolioPicker(){
 const select=$('co-portfolios');select.replaceChildren();
 const groups=new Map();
 for(const [index,p] of [...data.portfolio_comparison.portfolios].sort((a,b)=>Number(!!b.analytical_benchmark)-Number(!!a.analytical_benchmark)).entries()){
  if(!groups.has(p.group)){const g=document.createElement('optgroup');g.label=p.group;groups.set(p.group,g);select.append(g)}
  const option=document.createElement('option');option.value=p.id;option.textContent=p.label;option.style.color=comparisonStyle(p).color;
  if(p.status!=='available'){option.disabled=true;option.textContent+=' / unavailable'}
  groups.get(p.group).append(option);
 }
}
function savedCompositionComparison(portfolio){
 const current=data.acquisition_basis?.positions?Object.fromEntries(Object.entries(data.acquisition_basis.positions).map(([a,r])=>[a,Number(r.units)])):data.holdings;
 const snapshot=JSON.parse($('current-market-quotes-data').textContent).quotes,marks={};
 for(const [a,r] of Object.entries(snapshot))if(Number.isFinite(r.price)&&r.price>0)marks[a.replace('US:','US_')]={price_EUR:r.price,date:r.date};
 Object.assign(marks,data.quotes);
 const excluded=new Set(['CASH_EUR',...(data.fixed_income_details||[]).map(r=>r.asset)]);
 const assets=[...new Set([...Object.keys(current),...Object.keys(portfolio.units)])].filter(a=>!excluded.has(a)&&(current[a]||portfolio.units[a])).sort();
 const basis=Number(modelManifest?.execution_constraints?.total_initial_model_wealth_EUR??modelManifest?.wealth_EUR);if(!(basis>0))throw Error('Missing sealed model capital');const missing=[];
 for(const [i,asset] of modelManifest.assets.entries())marks[asset]={price_EUR:modelManifest.p0[i],date:modelManifest.quote_dates?.[asset]||modelManifest.market?.share_last};
 const rows=assets.map(asset=>{
  const held=Number(current[asset]||0),target=Number(portfolio.units[asset]||0),mark=marks[asset];
  if(!(mark?.price_EUR>0))missing.push(asset);
  const wc=mark?.price_EUR>0?held*mark.price_EUR/basis:null,wp=mark?.price_EUR>0?target*mark.price_EUR/basis:null;
  return {asset,held,target,delta:target-held,currentWeight:wc,targetWeight:wp,weightDelta:wc==null?null:wp-wc,priceDate:mark?.date};
 });
 const L1=missing.length?null:rows.reduce((sum,r)=>sum+Math.abs(r.weightDelta),0);
 const L2=missing.length?null:Math.hypot(...rows.map(r=>r.weightDelta));
 const cashRows=[];const pools=modelManifest.execution_constraints?.funding_pools;
 if(pools&&!portfolio.analytical_benchmark){
  for(const us of [false,true]){
   let currentInvested=0,targetInvested=0;
   for(const [i,asset] of modelManifest.assets.entries())if(asset.startsWith('US_')===us){currentInvested+=Number(current[asset]||0)*modelManifest.p0[i];targetInvested+=Number(portfolio.units[asset]||0)*modelManifest.p0[i]}
   const opening=us?Number(pools.US.opening_cash_EUR):Number(pools.BALTIC_ROBUR.model_capital_EUR)-currentInvested;
   const remaining=opening+currentInvested-targetInvested;
   cashRows.push({asset:us?'CASH_US_EUR':'CASH_BALTIC_ROBUR_EUR',name:us?'US model-budget cash, EUR':'Baltic / Robur model-budget cash, EUR',held:opening,target:remaining,delta:remaining-opening,currentWeight:opening/basis,targetWeight:remaining/basis,weightDelta:(remaining-opening)/basis});
  }
 }
 return {rows,L1,L2,basis,missing,cashRows};
}
function showHistoricalSavedComposition(id){
 const portfolio=data.portfolio_comparison.portfolios.find(p=>p.id===id);
 if(!portfolio)return;
 let panel=$('co-saved-composition');
 if(!panel){panel=document.createElement('section');panel.id='co-saved-composition';panel.setAttribute('aria-live','polite');$('co-best-methods').after(panel)}
 const names=new Map(data.composition.map(row=>[row.asset,row.name]));
 const comparison=savedCompositionComparison(portfolio);
 const qty=x=>String(x),signed=x=>(x>0?'+':'')+qty(x);
 const places=x=>{const [mantissa,exponent='0']=String(x).toLowerCase().split('e');return Math.max(0,(mantissa.split('.')[1]||'').length-Number(exponent))};
 const difference=(a,b)=>{const value=Number((a-b).toFixed(Math.min(20,Math.max(places(a),places(b)))));return value===0&&a!==b?a-b:value};
 const weight=x=>x==null?'\u2014':(100*x).toFixed(4)+'%';
 const rows=comparison.rows.map(r=>[esc(r.asset),esc(data.names?.[r.asset]||names.get(r.asset)||r.asset),esc(qty(r.held)),esc(qty(r.target)),esc(signed(difference(r.target,r.held))),weight(r.currentWeight),weight(r.targetWeight),r.weightDelta==null?'\u2014':(r.weightDelta>0?'+':'')+(100*r.weightDelta).toFixed(4)]);
 const cashRows=comparison.cashRows.map(r=>[esc(r.asset),esc(r.name),esc(eur(r.held)),esc(eur(r.target)),esc(eur(r.delta)),weight(r.currentWeight),weight(r.targetWeight),(r.weightDelta>0?'+':'')+(100*r.weightDelta).toFixed(4)]);
 const footer=cashRows.length?'<tfoot>'+cashRows.map(r=>'<tr class="co-model-budget-cash">'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'<tr class="co-model-budget-total"><td colspan="5"><strong>Total including model-budget cash</strong></td><td>'+weight([...comparison.rows,...comparison.cashRows].reduce((v,r)=>v+r.currentWeight,0))+'</td><td>'+weight([...comparison.rows,...comparison.cashRows].reduce((v,r)=>v+r.targetWeight,0))+'</td><td>0.0000</td></tr></tfoot>':'';
 panel.dataset.portfolioId=id;panel.dataset.l1=comparison.L1??'';panel.dataset.l2=comparison.L2??'';panel.dataset.basisEur=comparison.basis;
 const metrics=comparison.missing.length?'<p class="co-composition-distance">L1 / L2 unavailable: missing dated EUR prices for '+esc(comparison.missing.join(', '))+'.</p>':'<p class="co-composition-distance"><strong>L1: '+comparison.L1.toFixed(6)+'</strong> ('+(100*comparison.L1).toFixed(4)+' pp) &nbsp; <strong>L2: '+comparison.L2.toFixed(6)+'</strong> ('+(100*comparison.L2).toFixed(4)+' pp).</p>';
 panel.innerHTML='<button type="button" data-close-composition>Close composition</button><h4 tabindex="-1">'+esc(portfolio.label)+' \u2014 initial composition versus Current</h4><p>Confirmed Current quantities versus the saved initial model targets. Positive change means an addition; negative means a reduction. Positions held only in Current have target zero. These differences are a comparison with an earlier model snapshot, not a newly optimised order list.</p><div class="co-saved-composition-scroll" tabindex="0" role="region" aria-label="Current and target composition">'+table(['Asset','Name','Current units','Target units','Change, units','Current weight %','Target weight %','Change, pp'],rows).replace('<table>','<table class="horizontal-summary-group co-saved-composition-table">').replace('</table>',footer+'</table>')+'</div>'+metrics+'<p class="co-note">Common model-capital basis: '+eur(comparison.basis)+'. For each share/fund, both quantities use the same dated EUR mark from the report snapshot through '+esc(data.asof)+', not live watch quotes. Weights = units \u00d7 sealed model mark / '+eur(comparison.basis)+'. L1 = sum of absolute weight differences; L2 = square root of the sum of squared weight differences. Cash rows show the model-budget balances in each separate pool, not the reported broker cash balance. They complete the allocation to 100% and are excluded from L1/L2. Direct fixed income and later conditional trades are excluded; weights are not renormalised. L1/2 is not automatically one-way turnover. <a href="#portfolio-allocation-distance-method">Methodology</a>.</p>';
 const sample=performanceWindow==='FULL'?portfolio.performance:performanceWindows?.windows[performanceWindow]?.portfolio_metrics?.[id];
 const sampleNote=document.createElement('p');sampleNote.className='co-composition-sample';sampleNote.dataset.performanceWindow=performanceWindow;
 sampleNote.textContent='Performance window: '+performanceWindow+' | '+(sample?.first||'Unavailable')+' to '+(sample?.last||'Unavailable')+' | '+(sample?.observations??0)+' return observations. Model snapshot: '+data.asof+'. Section1.1 has its own historical/regime window; changing that window must preserve this allocation.';
 panel.querySelector('h4').after(sampleNote);
 const openProfile=document.createElement('button');openProfile.type='button';openProfile.dataset.openProfileAllocation=id;openProfile.textContent='Show this exact allocation in section1.1';sampleNote.after(openProfile);
 panel.hidden=false;panel.querySelector('h4').focus();panel.scrollIntoView({block:'nearest'});
}
async function showSavedComposition(id){
 showHistoricalSavedComposition(id);
 const portfolio=data.portfolio_comparison.portfolios.find(p=>p.id===id);
 if(!portfolio||portfolio.policy!=='SALE'||portfolio.analytical_benchmark||modelManifest?.execution_constraints?.funding_pools?.sales_reinvestment_required)return;
 const panel=$('co-saved-composition'),historical=panel.innerHTML;delete panel.dataset.reinvestmentVerified;delete panel.dataset.allocationInputHash;
 panel.innerHTML='<button type="button" data-close-composition>Close composition</button><h4>Latest verified allocation</h4><p>Loading dated allocation and same-pool cash reconciliation...</p>';
 const archive='<details class="co-historical-composition"><summary>Historical composition underlying the older performance figures</summary><p>This earlier allocation predates mandatory sale-proceeds reinvestment. It is retained only to explain the historical performance figures and is superseded as an allocation plan.</p>'+historical+'</details>';
 try{
  const response=await fetch('portfolios-2026-12-08.json',{cache:'no-store'});if(!response.ok)throw Error('Allocation data unavailable');const latest=await response.json();
  if(panel.hidden||panel.dataset.portfolioId!==id)return;
  if(!latest.funding_policy?.sales_reinvestment_required)throw Error('Missing reinvestment policy');
  for(const [asset,units] of Object.entries(data.holdings))if(Number(latest.current_holdings[asset]||0)!==Number(units))throw Error('Confirmed inventory differs');
  let model=portfolio.model;
  if(id.startsWith('REGIME:'))model='NETSD_'+id.split(':')[2];else if(model==='NETSD')model='NETSD_FULL';
  const item=latest.cases.find(c=>c.model===model&&c.policy===portfolio.policy);
  const heading='<button type="button" data-close-composition>Close composition</button><h4 tabindex="-1">'+esc(portfolio.label)+' - latest verified initial composition versus Current</h4>';
  if(!item){panel.innerHTML=heading+'<p>No completed allocation under mandatory reinvestment is available for this model in this dated release. The older composition is not a current allocation plan. <a href="portfolios-2026-12-08.html">Verified allocations</a>.</p>'+archive;return;}
  if(!item.independent_root_validation||!item.original_independent_validation?.passed)throw Error('Independent validation missing');
  const basis=Number(latest.model_wealth_EUR),ledger=[];
  for(const us of [false,true]){
   const rows=item.allocations.filter(r=>r.asset.startsWith('US_')===us);
   const current=rows.reduce((v,r)=>v+r.current_units*r.price_EUR,0),buy=rows.reduce((v,r)=>v+Math.max(r.change_units,0)*r.price_EUR,0),sell=rows.reduce((v,r)=>v+Math.max(-r.change_units,0)*r.price_EUR,0);
   const opening=us?Number(latest.funding_policy.US.opening_cash_EUR):Number(latest.funding_policy.BALTIC_ROBUR.model_capital_EUR)-current;
   const closing=us?item.US_cash_EUR:item.NONUS_cash_EUR;
   if(buy+1e-5<sell||Math.abs(opening+sell-buy-closing)>1e-5)throw Error('Sale proceeds are not fully reconciled');
   ledger.push({name:us?'US':'Baltic / Robur',opening,buy,sell,closing});
  }
  const weight=x=>(100*x/basis).toFixed(4)+'%',signed=x=>(x>0?'+':'')+String(x);
  const rows=item.allocations.map(r=>[esc(r.asset),String(r.current_units),String(r.target_units),esc(signed(r.change_units)),eur(r.price_EUR),eur(r.target_value_EUR),weight(r.target_value_EUR)]);
  for(const r of ledger)rows.push([esc(r.name)+' cash',eur(r.opening),eur(r.closing),eur(r.closing-r.opening),'',eur(r.closing),weight(r.closing)]);
  rows.push(['<strong>Total</strong>','','','','',eur(basis),'100.0000%']);
  const L1=item.allocations.reduce((v,r)=>v+Math.abs(r.change_units*r.price_EUR/basis),0),L2=Math.hypot(...item.allocations.map(r=>r.change_units*r.price_EUR/basis));
  panel.dataset.basisEur=basis;panel.dataset.l1=L1;panel.dataset.l2=L2;panel.dataset.allocationInputHash=latest.model_input_hash;panel.dataset.reinvestmentVerified='true';
  panel.innerHTML=heading+'<p>Share closes '+esc(latest.share_close)+'; latest published fund NAV '+esc(latest.fund_NAV)+'. All sale proceeds are reinvested in the same fund. Remaining cash comes from the opening balance. The performance figures above retain their earlier model snapshot and do not describe this revised allocation.</p><div class="co-saved-composition-scroll">'+table(['Asset','Current units / cash EUR','Target units / cash EUR','Change','Price EUR','Target value EUR','Weight including cash'],rows)+'</div><p><strong>L1: '+L1.toFixed(6)+'; L2: '+L2.toFixed(6)+'</strong>. Dated common model capital '+eur(basis)+'.</p><div class="co-saved-composition-scroll">'+table(['Fund','Opening cash EUR','Sale proceeds EUR','Purchases EUR','Closing cash EUR'],ledger.map(r=>[esc(r.name),eur(r.opening),eur(r.sell),eur(r.buy),eur(r.closing)]))+'</div>'+archive;
 }catch(error){if(!panel.hidden&&panel.dataset.portfolioId===id)panel.innerHTML='<button type="button" data-close-composition>Close composition</button><h4>Latest verified allocation unavailable</h4><p>'+esc(error.message)+'. <a href="portfolios-2026-12-08.html">Open dated verified allocations</a>.</p>'+archive;}
}
function renderPerformance(selectedPortfolios,baltic){
  const fullPerformance=performanceWindow==='FULL'?data.periods.ALL:performanceWindows?.windows[performanceWindow];
  const windowNames={FULL:'Full',IS:'In-sample',OOS:'Out-of-sample'};
  if(!fullPerformance){$('co-metrics').textContent='Matched performance is unavailable for this window.';$('co-best-note').textContent='';return}
  $('co-performance-sample').textContent=windowNames[performanceWindow]+' | '+(performanceWindow==='FULL'?fullPerformance.first:fullPerformance.return_first)+' to '+fullPerformance.last+(performanceWindow==='OOS'?' | 126 return observations':'');
  const selectedPerformance=data.portfolio_comparison.portfolios.filter(p=>selectedPortfolios.has(p.id));
  const columns=['CURRENT','SP500_EUR','BERKSHIRE_EUR',baltic].filter(c=>fullPerformance.metrics[c]);
  const benchmarkLabels={CURRENT:'Current',SP500_EUR:'S&P500 EUR',BERKSHIRE_EUR:'Berkshire Hathaway B EUR'};
  const rows=[['Daily arithmetic mean','mean_daily',pct],['Annual arithmetic mean ·252 sessions','mean_annual',pct],['Daily sample STD','std_daily',pct],['Annual volatility','volatility_annual',pct],['Annual Sharpe · rf0','sharpe_annual',num],['Annual Sortino · target0','sortino_annual',num],['Rachev ·5% tails','rachev_5',num],['Historical netSD','netSD',exact],['netSD dynamic denominator','netSD_D',x=>x??'—'],['netSD observations','netSD_observations',x=>x??'—'],['Cumulative return','cumulative_return',pct],['CAGR ·252 sessions','CAGR',pct],['Maximum drawdown','maximum_drawdown',pct],['Current drawdown','current_drawdown',pct],['CVaR95 · daily loss','cvar95',pct],['VaR95 · daily loss','var95',pct],['Calmar','calmar',num],['Omega · threshold0','omega',num],['Positive-return sessions','positive_days',pct],['Best daily return','best_day',pct],['Worst daily return','worst_day',pct],['Skewness','skewness',num],['Excess kurtosis','excess_kurtosis',num],['Return observations','observations',x=>x??'—'],['First included session','first',x=>x||'?'],['Last included session','last',x=>x||'—']];
  const performanceGroups=selectedPerformance.length?Array.from({length:Math.ceil(selectedPerformance.length/3)},(_,i)=>selectedPerformance.slice(i*3,i*3+3)):[[]];
  $('co-metrics').innerHTML=performanceGroups.map(selectedPerformance=>table(['Metric',...columns.map(c=>benchmarkLabels[c]||c),...selectedPerformance.map(p=>p.label),'Best possible · Sale','Best possible · No-sale'],rows.map(([label,metric,format])=>{
   const cells=['SALE','NO_SALE'].map(policy=>{
    const best=fullPerformance.best_observed_by_policy?.[policy]?.[metric];
    const label=best?.portfolio.split('|').map(part=>part.trim()).filter(part=>!['SALE','NO_SALE','NO-SALE','NO SALE'].includes(part.toUpperCase())).join(' | ');
    return best?'<button type="button" class="co-best-value" data-composition-id="'+esc(best.candidate_id)+'" title="'+esc(label+'; open saved composition')+'" aria-label="'+esc(format(best.value)+'; '+label+'; open saved composition')+'">'+format(best.value)+'</button>':'—';
   });
   return [esc(label),...columns.map(c=>format(fullPerformance.metrics[c][metric])),...selectedPerformance.map(p=>format((performanceWindow==='FULL'?p.performance:fullPerformance.portfolio_metrics?.[p.id])?.[metric])),...cells];
  })).replace('<table>','<table class="horizontal-summary-group co-performance-table"><colgroup>'+[24,...Array(columns.length+2+selectedPerformance.length).fill(76/(columns.length+2+selectedPerformance.length))].map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup>')).join('');
  $('co-best-note').textContent=`Same saved portfolios and candidate catalogue as Full; only the date window changes. ${windowNames[performanceWindow]}: ${fullPerformance.first} to ${fullPerformance.last}. Complete-window allocations: ${fullPerformance.hypotheses_evaluated_by_policy.SALE} Sale and ${fullPerformance.hypotheses_evaluated_by_policy.NO_SALE} No-sale. Click any best-result value to open its exact saved initial composition, including the sale policy and regime. Missing history is not backfilled. Fixed initial invested holdings; excludes cash and later scenario trades. These are date-window diagnostics of today's saved allocations, not an independently selected forward OOS strategy. The preceding boundary close anchors the first OOS return; IS and OOS returns do not overlap.`;
}
// Fixed-quantity portfolio has a close series, not synchronised intraday OHLC.
// This explicitly labelled close-range SMI uses the same displayed portfolio values.
function portfolioSMI(values){
 const ema=(a,n)=>{let v=null;const alpha=2/(n+1);return a.map(x=>{if(x==null||!Number.isFinite(x))return null;v=v==null?x:alpha*x+(1-alpha)*v;return v})};
 const offset=[],range=[];
 for(let i=0;i<values.length;i++){
  const w=values.slice(Math.max(0,i-9),i+1);
  if(w.length<10||w.some(x=>x==null||!Number.isFinite(x))){offset.push(null);range.push(null);continue}
  const h=Math.max(...w),l=Math.min(...w);offset.push(values[i]-(h+l)/2);range.push(h-l);
 }
 const num=ema(ema(offset,3),3),den=ema(ema(range,3),3),smi=num.map((x,i)=>x==null||den[i]==null||den[i]<=0?null:200*x/den[i]);
 return {value:smi,signal:ema(smi,10)};
}
async function render(){
 if(!data||!root.open)return;if(rendering){pending=true;return;}rendering=true;root.dataset.rendering='true';
 try{
  const key=$('co-period').value,period=data.periods[key],begin=data.dates.findIndex(d=>d>=period.first),dates=data.dates,baltic='OMXBBGI',bands=$('co-bands').checked,small=innerWidth<500;
  const account=false;
  const graphValue=data.value,graphBands=data.bollinger;
  const normalize=a=>{const base=a.slice(begin).find(v=>v!=null);return a.map(v=>v==null||base==null?null:v/base*graphValue[begin]);};
  const traces=[];
  if(bands){
   traces.push(line('Lower Bollinger band',dates,graphBands.lower,'#a5b5bf',{line:{width:0},showlegend:false,hoverinfo:'skip'}));
   traces.push(line('Bollinger ±2σ',dates,graphBands.upper,'#a5b5bf',{showlegend:false,line:{width:0},fill:'tonexty',fillcolor:'rgba(40,110,140,.12)',hoverinfo:'skip'}));
   traces.push(line('SMA20',dates,graphBands.mean,'#8197a4',{showlegend:false,line:{color:'#8197a4',width:1,dash:'dot'}}));
  }
  const selectedPortfolios=new Set([...$('co-portfolios').selectedOptions].map(o=>o.value));
  traces.push(line('Current',dates,graphValue,'#075b78',{line:{color:'#075b78',width:2.3}}));
  traces.push(line('S&P 500',dates,normalize(data.benchmarks.SP500_EUR),'#d17a22'),line(baltic==='OMXB10'?'OMX Baltic 10':'OMX Baltic Benchmark GI',dates,normalize(data.benchmarks[baltic]),'#8262a3'));
  if(data.benchmarks.BERKSHIRE_EUR)traces.push(line('Berkshire Hathaway B · EUR',dates,normalize(data.benchmarks.BERKSHIRE_EUR),'#303d2b',{line:{color:'#303d2b',width:1.8}}));
  const selectedLegend=[];
  for(const [index,p] of data.portfolio_comparison.portfolios.entries()){
   if(!selectedPortfolios.has(p.id))continue;
   const first=p.values.findIndex((v,i)=>i>=begin&&v!=null&&v>0),style=comparisonStyle(p);
   if(first<0)continue;
   const values=p.values.map(v=>v==null?null:v/p.values[first]*graphValue[first]);
   traces.push(line(p.label.replace('; later sales allowed',''),dates,values,style.color,{showlegend:true,meta:{portfolio_id:p.id},line:{color:style.color,width:1.7,dash:style.dash}}));
   selectedLegend.push({label:p.label,...style});
  }
  if($('co-selected-lines-list'))$('co-selected-lines-list').innerHTML=selectedLegend.map(p=>'<div class="co-selected-line"><span style="border-color:'+p.color+';border-top-style:'+(p.dash==='solid'?'solid':p.dash==='dash'?'dashed':'dotted')+'"></span><span>'+esc(p.label)+'</span></div>').join('');
  traces.push(line('Stoch RSI %K',dates,data.stoch_rsi.K,'#096e94',{yaxis:'y2',showlegend:false}),line('Stoch RSI %D',dates,data.stoch_rsi.D,'#c47b29',{yaxis:'y2',showlegend:false}));
  const smi=portfolioSMI(graphValue);
  traces.push(line('SMI (close-range)',dates,smi.value,'#087c92',{yaxis:'y4',showlegend:false}),line('SMI EMA(10)',dates,smi.signal,'#c56e00',{yaxis:'y4',showlegend:false,line:{color:'#c56e00',width:1.6,dash:'dash'}}));
  const regimes=data.regimes.map(r=>r==null?0:r);
  traces.push({type:'heatmap',name:'Market regime',showlegend:false,x:dates,y:[0],z:[regimes],yaxis:'y3',zmin:0,zmax:4,colorscale:regimeColors.flatMap((c,i)=>[[Math.max(0,(i-.5)/4),c],[Math.min(1,(i+.5)/4),c]]),showscale:false,text:[regimes.map(r=>regimeNames[r])],hovertemplate:'%{x}<br>%{text}<extra></extra>'});
  const compactMain=$('current-overview-price').getBoundingClientRect().width<750;
  const main=layout('',small?800:880);
  main.uirevision='co-period-'+key;main.yaxis={domain:[.60,1],tickformat:',.0f',automargin:true,title:{text:'EUR'}};
  main.yaxis2={domain:[.36,.52],range:[0,100],anchor:'x',fixedrange:true,title:{text:'Stoch RSI'}};
  main.yaxis4={domain:[.14,.28],range:[-105,105],anchor:'x',fixedrange:true,title:{text:'SMI'}};
  main.yaxis3={domain:[.01,.07],range:[-.5,.5],anchor:'x',visible:false,fixedrange:true};
  main.xaxis={type:'date',anchor:'y3',range:[period.first,period.last],automargin:true,rangeslider:{visible:true,range:[data.first,data.last],thickness:.07}};
  main.legend.traceorder='normal';main.legend.maxheight=90;main.legend.itemdoubleclick=false;main.legend.y=1.10;main.margin.t=90;
  main.annotations=[{xref:'paper',yref:'paper',x:0,y:.55,text:'Stochastic RSI ·14 /14 /3 /3',showarrow:false,xanchor:'left',font:{size:11}},{xref:'paper',yref:'paper',x:0,y:.085,text:'Market regime',showarrow:false,xanchor:'left',font:{size:11}}];
  main.annotations.push({xref:'paper',yref:'paper',x:0,y:.31,text:'SMI (10,3,3,10) - close-range approximation',showarrow:false,xanchor:'left',font:{size:11}});
  main.shapes=[20,80].map(y=>({type:'line',xref:'paper',yref:'y2',x0:0,x1:1,y0:y,y1:y,line:{color:'#b1bfca',dash:'dot',width:1}}));
  main.shapes.push(...[-40,40].map(y=>({type:'line',xref:'paper',yref:'y4',x0:0,x1:1,y0:y,y1:y,line:{color:'#b1bfca',dash:'dot',width:1}})));
  $('current-overview-price').style.height=main.height+'px';
  await Plotly.react('current-overview-price',traces,main,cfg);
  const valuePlot=$('current-overview-price');if(!valuePlot._coCurrentPinned){valuePlot._coCurrentPinned=true;valuePlot.on('plotly_legendclick',e=>e.data[e.curveNumber].name==='Current'?false:undefined);}bindValueAutoscale(valuePlot);await fitVisibleValueAxis(valuePlot);
  $('co-context').textContent=(data.total_holdings_value_EUR!=null?`Total holdings ${eur(data.total_holdings_value_EUR)} · ${data.total_holdings_count} positions (bonds at indicative bid; savings notes at nominal; cash ${eur(data.reported_cash_EUR)}). `:'')+(account?'Chart: total-value illustration with constant latest fixed-income marks and reported cash; not historical bond quotes. ':'Chart: shares/fund price history only. ')+`Archived performance covers ${Object.keys(data.holdings).length} shares/fund positions (${eur(data.current_value_EUR)}). The correlation matrix separately uses ${Object.keys(data.current_correlation_snapshot?.holdings||data.holdings).length} confirmed current shares/funds and its displayed observation dates. Drag or zoom the common time axis to move all four panels together. Chart rebasing follows History: ${period.first}–${period.last}. Performance sample uses the separate Full / In-sample / Out-of-sample buttons below. S&P500 last close ${data.benchmark_last.SP500_EUR}; Baltic index last close ${data.benchmark_last[baltic]}. Berkshire Hathaway B (individual share, EUR) last close ${data.benchmark_last.BERKSHIRE_EUR||'unavailable'}.`;
  $('co-context').textContent+=' Portfolio SMI uses the 10-observation range of daily closing values, double EMA(3) smoothing and EMA(10) signal; it is a close-range approximation because synchronised portfolio intraday highs/lows are unavailable.';
  if(data.acquisition_basis?.analytics_recalculation_pending)$('co-context').textContent+=' Composition uses '+Object.keys(data.acquisition_basis.holdings).length+' newly confirmed positions; historical charts, performance and model comparisons still use their separately dated '+Object.keys(data.holdings).length+'-position snapshot until recalculation.';
  if(data.model_snapshot_notice)$('co-context').textContent+=' '+data.model_snapshot_notice;
  $('co-regime-note').textContent=`Latest classified session: ${data.latest_classified_regime.date} — ${regimeNames[data.latest_classified_regime.regime]}. R1 blue; R2 amber; R3 purple; R4 red; unclassified grey. Missing regime dates are not filled.`;
  renderPerformance(selectedPortfolios,baltic);
  if($('co-correlations').open){
  const snapshot=data.current_correlation_snapshot, cp=snapshot?.periods[key], method=$('co-correlation-method').value, tree=cp?cp.methods[method].tree:period.correlation_clustering[method], order=cp?cp.methods[method].order:tree.order, universe=snapshot?.asset_order||data.asset_order, corrNames=snapshot?.names||data.names, assets=order.map(i=>universe[i]);
  const host=$('current-overview-correlations'),size=Math.floor(host.getBoundingClientRect().width);
  const compact=size<360,margin={l:8,r:compact?68:85,t:compact?30:35,b:compact?95:115},pw=size-margin.l-margin.r,ph=size-margin.t-margin.b,side=Math.min(pw*.78,ph*.78),xd=[.18,.18+side/pw],yd=[0,side/ph];
  const shortNames={EQUAL_WEIGHT_CURRENT:'1/N',BERKSHIRE_EUR:'Berkshire EUR',SP500_EUR:'S&P 500 EUR'}; const labels=assets.map(a=>shortNames[a]||(a.startsWith('US_')?a.slice(3):a.startsWith('SE')?corrNames[a].replace('Swedbank Robur ','').slice(0,19):a));
  const positions=assets.map((_,i)=>i),z=order.map(i=>order.map(j=>(cp?cp.methods[method].matrix:period.correlations[method])[i][j]));
  const cl=layout((method==='pearson'?'Pearson':'Spearman')+' correlations / Ward',size);Object.assign(cl,{width:size,height:size,autosize:false,margin,showlegend:false,hovermode:'closest'});
  cl.xaxis={domain:xd,range:[-.5,assets.length-.5],tickmode:'array',tickvals:positions,ticktext:labels,tickangle:-60,tickfont:{size:8},fixedrange:true,showgrid:false,zeroline:false};
  cl.yaxis={domain:yd,range:[assets.length-.5,-.5],tickmode:'array',tickvals:positions,ticktext:labels,side:'right',tickfont:{size:8},fixedrange:true,showgrid:false,zeroline:false};
  cl.yaxis2={domain:[yd[1]+.04,1],range:[0,(tree.max_height||1)*1.05],anchor:'x',visible:false,fixedrange:true};
  cl.xaxis2={domain:[0,.14],range:[(tree.max_height||1)*1.05,0],anchor:'y',visible:false,fixedrange:true};
  const corrTraces=[{type:'heatmap',x:positions,y:positions,z,customdata:assets.map(a=>assets.map(b=>a+' / '+corrNames[a]+'<br>'+b+' / '+corrNames[b])),zmin:-1,zmax:1,colorscale:[[0,'#2166ac'],[.5,'#ffffff'],[1,'#b2182b']],reversescale:false,colorbar:{title:{text:'Correlation'},orientation:'h',x:xd[0]+(xd[1]-xd[0])/2,y:-(compact?75:90)/ph,len:xd[1]-xd[0],thickness:7,tickfont:{size:8},outlinewidth:0},hovertemplate:'%{customdata}<br>Correlation %{z:.3f}<extra></extra>'}];
  for(const branch of tree.segments){
   corrTraces.push({type:'scatter',mode:'lines',x:branch.positions,y:branch.heights,xaxis:'x',yaxis:'y2',line:{color:'#354b5e',width:1.2},hoverinfo:'skip',showlegend:false});
   corrTraces.push({type:'scatter',mode:'lines',x:branch.heights,y:branch.positions,xaxis:'x2',yaxis:'y',line:{color:'#354b5e',width:1.2},hoverinfo:'skip',showlegend:false});
  }
  await Plotly.react(host,corrTraces,cl,{...cfg,scrollZoom:false});
  $('co-correlation-note').textContent=(snapshot?Object.keys(snapshot.holdings).length+' current shares/funds + 1/N, Berkshire and S&P 500; correlations through '+snapshot.asof+'. '+cp.observations+' common returns. Missing history: '+(cp.missing.join(', ')||'none')+'. ':assets.length+' held assets; '+period.correlation_observations+' returns. ')+(tree.status==='available'?'Ward hierarchy for the selected history and correlation method; branch height is merge distance.':'Ward unavailable: '+tree.reason+'.')+' Red: positive correlation; blue: negative; empty: unavailable. Both dendrograms and the matrix use the same leaf order. '+(snapshot?snapshot.semantics:'');
  const take=a=>a.slice(begin),selectedDates=dates.slice(begin);
  await Plotly.react('current-overview-rolling-correlation',[line('Pairwise10th percentile',selectedDates,take(data.rolling_correlation.p10),'#b2c9d0',{showlegend:false,line:{width:0}}),line('10th–90th percentile',selectedDates,take(data.rolling_correlation.p90),'#b2c9d0',{fill:'tonexty',fillcolor:'rgba(30,110,130,.15)',line:{width:0}}),line('Median pairwise correlation',selectedDates,take(data.rolling_correlation.median),'#176d82')],{...layout('Rolling63-session holdings-only correlations',235),uirevision:'co-rolling-'+key,yaxis:{tickformat:'.2f',automargin:true}},cfg);
  const rollingPlot=$('current-overview-rolling-correlation');rollingPlot._coYBounds=[-1,1];bindValueAutoscale(rollingPlot);await fitVisibleValueAxis(rollingPlot);
  }
  refreshCompositionCells();
  if($('co-maturity')?.open&&data.fixed_income_maturity){const m=data.fixed_income_maturity;await Plotly.react('current-overview-maturity',[line('Fixed-income principal',m.dates,m.principal_outstanding,'#b48328',{stackgroup:'principal',line:{color:'#b48328',shape:'hv'}}),line('Cash',m.dates,m.cash,'#34836c',{stackgroup:'principal',line:{color:'#34836c',shape:'hv'}})],{...layout('Scheduled principal conversion — no reinvestment assumed',310),yaxis:{title:{text:'Nominal principal and cash, EUR'},rangemode:'tozero'}},cfg);}
  if($('co-fixed-income-rows'))$('co-fixed-income-rows').innerHTML=(data.fixed_income_details||[]).map(r=>'<details id="co-fi-'+esc(r.asset)+'"><summary>'+esc(r.asset+' — '+r.name)+'</summary><p>'+esc(r.instrument_code)+' · '+esc(r.units)+' units · annual coupon '+pct(r.annual_interest_rate)+' on nominal · maturity '+esc(r.maturity_date)+'. Valuation: '+esc(r.valuation.basis)+'; unit value '+eur(r.price_EUR)+', position '+eur(r.value_EUR)+'. '+esc(r.valuation.note)+(r.valuation.source?' <a href="'+esc(r.valuation.source)+'" target="_blank" rel="noopener">Quote source</a>':'')+'</p></details>').join('');
  root.dataset.ready='true';root.dataset.period=key;
 }finally{rendering=false;root.dataset.rendering='false';if(pending){pending=false;queueMicrotask(()=>render().catch(console.error));}}
}

let lastCompositionQuoteLoad=0,compositionQuoteRefresh;
async function refreshDisplayedComposition(){
 if(!data||!root.open||document.hidden||Date.now()-lastCompositionQuoteLoad<300000)return;
 if(compositionQuoteRefresh)return compositionQuoteRefresh;
 compositionQuoteRefresh=(async()=>{
  try{
   const response=await fetch('watch-latest-quotes.json',{cache:'no-store'});
   if(!response.ok)throw Error('Latest quotes HTTP '+response.status);
   const watch=await response.json();
   await loadAcquisitionBasis(watch);
   refreshCompositionCells();
   root.dataset.compositionQuoteCheck=watch.checked_at_UTC||'';
   root.dataset.compositionQuoteRefresh='ready';
  }catch(error){
   root.dataset.compositionQuoteRefresh='failed';
   console.warn('Latest composition refresh failed; retaining last dated values',error);
  }finally{compositionQuoteRefresh=null;}
 })();
 return compositionQuoteRefresh;
}
// Refresh only visible holdings, not historical charts, metrics or frozen plans.
setInterval(refreshDisplayedComposition,300000);
window.addEventListener('focus',refreshDisplayedComposition);
document.addEventListener('visibilitychange',refreshDisplayedComposition);
root.addEventListener('toggle',()=>{if(root.open)refreshDisplayedComposition()});
$('co-composition').addEventListener('toggle',()=>{if($('co-composition').open)refreshDisplayedComposition()});

async function loadAcquisitionBasis(watchSnapshot){
 const response=await fetch('current-cost-basis.json',{cache:'no-store'});if(!response.ok)throw Error('Acquisition basis HTTP '+response.status);const basis=await response.json();
 const quoteResponse=watchSnapshot?null:await fetch('watch-latest-quotes.json',{cache:'no-store'});if(watchSnapshot||quoteResponse.ok){
  const watch=watchSnapshot||await quoteResponse.json();
  for(const row of basis.composition){
   if(!basis.positions[row.asset])continue;const quote=watch.prices?.[row.asset];if(!(quote?.price_EUR>0)||quote.date<row.date)continue;
   const oldPrice=row.price_EUR;
   // Period changes are recomputed below from dated history, even when the quote advances to a new session.
   row.price_EUR=quote.price_EUR;row.date=quote.date;row.value_EUR=row.units*row.price_EUR;row.unrealised_gain_EUR=row.value_EUR-row.cost_basis_EUR;row.changes.since_last_buy=row.value_EUR/row.cost_basis_EUR-1;
  }
  const invested=basis.composition.filter(r=>basis.positions[r.asset]);const total=invested.reduce((sum,r)=>sum+r.value_EUR,0);for(const row of invested)row.weight=row.value_EUR/total;
  const account=basis.composition.find(r=>r.asset==='CURRENT');if(account)account.value_EUR=basis.composition.filter(r=>r.asset!=='CURRENT').reduce((sum,r)=>sum+r.value_EUR,0);
 }
 for(const row of basis.composition){
  if(!basis.positions[row.asset])continue;
  const history=basis.price_change_history?.[row.asset]||[];
  row.baseline_dates={};row.price_change_notes={};
  const end=row.date?.slice(0,10),date=end?new Date(end+'T00:00:00Z'):null;
  if(!date||!Number.isFinite(date.getTime()))continue;
  const y=date.getUTCFullYear(),m=date.getUTCMonth(),d=date.getUTCDate();
  const monthDate=new Date(Date.UTC(y,m-1,Math.min(d,new Date(Date.UTC(y,m,0)).getUTCDate())));
  const cutoffs={day:end,month:monthDate.toISOString().slice(0,10),YTD:y+'-01-01'};
  for(const key of ['day','month','YTD']){
   const base=history.filter(([day,price])=>(key==='day'?day<cutoffs[key]:day<=cutoffs[key])&&price>0).at(-1);
   row.changes[key]=base?row.price_EUR/base[1]-1:null;
   row.baseline_dates[key]=base?.[0]||null;
   row.price_change_notes[key]=base?'EUR price '+row.price_EUR+' on '+end+' versus close '+base[1]+' on '+base[0]:'Historical baseline unavailable';
  }
 }
 const securities=basis.composition.filter(r=>basis.positions[r.asset]);
 const account=basis.composition.find(r=>r.asset==='CURRENT');
 if(account){
  account.partial_changes=true;account.change_notes={};account.change_amounts_EUR={};
  for(const key of ['day','month','YTD']){
   const complete=securities.every(r=>Number.isFinite(r.changes[key])&&r.changes[key]>-1);
   const delta=complete?securities.reduce((sum,r)=>sum+r.value_EUR-r.value_EUR/(1+r.changes[key]),0):null;
   account.changes[key]=delta==null?null:delta/(account.value_EUR-delta);account.change_amounts_EUR[key]=delta;
   account.change_notes[key]='Shares/funds price movement only; fixed-income marks and cash held constant. Fixed current units, not realised account performance.';
  }
 }
 data.composition=basis.composition;data.acquisition_basis=basis;lastCompositionQuoteLoad=Date.now();
}
function initialValueCell(cost){return Number.isFinite(cost)?eur(cost):'\u2014';}
function acquisitionCell(row){
 const ret=row.changes?.since_last_buy;if(ret==null)return changeCell(null);
 const average=row.average_acquisition_price_EUR;
 return '<span class="co-acquisition-percent" title="Average acquisition '+eur(average)+'; open-position cost '+eur(row.cost_basis_EUR)+'; excludes realised sales and dividends">'+changeCell(ret)+'</span>';
}
async function load(){if(loaded)return loaded;loaded=(async()=>{const response=await fetch('current-overview.json',{cache:'no-store'});if(!response.ok)throw Error('Portfolio data HTTP'+response.status);const raw=await response.text();data=JSON.parse(raw);const modelResponse=await fetch('interactive/corrected-tree/manifest.json',{cache:'no-store'});if(!modelResponse.ok)throw Error('Model capital metadata unavailable');modelManifest=await modelResponse.json();if(modelManifest.input_hash!==data.model_input_hash)throw Error('Model metadata and Current data have different revisions');try{const windows=await fetch('current-performance-windows.json',{cache:'no-store'});if(windows.ok){const candidate=await windows.json();const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,'0')).join('');if(candidate.source_current_sha256===digest)performanceWindows=candidate;else console.warn('Performance windows belong to another overview')}}catch(error){console.warn('Performance windows unavailable',error)}const correlations=await fetch('current-correlations.json',{cache:'no-store'});if(correlations.ok)data.current_correlation_snapshot=await correlations.json();await loadAcquisitionBasis();setupPortfolioPicker();$('co-period').value=data.default_period||'1Y';await plotly();$('current-overview-price').replaceChildren();await render();})();return loaded;}
function selectProfileAllocation(id){
 const plan=data.portfolio_comparison.portfolios.find(p=>p.id===id);if(!plan)return;
 const model=document.querySelector('input[name="portfolio-scope"][value="'+plan.model+'"]'),policy=document.querySelector('input[name="sale-policy"][value="'+plan.policy+'"]');
 if(!model||!policy)return;
 model.checked=true;policy.checked=true;
 const history=document.querySelector('select[name="profile-history-regime"]');if(history){history.value=plan.regime||'FULL';history.dispatchEvent(new Event('change',{bubbles:true}))}
 for(const input of [model,policy])input.dispatchEvent(new Event('change',{bubbles:true}));
 const section=document.getElementById('analytics-1-1');for(let p=section;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;section?.scrollIntoView({block:'start'});
}
function selectPerformanceWindow(key,focus=false){
 performanceWindow=key;
 root.querySelectorAll('[data-performance-window]').forEach(button=>{const selected=button.dataset.performanceWindow===key;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;if(selected){$('co-performance-panel').setAttribute('aria-labelledby',button.id);if(focus)button.focus()}});
 if(data)renderPerformance(new Set([...$('co-portfolios').selectedOptions].map(o=>o.value)),'OMXBBGI');
 const panel=$('co-saved-composition');if(data&&panel&&!panel.hidden&&panel.dataset.portfolioId)showSavedComposition(panel.dataset.portfolioId).catch(console.error);
}
root.querySelectorAll('[data-performance-window]').forEach(button=>{
 button.addEventListener('click',()=>selectPerformanceWindow(button.dataset.performanceWindow));
 button.addEventListener('keydown',event=>{const keys=['FULL','IS','OOS'];let i=keys.indexOf(performanceWindow);if(event.key==='ArrowRight')i=(i+1)%3;else if(event.key==='ArrowLeft')i=(i+2)%3;else if(event.key==='Home')i=0;else if(event.key==='End')i=2;else return;event.preventDefault();selectPerformanceWindow(keys[i],true)});
});
root.addEventListener('toggle',()=>{if(root.open)load().then(render).catch(e=>{$('current-overview-price').textContent='Unable to load Current analytics: '+e.message;loaded=null;});});
['co-period','co-bands','co-correlation-method','co-portfolios','co-include-fixed'].forEach(id=>$(id)?.addEventListener('change',()=>render().catch(console.error)));
$('co-correlations').addEventListener('toggle',()=>{if($('co-correlations').open)render().catch(console.error)});
$('co-maturity')?.addEventListener('toggle',()=>{if($('co-maturity').open)render().catch(console.error)});
$('co-composition').addEventListener('toggle',()=>{if($('co-composition').open)renderComposition()});
$('co-portfolios-reset').addEventListener('click',()=>{for(const option of $('co-portfolios').options)option.selected=false;render().catch(console.error)});
root.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open&&window.Plotly)requestAnimationFrame(()=>d.querySelectorAll('.js-plotly-plot').forEach(p=>Plotly.Plots.resize(p)));}));
root.addEventListener('click',event=>{
 const profile=event.target.closest('[data-open-profile-allocation]');if(profile){selectProfileAllocation(profile.dataset.openProfileAllocation);return;}
 const best=event.target.closest('[data-composition-id]');if(best){showSavedComposition(best.dataset.compositionId);return;}
 if(event.target.closest('[data-close-composition]')){$('co-saved-composition').hidden=true;root.querySelector('[data-composition-id]')?.focus();return;}
 const fixed=event.target.closest('a.co-fixed-income-link');if(fixed){const target=document.getElementById(fixed.hash.slice(1));if(target){event.preventDefault();for(let p=target;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;target.scrollIntoView({block:'start'});}return;}
 const link=event.target.closest('a.co-asset-link');if(!link)return;const target=document.getElementById(link.hash.slice(1));if(!target){if(document.getElementById('analytics-1-1')?.dataset.reportState==='under-update'){event.preventDefault();location.href='version-1d/index.html'+link.hash;}return;}event.preventDefault();
 for(const [name,value] of [['portfolio-scope','CURRENT'],['profile-update-mode','ALL'],['profile-instrument-type','ALL']]){const r=document.querySelector('input[name="'+name+'"][value="'+value+'"]');if(r){r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));}}
 document.querySelectorAll('#analytics-1-1 .profile-filters input[type=checkbox]').forEach(c=>c.checked=true);
 const selected=document.querySelector('input[name="portfolio-scope"][value="CURRENT"]');if(selected)selected.dispatchEvent(new Event('change',{bubbles:true}));
 target.hidden=false;for(let p=target;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
 history.pushState(null,'',link.hash);target.scrollIntoView({behavior:'smooth',block:'start'});
});
let timer;window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(root.open&&data)render().catch(console.error)},180);});
if(root.open)load().catch(console.error);
})();
