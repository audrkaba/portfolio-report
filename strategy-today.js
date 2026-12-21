(()=>{'use strict';const NS='http://www.w3.org/2000/svg',cache=new Map(),types={ex:{color:'#b71935',dash:'6 3',label:'Ex-dividend (official)'},ex_provider:{color:'#ae7914',dash:'3 3',label:'Ex-date (provider; audit pending)'},div_announcement:{color:'#b36500',dash:'2 4',label:'Dividend news publication'},results:{color:'#287cb1',dash:'2 4',label:'Results publication'}};
function today(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`}
function add(svg,tag,attrs,text){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!=null)n.textContent=text;svg.append(n);return n}
function compare(d,year,anchor){const [,m,day]=anchor.split('-').map(Number),lastDay=new Date(Date.UTC(year,m,0)).getUTCDate(),projected=year+'-'+String(m).padStart(2,'0')+'-'+String(Math.min(day,lastDay)).padStart(2,'0');let lo=0,hi=d.dates.length;while(lo<hi){const k=(lo+hi)>>1;if(d.dates[k]<=projected)lo=k+1;else hi=k}const i=lo-1,old=i-5,gap=i>=0?(Date.parse(projected)-Date.parse(d.dates[i]))/86400000:Infinity,valid=i>=0&&old>=0&&gap<=7;return{projected,mark:i>=0?d.dates[i]:null,from:old>=0?d.dates[old]:null,pct:valid?d.prices_EUR[i]/d.prices_EUR[old]-1:null,reason:gap>7?'No quote within seven calendar days of the anchor':old<0?'Fewer than six closing observations':null}}
function render(box,d,date){const data=JSON.parse(box.dataset.axes),svg=box.querySelector('svg');svg.replaceChildren();const [nowYear,month,day]=date.split('-').map(Number);let yearCount=0,exCount=0,pubCount=0;
 function vertical(a,value,color,dash,label,width=1,attr={}){const f=(value-a.limits[0])/(a.limits[1]-a.limits[0]);if(f<0||f>1)return null;const x=a.box[0]+f*a.box[2],y=a.box[1],h=a.box[3];const line=add(svg,'line',{x1:x,x2:x,y1:y,y2:y+h,stroke:color,'stroke-width':width,'stroke-dasharray':dash,'vector-effect':'non-scaling-stroke',style:'pointer-events:stroke',...attr});add(line,'title',{},label);return{x,y,h,f}}
 for(const a of data.axes){if(a.kind==='month'){const days=new Date(Date.UTC(nowYear,month,0)).getUTCDate();const p=vertical(a,month-.5+(day-.5)/days,'#9a268b','5 3',date.slice(5)+' calendar position',1.6,{'data-kind':'calendar-month'});if(p)add(svg,'text',{x:p.x+4,y:p.y+p.h-7,'font-size':11,fill:'#8b217d',stroke:'white','stroke-width':3,'paint-order':'stroke'},date.slice(5));continue}
 const first=new Date(a.limits[0]*86400000).getUTCFullYear(),last=new Date(a.limits[1]*86400000).getUTCFullYear();const begin=Math.max(first,Number(d.first.slice(0,4)),Number(d.last.slice(0,4))-3),end=Math.min(last,Number(d.last.slice(0,4)));const years=a.year?[a.year]:Array.from({length:Math.max(0,end-begin+1)},(_,i)=>begin+i);
 for(const e of d.events){const year=Number(e.date.slice(0,4));if(!years.includes(year))continue;const t=types[e.type];if(!t)continue;const p=vertical(a,Date.parse(e.date+'T00:00Z')/86400000,t.color,t.dash,e.date+' ? '+t.label+' ? '+e.title+' ? '+e.quality,1,{'data-kind':e.type,'data-event-date':e.date});if(p){if(e.type==='ex'||e.type==='ex_provider')exCount++;else pubCount++}}
 for(const year of years){const c=compare(d,year,date),p=vertical(a,Date.parse(c.projected+'T00:00Z')/86400000,'#9a268b','5 3',c.projected+' ? '+(c.mark?'actual quote '+c.mark:'no quote'),1.8,{'data-kind':'same-day','data-year':year,'data-anchor-date':c.projected});if(!p)continue;yearCount++;const right=p.f>.82,x=p.x+(right?-4:4),anchor=right?'end':'start';add(svg,'text',{x,y:p.y+p.h-7,'text-anchor':anchor,'font-size':12,fill:'#8b217d',stroke:'white','stroke-width':3,'paint-order':'stroke'},c.projected);
 const color=c.pct==null?'#526b77':c.pct>0?'#16713a':c.pct<0?'#b42318':'#526b77';const label=c.pct==null?'\u2014 (5 closes unavailable)':(Math.abs(c.pct)<1e-12?'\u2194 ':c.pct>0?'\u2191 +':'\u2193 ')+(100*c.pct).toFixed(2)+'% / 5 closes';const arrow=add(svg,'text',{x,y:p.y+p.h-23,'text-anchor':anchor,'font-size':13,'font-weight':700,fill:color,stroke:'white','stroke-width':3,'paint-order':'stroke',style:'pointer-events:all','data-kind':'five-close-direction','data-year':year,'data-change':c.pct==null?'':c.pct},label);add(arrow,'title',{},'Anchor '+c.projected+'; actual closing observations '+(c.from||'unavailable')+' ? '+(c.mark||'unavailable')+'. '+(c.reason||'Price-only change, excludes dividends/fees.'));
 }
 }box.dataset.markerDate=date;box.dataset.markedYears=yearCount;box.dataset.exMarkers=exCount;box.dataset.publicationMarkers=pubCount;box.dataset.markersReady='true';const note=box.querySelector('.strategy-today-note');note.textContent='Purple: '+date.slice(5)+' projected into EACH displayed year (full year printed beside every line). Green \u2191 / red \u2193: price change over five recorded closing intervals ending on/before that date; hover for the exact quote dates. Red dashed: official ex-dividend; amber dashed: provider dates still awaiting audit; orange dots: dividend-news publication; blue dots: results publication. Missing dates are not inferred. Price marks end '+d.last+'; calendar ranks retain the archived study. The lower month-rank panel is aggregate; its purple line is the common month/day position.';}
async function update(date=today(),force=false){await Promise.all([...document.querySelectorAll('.strategy-today-chart')].filter(b=>force||b.getClientRects().length).map(async box=>{const meta=JSON.parse(box.dataset.axes),source=meta.marker_source;if(!source)return;try{if(!cache.has(source))cache.set(source,fetch(source,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Marker data HTTP '+r.status);return r.json()}));render(box,await cache.get(source),date)}catch(e){box.querySelector('.strategy-today-note').textContent='Calendar markers unavailable: '+e.message;box.dataset.markersReady='unavailable'}}));return date}
window.strategyToday={update,today,compare};update();document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'&&e.target.open&&e.target.querySelector('.strategy-today-chart'))update()},true);setInterval(()=>{const date=today();if([...document.querySelectorAll('.strategy-today-chart')].some(b=>b.getClientRects().length&&b.dataset.markerDate!==date))update(date)},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
})();

// Strategy insights
;(()=>{
const sources={'IGN1L':{url:'https://ignitisgrupe.lt/en/analyst-coverage',rows:[
['Jakub Bronicki','WOOD & Company','Buy','EUR 26.80','2026-12-07'],
['Petr Bartek','Erste Group','Buy','EUR 27.40','2026-12-01'],
['Andrej Rodionov','Swedbank','Buy','EUR 36.00','2026-11-15'],
['Juan Rodriguez','Kepler Cheuvreux','Buy','EUR 27.50','2026-11-11']]}};
let data;
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const pct=n=>(n>0?'+':'')+n.toFixed(2)+'%';
const add=(p,t,v)=>{const n=document.createElement(t);n.textContent=v;p.append(n);return n};
const link=(p,url,v)=>{if(/^https:\/\//.test(url)){const l=add(p,'a',v);l.href=url;l.target='_blank';l.rel='noopener'}};
function table(p,h,rows){
 const wrap=add(p,'div','');wrap.style.overflowX='auto';
 const t=add(wrap,'table','');t.style.cssText='width:100%;margin:8px 0 16px;table-layout:auto';
 for(const [i,row] of [h,...rows].entries()){
 const tr=t.insertRow();for(const v of row){
 const c=add(tr,i?'td':'th',v);c.style.cssText='writing-mode:horizontal-tb;transform:none;white-space:nowrap;padding:6px 10px;text-align:left';
 if(i&&String(v).endsWith('%'))c.style.color=parseFloat(v)<0?'#ab2636':parseFloat(v)>0?'#087450':'inherit'
 }}
}
function render(p,a,[all,targets]){
 const x=all.assets[a],s=x.season,day=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Vilnius'});
 const label=n=>new Date(Date.parse(all.asof)+86400000*n).toISOString().slice(0,10);
 p.replaceChildren();p.style.cssText='padding:14px;border-left:3px solid #197a80;background:#f6fafb;color:#183445';
 add(p,'strong',a+'  ·  EUR '+x.price.toFixed(4)+' at '+x.date+'  ·  Seasonal reference '+all.asof);
 if(x.reading){
 const body=new DOMParser().parseFromString(x.reading,'text/html').body;
 for(const el of [...body.querySelectorAll('*')]){
 if(!/^(SECTION|H3|H4|P|B|A|DIV|TABLE|THEAD|TBODY|TR|TH|TD)$/.test(el.tagName)){el.remove();continue}
 for(const attr of [...el.attributes])if(!(el.tagName==='A'&&attr.name==='href'&&attr.value.startsWith('https://')))el.removeAttribute(attr.name);
 if(el.tagName==='TABLE')el.style.cssText='width:100%;table-layout:auto';
 if(['TH','TD'].includes(el.tagName))el.style.cssText='writing-mode:horizontal-tb;white-space:normal;text-align:left;padding:6px 9px';
 }
 p.append(...body.children);
 }
 const method=document.getElementById('insights-methodology');
 if(method){
 const jump=add(add(p,'p',''),'a','4.2 Methodology - seasonal and event probabilities');
 jump.href='#insights-methodology';
 jump.onclick=()=>{for(let n=method;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true};
 }
 const r=s.map(v=>v[2]);
 if(r.length){
 const m=avg(r);
 add(p,'p','Over the next 20 calendar days in comparable years, the price rose in '+r.filter(v=>v>0).length+' of '+r.length+' periods. Mean change '+pct(m)+'. Applied to this close, that would imply EUR '+(x.price*(1+m/100)).toFixed(3)+' by '+label(20)+'. Small historical sample, not a forecast.');
 const vals=[1,2,3,4].map(i=>s.map(v=>v[i]).sort((l,h)=>l-h));
 table(p,['Prior close',...[10,20,41,69].map(n=>label(n)+' (+'+n+'d)'),'Low through day 41'],[
 ...s.map(v=>[v[0],...v.slice(1,5).map(pct),v[5]]),
 ['Mean',...vals.map(v=>pct(avg(v))),''],
 ['Median',...vals.map(v=>pct((v[Math.floor(v.length/2)]+v[Math.floor((v.length-1)/2)])/2)),'']])
 }
 add(p,'h4','Analyst price targets');
 const src=sources[a]||targets[a],calls=(src?.rows||[]).filter(v=>Date.parse(day)-Date.parse(v[4])<=120*86400000);
 if(calls.length){
 table(p,['Analyst','Firm','Rating','Target'+(a.startsWith('US_')?' (USD)':' (EUR)'),'Published'],calls);
 link(p,src.url,'View source and revisions');add(p,'p','Arrows show previous and revised targets. Ratings are third-party opinions with separate horizons. Targets are not annual average prices.');
 }else add(p,'p','No verified analyst target in the last 120 days in this dataset.');
 add(p,'h4','Upcoming events');
 const next=x.next.filter(v=>v[0]>=day);
 for(const [date,type,url] of next)link(add(p,'p',date+'  ·  '+type+'  '),url,'Source');
 if(!next.length)add(p,'p','No upcoming date in this snapshot.');
 add(p,'h4','Price reaction around events');
 const events=Object.entries(x.events);
 if(events.length){
 table(p,['Event','Observations','Mean 5 sessions','Mean 10 sessions','Positive at 10'],events.map(([k,v])=>[k,v.length,pct(avg(v.map(t=>t[1]))),pct(avg(v.map(t=>t[2]))),v.filter(t=>t[2]>0).length+'/'+v.length]));
 const d=add(p,'details','');add(d,'summary','Individual observations');
 table(d,['Event','Date','5 sessions','10 sessions'],events.flatMap(([k,v])=>v.map(t=>[k,t[0],pct(t[1]),pct(t[2])])));
 }else add(p,'p','Insufficient dated observations.');
 add(p,'small','EUR price changes only, excluding cash distributions. Calendar dates use the last available close. Event windows start at the prior close and include the first observation on or after the event. Overlapping windows, currency and market movements may affect returns.');
}
const eligibleInsights=new Set(["AKO1L", "APG1L", "ARC1T", "CPA1T", "EFT1T", "HAE1T", "HPR1T", "IGN1L", "KNE1L", "LHV1T", "MRK1T", "NCN1T", "PKG1T", "PZV1L", "ROE1L", "SAF1R", "TAL1T", "TEL1L", "TKM1T", "TSM1T", "TVE1T", "US_AAPL", "US_AMAT", "US_AMD", "US_AMT", "US_AMZN", "US_APP", "US_AVGO", "US_AXP", "US_BAC", "US_BRK_B", "US_CAT", "US_CB", "US_CNI", "US_COP", "US_COST", "US_CVS", "US_CVX", "US_DE", "US_DIS", "US_DUK", "US_ECL", "US_EQIX", "US_FCX", "US_FDX", "US_GE", "US_GOOGL", "US_HD", "US_HUM", "US_JCI", "US_JNJ", "US_JPM", "US_KHC", "US_KO", "US_KOF", "US_LIN", "US_LLY", "US_LRCX", "US_MA", "US_MCO", "US_META", "US_MPC", "US_MRK", "US_MSFT", "US_MU", "US_NEE", "US_NEM", "US_NFLX", "US_NVDA", "US_OXY", "US_PFE", "US_PG", "US_PLD", "US_RTX", "US_SCHW", "US_SHEL", "US_SHW", "US_SO", "US_TSLA", "US_V", "US_WCN", "US_WELL", "US_WM", "US_WMT", "US_XOM", "VLP1L"]);
for(const t of document.querySelectorAll('.asset-event-timeline[data-asset]')){
 if(!eligibleInsights.has(t.dataset.asset))continue;
 const root=t.closest('details')?.parentElement.closest('details');
 if(!root||root.querySelector('.strategy-insights'))continue;
 const d=document.createElement('details');d.className='strategy-insights';d.id='insight-'+t.dataset.asset;root.querySelector('summary').after(d);
 add(d,'summary','Insights');const p=add(d,'div','');
 d.ontoggle=async()=>{if(!d.open)return;
 try{data??=Promise.all(['seasonal-insights','insight-targets'].map(async name=>{const res=await fetch(name+'.json',{cache:'no-cache'});if(!res.ok)throw Error();return res.json()}));render(p,t.dataset.asset,await data)}
 catch(e){data=null;p.textContent='Insights unavailable. Reopen to retry.';console.error(e)}}
}
})();
;(()=>{
 function openInsight(){
  if(!/^#insight-[A-Z0-9_]+$/.test(location.hash))return;
  const item=document.getElementById(location.hash.slice(1));
  if(!item)return;
  for(let n=item;n;n=n.parentElement)if(n.tagName==='DETAILS'){if(n.id?.startsWith('share-')||n.id?.startsWith('fund-'))n.hidden=false;n.open=true;}
  requestAnimationFrame(()=>item.scrollIntoView({block:'start'}));
 }
 window.addEventListener('hashchange',openInsight);
 window.addEventListener('load',openInsight);
 openInsight();
})();
