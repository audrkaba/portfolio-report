(() => {
 'use strict';
 const init=()=>{
  let root=document.getElementById('daily-market-watch');const dataNode=document.getElementById('daily-market-watch-data');if(!root||!dataNode)return;
  // Upgrade previously published expanded markup without changing its data.
  if(root.tagName!=='DETAILS'){
   const disclosure=document.createElement('details');for(const a of root.attributes)disclosure.setAttribute(a.name,a.value);
   const heading=root.querySelector('.watch-heading'),summary=document.createElement('summary');summary.className='watch-heading';
   while(heading?.firstChild)summary.append(heading.firstChild);heading?.remove();disclosure.append(summary);
   while(root.firstChild)disclosure.append(root.firstChild);root.replaceWith(disclosure);root=disclosure;
  }
  const summary=root.querySelector(':scope > summary');if(summary){summary.style.display='list-item';summary.style.cursor='pointer'}
  const data=JSON.parse(dataNode.textContent),number=(x,d=2)=>Number.isFinite(x)?x.toLocaleString('en-GB',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
  let latestQuotes={},costBasis=null;
  const holdingUnits=r=>Number(costBasis?.holdings?.[r.asset]??actualHoldings?.[r.asset.replace(/^US_/,'US:')]??actualHoldings?.[r.asset]??r.held_units??0);
  const holdingsNode=document.getElementById('current-holdings-monitor-data');
  const actualHoldings=holdingsNode?JSON.parse(holdingsNode.textContent).units:null;
  const isHeld=r=>holdingUnits(r)>0;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const stamp=new Date(data.checked_at_UTC).toLocaleString('en-GB',{timeZone:'Europe/Vilnius',dateStyle:'medium',timeStyle:'short'});
  root.querySelector('#watch-dates').textContent='Checking latest quote snapshot; signal calculations use their separately dated historical inputs.';
  root.querySelector('#watch-coverage').textContent=`${data.rows.length} instruments with calculated signals; ${data.unavailable.length} unavailable. Latest provider prices are separate from signal-input closes and dated model allocations.`;
  const un=root.querySelector('#watch-unavailable');if(!data.unavailable.length)un.textContent='No unavailable instruments.';else data.unavailable.forEach(r=>un.append(el('p',`${r.asset} — ${r.name}: ${r.error}`)));
  function reveal(asset){
   const id=asset.startsWith('SE')?'fund-'+asset:'share-'+asset.toLowerCase();const profile=document.getElementById(id);if(!profile)return;
   const filters=document.querySelector('#analytics-1-1 .profile-filters');
   for(const [name,value] of [['portfolio-scope','ALL'],['profile-update-mode','ALL'],['profile-instrument-type','ALL']]){
    const option=filters?.querySelector(`input[name="${name}"][value="${value}"]`);if(option){option.checked=true;option.dispatchEvent(new Event('change',{bubbles:true}));}
   }
   // Clear text and technical-action filters only on this explicit profile click.
   filters?.querySelectorAll('input[type="search"],input[type="text"]').forEach(n=>{n.value='';n.dispatchEvent(new Event('input',{bubbles:true}));});
   filters?.querySelectorAll('input[type="checkbox"]').forEach(n=>{if(!n.checked){n.checked=true;n.dispatchEvent(new Event('change',{bubbles:true}));}});
   for(let p=profile;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   profile.hidden=false;profile.style.display='';profile.scrollIntoView({block:'start'});history.replaceState(null,'','#'+id);
  }
  function card(r,side){
   const t=r[side+'_trigger'],v=r.values,c=el('li',undefined,'watch-card');c.dataset.asset=r.asset;c.dataset.active=String(t.active);
   const name=el('div');const link=el('a',r.ticker||(r.asset==='US_PFE'?'PFE':r.asset),'watch-asset');const profileId=r.asset.startsWith('SE')?'fund-'+r.asset:'share-'+r.asset.toLowerCase();link.href=document.getElementById(profileId)?'#'+profileId:r.analysis_only?'extended-reference.html?scope='+(r.short_history?'short':'long')+'&asset='+encodeURIComponent(r.asset)+'#extended-reference-assets':r.quote_url||(r.type==='Share'&&r.isin?'https://nasdaqbaltic.com/statistics/en/instrument/'+r.isin+'/trading':r.source_url);
   link.addEventListener('click',e=>{if(document.getElementById(link.hash.slice(1))){e.preventDefault();reveal(r.asset);}});name.append(link,el('span',r.name,'watch-name'));
   const fresh=latestQuotes.prices?.[r.asset];
   const observed=fresh?.timestamp_UTC?new Date(fresh.timestamp_UTC).toLocaleString('sv-SE',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})+' Vilnius':fresh?.date;
   const quoteKind=fresh?.kind==='NAV'?'Latest NAV':fresh?.kind==='last_traded_close'?'Last traded close':fresh?.kind==='carried_price'?'Carried price':'Latest quote';
   const quote=el('a',fresh?`${quoteKind} \u20ac${number(fresh.price_EUR,4)}${fresh.native_currency==='USD'?' (USD '+number(fresh.native_price,4)+')':''} \u00b7 ${observed}${fresh.session?' \u00b7 '+fresh.session:''}${fresh.refresh_ok===false?' \u00b7 retained; latest check failed':''}`:'Latest quote \u2014 unavailable','watch-quote watch-latest-quote');quote.style.fontWeight='600';
   if(fresh){quote.href=fresh.source_url;quote.target='_blank';quote.rel='noopener';quote.title='Source checked '+fresh.checked_at_UTC+(fresh.native_currency==='USD'?'; USD '+number(fresh.native_price,4)+' converted with ECB rate dated '+fresh.FX_date:'');}
   name.append(quote);
   const basis=costBasis?.positions?.[r.asset],average=Number(basis?.average_acquisition_price),units=holdingUnits(r);
   const purchase=el('span',undefined,'watch-quote watch-acquisition-price');
   if(units>0&&basis?.currency==='EUR'&&Number.isFinite(average)&&average>0){
    purchase.textContent='Average acquisition price EUR '+average.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:6});purchase.dataset.average=String(average);name.append(purchase);
    if(fresh&&Number.isFinite(fresh.price_EUR)&&fresh.price_EUR>0){
     const current=units*fresh.price_EUR,initial=units*average,gain=current-initial,percent=(fresh.price_EUR/average-1)*100;
     const profit=el('span','Current value EUR '+number(current)+' | Initial value EUR '+number(initial)+' | '+(gain>0?'+':'')+number(gain)+' EUR ('+(percent>0?'+':'')+number(percent)+'%)','watch-quote watch-position-value');
     const color=gain>0?'#16713a':gain<0?'#b42318':'inherit';profit.style.color=color;profit.style.fontWeight='600';quote.style.color=color;
     profit.dataset.gain=String(gain);profit.dataset.currentValue=String(current);profit.dataset.initialValue=String(initial);profit.title='Latest EUR quote versus user-confirmed average acquisition cost for '+number(units,6)+' currently held units. Unrealised price gain/loss; excludes dividends and fees. '+(fresh.refresh_ok===false?'Retained quote; latest provider check failed.':'');name.append(profit);
    }
   }else{purchase.textContent=units>0?'Average acquisition price '+(costBasis?'unavailable':'loading'):'Average acquisition price ? no current holding';name.append(purchase);}

   const source=el('a',`Signal close €${number(v.price,4)} · ${r.date}`,'watch-quote');source.href=r.source_url;if(r.source_url?.includes('nasdaqbaltic.com')&&r.source_url.includes('chart_price_json')){const u=new URL(r.source_url);const from=new Date(r.date+'T12:00:00Z');from.setUTCDate(from.getUTCDate()-30);u.searchParams.set('start',from.toISOString().slice(0,10));u.searchParams.set('end',r.date);source.href=u.href;}source.target='_blank';source.rel='noopener';source.title='Historical close used to calculate indicators; separate from the latest quote';source.style.fontSize='.85em';source.style.opacity='.75';name.append(source);
   if(!r.model_eligible)name.append(el('span',r.model_status_text||'Short history — observation only','watch-name'));
   const signal=el('div');signal.append(el('span',`${t.active?'● ACTIVE':'◇ NEAR'} ${side.toUpperCase()} · ${r[side+'_votes']}/4`,'watch-signal'));
   signal.append(el('span',t.active?'Threshold already reached':`Trigger €${number(t.price,4)} (${t.move_pct>=0?'+':''}${number(t.move_pct,2)}%)`,'watch-quote'));
   if(!t.active)signal.append(el('span','At trigger: '+Object.keys(t.components).filter(k=>t.components[k]).join(' + '),'watch-quote'));
   if(side==='sell')signal.append(el('span',holdingUnits(r)>0?`Held: ${number(holdingUnits(r),6)} units`:'Not held — observation only','watch-quote'));
   const indicators=el('div',undefined,'watch-indicators');
   const entries=[['BB',`BB €${number(v.lower,4)}–${number(v.upper,4)}`],['RSI',`RSI ${number(v.rsi,1)}`],['StochRSI',`Stoch RSI K/D % ${number(Math.max(0,Math.min(1,v.k))*100,1)}/${number(Math.max(0,Math.min(1,v.d))*100,1)}`],['MACD',`MACD ${number(v.macd,4)} / signal ${number(v.macd_signal,4)}`]];
   entries.forEach(([key,text])=>{const n=el('span',`${r[side][key]?'✓ ':''}${text}`,r[side][key]?'watch-vote':'');n.title=`${key}: ${r[side][key]?'currently votes '+side.toUpperCase():'no '+side.toUpperCase()+' vote'}`;indicators.append(n);});
   c.append(name,signal,indicators);
   if(r.initial_models.length||r.future_models.length){
    const details=el('details',undefined,'watch-models');details.append(el('summary',r.initial_models.length?`Initial addition: ${r.initial_models.length} model/policy plans${r.future_models.length?' · conditional later purchases also present':''}`:`Later only: ${r.future_models.length} conditional model/policy plans`));
    r.initial_models.forEach(m=>details.append(el('p',`${m.model}: +${number(m.units,6)} units initially`)));
    r.future_models.forEach(m=>details.append(el('p',`${m.model}: up to +${number(m.maximum_gross_units,6)} gross additional units after the initial decision, on one future path`)));
    c.append(details);
   }
   return c;
  }
  const voteFilters={},voteFields={};
  for(const side of ['buy','sell']){
   const fieldset=el('fieldset',undefined,'watch-vote-filter');fieldset.append(el('legend',side.toUpperCase()+' votes'));
   voteFilters[side]=new Set([3,4]);
   for(const votes of [0,1,2,3,4]){
    const label=el('label'),input=el('input');input.type='checkbox';input.name='watch-'+side+'-votes';input.value=String(votes);input.checked=voteFilters[side].has(votes);
    input.addEventListener('change',()=>{input.checked?voteFilters[side].add(votes):voteFilters[side].delete(votes);render()});label.append(input,document.createTextNode(' '+votes+'/4'));fieldset.append(label);
   }
   voteFields[side]=fieldset;
  }
  function render(){
   const near=Number(root.querySelector('#watch-near-pct').value),counts={};
   for(const side of ['buy','sell']){
    const host=root.querySelector('#watch-'+side);host.replaceChildren(voteFields[side]);
    const matches=data.rows.filter(r=>(side!=='sell'||isHeld(r))&&voteFilters[side].has(Number(r[side+'_votes']))&&!(Number(r[side+'_votes'])===1&&r[side].MACD)&&r[side+'_trigger']&&(r[side+'_trigger'].active||Math.abs(r[side+'_trigger'].move_pct)<=near+1e-7)).sort((a,b)=>Number(b[side+'_trigger'].active)-Number(a[side+'_trigger'].active)||Math.abs(a[side+'_trigger'].move_pct)-Math.abs(b[side+'_trigger'].move_pct)||a.asset.localeCompare(b.asset));
    counts[side]=matches.length;host.append(el('div',`${side.toUpperCase()} watch · ${matches.length}`,'watch-side-title'));
    for(const supported of [true,false]){
     const group=matches.filter(r=>Boolean(r.initial_models.length||r.future_models.length)===supported);host.append(el('div',`${supported?'Model proposes addition':side==='sell'?'Other held assets':'Other permitted assets / reference candidates'} (${group.length})`,'watch-group-title'));
     const list=el('ul');list.dataset.group=supported?'models':'other';group.forEach(r=>list.append(card(r,side)));host.append(list);if(!group.length)host.append(el('p','No matching signals within this distance.','watch-empty'));
    }
   }
   root.querySelector('#watch-status').textContent=`${counts.buy} BUY · ${counts.sell} SELL · within ${near}%`;
  }
  root.querySelector('#watch-near-pct').addEventListener('change',render);render();root.dataset.ready='true';
  fetch('current-cost-basis.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Acquisition basis unavailable');return r.json()}).then(b=>{costBasis=b;root.dataset.costBasis='ready';render();}).catch(()=>{costBasis={};root.dataset.costBasis='unavailable';render();});
  fetch('watch-latest-quotes.json?checked='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Quote snapshot unavailable');return r.json()}).then(q=>{latestQuotes=q;render();root.dataset.latestQuotes='ready';const checked=new Date(q.checked_at_UTC).toLocaleString('en-GB',{timeZone:'Europe/Vilnius',dateStyle:'medium',timeStyle:'short'}),failures=Object.keys(q.errors||{}).length;root.querySelector('#watch-dates').textContent='Latest prices checked '+checked+' (Europe/Vilnius). Provider observations may be delayed; each quote shows its own date/time. Signal calculations use closes through '+data.completed_session_cutoff+'; individual Signal close dates are shown separately.'+(failures?' '+failures+' latest checks failed; retained quotes are marked.':'');}).catch(()=>{root.dataset.latestQuotes='unavailable';root.querySelector('#watch-dates').textContent='Latest quote snapshot unavailable. Signal dates below do not represent a fresh quote check.';});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
