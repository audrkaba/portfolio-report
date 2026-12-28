(()=>{'use strict';
const cache=new Map();
async function ensurePlotly(){if(window.Plotly)return;if(!window._profileSMIPlotly)window._profileSMIPlotly=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/plotly/plotly-3.1.0.min.js';script.onload=resolve;script.onerror=()=>{window._profileSMIPlotly=null;reject(Error('Interactive chart library unavailable'))};document.head.append(script)});await window._profileSMIPlotly}
const load=url=>{if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('OHLC download failed: '+r.status);return r.json()}));return cache.get(url)};

const palette=['#e5eaef','#ffffff','#e6bd77','#b8a0d3','#dd8f8d'];
const names=['Unclassified','R1 Baltic calm / world calm','R2 Baltic stress / world calm','R3 Baltic calm / world stress','R4 Baltic stress / world stress'];
let series;
async function bands(host,x){
 if(!series)series=load('current-overview.json').then(o=>{
  if(!o.regimes||o.dates.length!==o.regimes.length)throw Error('Missing regime dates');
  return new Map(o.dates.map((day,i)=>[day,Number(o.regimes[i])||0]));
 });
 const m=await series.catch(()=>new Map()),shapes=[];
 const tags=x.map(day=>m.get(day)||0);
 let start=0;
 for(let i=1;i<=x.length;i++)if(i===x.length||tags[i]!==tags[start]||Date.parse(x[i])-Date.parse(x[i-1])>86400000){
   shapes.push({type:'rect',xref:'x',yref:'paper',x0:new Date(Date.parse(x[start])-43200000).toISOString(),x1:new Date(Date.parse(x[i-1])+43200000).toISOString(),y0:0,y1:1,fillcolor:palette[tags[start]],opacity:.16,line:{width:0},layer:'below'});
   start=i;
 }
 return {shapes,labels:tags.map(i=>names[i]||names[0])};
}
const sourceOf=host=>host.dataset.smiSrc||host.dataset.closeSrc;
const ro=new ResizeObserver(entries=>{for(const {target} of entries)if(target.offsetWidth&&target.data&&Math.abs(target.offsetWidth-target._fullLayout.width)>1)Plotly.Plots.resize(target)});
async function draw(host,data,from,to){
 await ensurePlotly();
 const c=data.close,hasCandles=Array.isArray(data.open)&&Array.isArray(c);
 const N=c.length,mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function sma(a,n){return a.map((_,i)=>{const w=a.slice(Math.max(0,i-n+1),i+1);return w.length===n&&w.every(Number.isFinite)?mean(w):null;});}
 function ema(a,n){let last=null,seed=[];return a.map(v=>{if(!Number.isFinite(v))return null;if(last===null){seed.push(v);if(seed.length<n)return null;last=mean(seed);}else last+=2/(n+1)*(v-last);return last;});}
 const mid=sma(c,20),sd=c.map((_,i)=>mid[i]===null?null:Math.sqrt(mean(c.slice(i-19,i+1).map(v=>(v-mid[i])**2))));
 const rsi=Array(N).fill(null);let gain=0,loss=0;for(let i=1;i<N;i++){const change=c[i]-c[i-1];if(i<=14){gain+=Math.max(change,0)/14;loss+=Math.max(-change,0)/14;}else{gain=(13*gain+Math.max(change,0))/14;loss=(13*loss+Math.max(-change,0))/14;}if(i>=14)rsi[i]=loss===0?(gain===0?50:100):100-100/(1+gain/loss);}
 const fast=ema(c,12),slow=ema(c,26),macd=c.map((_,i)=>fast[i]===null||slow[i]===null?null:fast[i]-slow[i]),signal=ema(macd,9),hist=macd.map((v,i)=>v===null||signal[i]===null?null:v-signal[i]);
 const raw=rsi.map((v,i)=>{const w=rsi.slice(Math.max(0,i-13),i+1);if(w.length<14||!w.every(Number.isFinite))return null;const lo=Math.min(...w),hi=Math.max(...w);return hi===lo?50:100*(v-lo)/(hi-lo);}),K=sma(raw,3),D=sma(K,3);
 const start=data.dates.findIndex(day=>day>=from);
 const end=data.dates.findIndex(day=>day>to);
 const slice=a=>a.slice(start,end<0?undefined:end);
 const x=slice(data.dates),style=window.ChartEntityStyles?.style(data.asset)||{color:'#087c92',dash:'solid'},traces=[];
 const line=(name,values,color,yaxis='y',dash='solid')=>({type:'scatter',mode:'lines',name,x,y:slice(values),yaxis,line:{color,width:1.5,dash},hovertemplate:'%{x}<br>'+name+': %{y:.3f}<extra></extra>'});
 if(!hasCandles)traces.push(line('Close / NAV',c,'#135077'));else traces.push({type:'candlestick',name:data.asset,x,open:slice(data.open),high:slice(data.high),low:slice(data.low),close:slice(c),increasing:{line:{color:'#178057'}},decreasing:{line:{color:'#c43e49'}},yaxis:'y'});
 traces.push(line('Bollinger lower',mid.map((v,i)=>v===null?null:v-2*sd[i]),'#778ca3','y','dot'),line('SMA(20)',mid,'#4169a1'),line('Bollinger upper',mid.map((v,i)=>v===null?null:v+2*sd[i]),'#778ca3','y','dot'));
 traces.push(line('RSI(14)',rsi,'#7355a6','y2'));
 traces.push({type:'bar',name:'MACD histogram',x,y:slice(hist),yaxis:'y3',marker:{color:slice(hist).map(v=>v>=0?'#64a98c':'#d18a8f')}},line('MACD',macd,'#197ba6','y3'),line('MACD signal',signal,'#c56e00','y3'));
 traces.push(line('Stoch RSI %K',K,'#197ba6','y4'),line('Stoch RSI %D',D,'#c56e00','y4','dash'));
 if(hasCandles)traces.push(line('SMI (10,3,3,10)',data.SMI,style.color,'y5',style.dash),line('SMI EMA(10)',data.signal,'#c56e00','y5','dash'));
 const {shapes,labels}=await bands(host,x);
 if(hasCandles){
  const candle=traces[0];
  candle.hoverinfo='skip';
  traces.splice(1,0,{
   type:'scatter',mode:'markers',name:data.asset,x,y:candle.close,yaxis:'y',
   marker:{size:2,opacity:0},customdata:labels.map((tag,i)=>[tag,candle.open[i],candle.high[i],candle.low[i]]),
   hovertemplate:'%{customdata[0]}<br>'+data.currency+' open %{customdata[1]:.4f} / high %{customdata[2]:.4f}<br>low %{customdata[3]:.4f} / close %{y:.4f}<extra></extra>'
  });
 }else{
  traces[0].customdata=labels;
  traces[0].hovertemplate='%{customdata}<br>Close / NAV: %{y:.4f} '+data.currency+'<extra></extra>';
 }
 const tagged=new Set(['y']);
 for(const t of traces.slice(hasCandles?2:1)){
  const showTag=!tagged.has(t.yaxis)&&t.type==='scatter';
  if(showTag){tagged.add(t.yaxis);t.customdata=labels}
  t.hovertemplate=(showTag?'%{customdata}<br>':'')+t.name+': %{y:.4f}<extra></extra>';
 }
 for(const [axis,levels] of [['y2',[30,70]],['y4',[20,80]],['y5',[-40,40]]])if(hasCandles||axis!=="y5")for(const v of levels)shapes.push({type:'line',xref:'paper',x0:0,x1:1,yref:axis,y0:v,y1:v,line:{color:'#999',dash:'dot',width:1}});
 const layout={
  height:host.closest('dialog')?Math.max(620,innerHeight-135):920,autosize:true,
  margin:{l:65,r:22,t:12,b:46},showlegend:false,dragmode:false,
  xaxis:{type:'date',fixedrange:true,rangeslider:{visible:false},showspikes:true,spikemode:'across',spikesnap:'cursor'},
  yaxis:{domain:[.59,1],fixedrange:true},
  yaxis2:{domain:[.45,.56],fixedrange:true,range:[0,100]},
  yaxis3:{domain:[.30,.42],fixedrange:true},
  yaxis4:{domain:[.16,.27],fixedrange:true,range:[0,100]},
  yaxis5:{domain:[0,.13],fixedrange:true,range:[-105,105]},
  hovermode:'x unified',hoverdistance:-1,shapes,paper_bgcolor:'#fff',plot_bgcolor:'#fff'
 };
 if(!hasCandles){
  delete layout.yaxis5;layout.yaxis4.domain=[0,.17];layout.yaxis3.domain=[.21,.36];layout.yaxis2.domain=[.40,.56];
 }
 await Plotly.react(host,traces,layout,{responsive:true,displaylogo:false,scrollZoom:false,displayModeBar:false,doubleClick:false,toImageButtonOptions:{filename:data.asset+'-daily-candles-SMI'}});
 ro.observe(host);
}
const periods=[['ALL','Full history'],['5Y','5 years'],['3Y','3 years'],['1Y','1 year'],['6M','6 months'],['3M','3 months'],['1M','1 month'],['YTD','Year to date'],['CUSTOM','Custom dates']];
function since(last,key){
 if(key==='YTD')return last.slice(0,4)+'-01-01';
 const [y,m,d]=last.split('-').map(Number);
 const month=m-1-Number(key.slice(0,-1))*(key.endsWith('Y')?12:1);
 return new Date(Date.UTC(y,month,Math.min(d,new Date(Date.UTC(y,month+1,0)).getUTCDate()))).toISOString().slice(0,10);
}
function controls(bar,host,data,initial){
 const first=data.dates[0],last=data.dates.at(-1);
 const select=bar.querySelector('select')||document.createElement('select');
 select.remove();select.replaceChildren();select.setAttribute('aria-label','History');
 bar.classList.add('smi-periods');
 function label(text,field){
  const l=document.createElement('label');l.append(text,field);bar.append(l);return field;
 }
 for(const [key,title] of periods){
  if(key.endsWith('Y')&&key!=='1Y'&&since(last,key)<first)continue;
  select.add(new Option(title,key));
 }
 label('History',select);
 function dateInput(title){
  const field=document.createElement('input');field.type='date';field.min=first;field.max=last;
  return label(title,field);
 }
 const from=dateInput('From'),to=dateInput('To');
 const message=document.createElement('span');message.setAttribute('role','status');bar.append(message);
 function preset(){
  to.value=last;
  const start=select.value==='ALL'?first:since(last,select.value);
  from.value=start<first?first:start;
 }
 select.value=initial?.key||'1Y';
 if(initial){from.value=initial.from;to.value=initial.to}else preset();
 let run=Promise.resolve(),version=0;
 function refresh(){
  const rev=++version;
  const a=from.value,b=to.value;
  const dates=data.dates.filter(x=>x>=a&&x<=b);
  if(!a||!b||a<first||b>last||a>b||dates.length<2){
   message.textContent='Select at least two observations between '+first+' and '+last+'.';
   host.hidden=true;return;
  }
  host.hidden=false;host.dataset.ready='false';
  message.textContent=dates.length+' observations';
  host.period={key:select.value,from:a,to:b};
  run=run.then(async()=>{
   if(rev!==version||!host.isConnected)return;
   await draw(host,data,a,b);
   if(rev===version)host.dataset.ready='true';
  }).catch(e=>{message.textContent='Chart unavailable: '+e.message;});
 }
 select.onchange=()=>{if(select.value!=='CUSTOM')preset();refresh()};
 from.onchange=to.onchange=()=>{select.value='CUSTOM';refresh()};
 refresh();return refresh;
}
async function render(detail){
 const host=detail.querySelector('.smi-plot');
 if(!host||!detail.closest('details.technical-indicators')?.open)return;
 if(host.refreshPeriod){host.refreshPeriod();return}
 try{
  const data=await load(sourceOf(host));
  if(!host.refreshPeriod)host.refreshPeriod=controls(detail.querySelector('select').parentElement,host,data);
 }catch(e){host.textContent='Chart unavailable: '+e.message}
}
const css=document.createElement('style');css.textContent='.smi-periods{display:flex!important;align-items:center;gap:14px;flex-wrap:wrap;margin:8px 0 12px}.smi-periods label{display:flex;align-items:center;gap:7px;font:500 14px system-ui}.smi-periods input,.smi-periods select{width:auto!important;min-height:34px;padding:4px 8px;border:1px solid #aebdc8;border-radius:5px;color:#183445;background:white}.smi-periods span{color:#516475;font-size:13px}.technical-indicators .smi-plot[hidden]{display:none!important}.technical-indicators,.technical-indicators .smi-indicator,.technical-indicators .smi-plot{display:block;width:100%!important;max-width:none!important;min-width:0;box-sizing:border-box;grid-column:1/-1}.technical-indicators .smi-indicator{padding:0!important;margin:0!important;border:none!important}';document.head.append(css);
for(const el of document.querySelectorAll('.technical-indicators .smi-indicator')){
 const block=el.closest('.technical-indicators');
 el.querySelector('h4')?.remove();
 if(el.querySelector('.smi-plot'))block.querySelectorAll(':scope>img').forEach(n=>n.remove());
 el.dataset.integratedTechnical='true';
}
for(const detail of document.querySelectorAll('.smi-indicator')){
 const block=detail.closest('details.technical-indicators');
 block?.addEventListener('toggle',()=>render(detail));if(block?.open)render(detail);
 detail.querySelector('[data-smi-fullscreen]')?.addEventListener('click',async()=>{
  const source=detail.querySelector('.smi-plot'),dialog=document.createElement('dialog');dialog.style.cssText='width:96vw;max-width:none;height:94vh;max-height:none;box-sizing:border-box;padding:12px;background:white';
  const close=document.createElement('button');close.textContent='Close enlarged chart';close.onclick=()=>dialog.close();const bar=document.createElement("div");bar.append(close);dialog.append(bar);const host=document.createElement('div');host.style.width='100%';dialog.append(host);document.body.append(dialog);dialog.addEventListener('close',()=>{ro.unobserve(host);window.Plotly?.purge(host);dialog.remove()},{once:true});dialog.showModal();
  try{controls(bar,host,await load(sourceOf(source)),source.period)}catch(e){host.textContent=e.message}
 });
}
})();

// Issuer statements follow the same eligibility screen as Insights.
(()=>{
 const style=document.createElement('style');
 style.textContent='.issuer-fund{margin:8px 0}.issuer-fund .fund-body{padding:10px 16px 14px;border-left:3px solid #197a80;background:#f7fafc;color:#163448}.issuer-fund .fund-table{width:100%;table-layout:auto;border-collapse:collapse}.issuer-fund .fund-table :is(th,td){writing-mode:horizontal-tb!important;transform:none!important;padding:7px 12px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.issuer-fund .fund-table :is(th,td):first-child{text-align:left}.issuer-fund .fund-table tbody tr:nth-child(even){background:white}.issuer-fund .fund-table th{color:#193d53;background:#deebf2}.issuer-fund .fund-table td:last-child{font-weight:600}.issuer-fund .fund-table .fund-loss{color:#a12739}.issuer-fund .fund-table .fund-gain{color:#096853}';
 document.head.append(style);
 function make(parent,tag,text){
  const n=document.createElement(tag);if(text!=null)n.textContent=text;parent.append(n);return n;
 }
 const fmt=x=>Number.isFinite(x)?x.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
 function display(body,f){
  const rows=f.rows,[,prev,now]=rows;
  const change=k=>prev[k]>0&&Number.isFinite(now[k])?100*(now[k]/prev[k]-1):null;
  const sign=n=>(n>0?'+':'')+fmt(n);
  const delta=k=>sign(now[k]-prev[k])+' pp';
  make(body,'strong','Annual statements · '+f.unit+' million · snapshot '+f.asof);
  const profit=change('income'),sales=change('revenue');
  const facts=[];
  if(sales!=null)facts.push('Revenue changed by '+sign(sales)+'% year on year.');
  facts.push(profit==null?'Net income moved from '+fmt(prev.income)+' to '+fmt(now.income)+' million.':'Net income changed by '+sign(profit)+'%.');
  if(f.financial)facts.push('Equity as a share of assets changed by '+delta('capital')+'. This accounting ratio is distinct from regulatory capital.');
  else if(Number.isFinite(now.margin)&&Number.isFinite(prev.margin)){
   facts.push('Net margin moved from '+fmt(prev.margin)+'% to '+fmt(now.margin)+'% ('+delta('margin')+').');
   if(sales>0&&profit<0)facts.push('Higher sales did not translate into higher earnings.');
  }
  make(body,'p',facts.join(' '));
  const table=make(body,'table');table.className='fund-table';
  const head=make(make(table,'thead'),'tr');
  for(const t of ['Measure',...rows.map(r=>r.year),'Latest change'])make(head,'th',t);
  const tbody=make(table,'tbody');
  for(const [k,label,ratio] of [['revenue','Revenue'],['income','Net income'],['margin','Net margin',true],['assets','Total assets'],['equity','Equity'],['capital','Equity / assets',true],['roe','Net income / closing equity',true],['roa','Net income / closing assets',true],['ocf','Operating cash flow'],['fcf','Free cash flow']]){
   if(!rows.some(r=>Number.isFinite(r[k])))continue;
   const tr=make(tbody,'tr');make(tr,'td',label);
   for(const r of rows)make(tr,'td',fmt(r[k])+(ratio&&Number.isFinite(r[k])?'%':''));
   const valid=Number.isFinite(now[k])&&Number.isFinite(prev[k]);
   const td=make(tr,'td',!valid?'—':ratio?delta(k):change(k)!=null?sign(change(k))+'%':sign(now[k]-prev[k])+' m');
   if(valid&&['income','margin','ocf','fcf'].includes(k)&&now[k]!==prev[k])td.className=now[k]>prev[k]?'fund-gain':'fund-loss';
  }
  if(!f.financial&&Number.isFinite(now.fcf)&&now.income>0){
   make(body,'p','Free cash flow amounted to '+fmt(now.fcf/now.income)+' times net income. '+(now.fcf<0?'Investment exceeded operating cash flow. Check how the gap was funded.':now.fcf<now.income?'Cash remaining after investment was lower than reported earnings. Check working capital and the investment cycle.':'Operating cash after investment covered reported profit. Debt repayments and other commitments can still constrain distributions.'));
  }
  make(body,'strong','Next report · '+f.watch+'.');
  const foot=make(body,'p','Changes compare the last two years. Ratios use percentage points (pp). Non-positive bases use the change in millions. A dash means unavailable. '+(f.financial?'Cash-flow comparisons are omitted for these financial businesses. ':'Free cash flow uses the reported figure or operating cash flow less capital expenditure. '));
  if(f.url.startsWith('https://')){const a=make(foot,'a',f.source);a.href=f.url;a.target='_blank';a.rel='noopener'}
 }
 let pending;
 function install(){
 const permitted=new Set([...document.querySelectorAll('.strategy-insights')].map(t=>t.id.slice('insight-'.length)));
 for(const block of document.querySelectorAll('details.technical-indicators')){
  const title=block.querySelector(':scope > summary');
  if(title)title.textContent='Technical analysis';
  const k=block.dataset.technicalAsset;
  if(!permitted.has(k)||block.nextElementSibling?.classList.contains('issuer-fund'))continue;
  const section=document.createElement('details');section.className='issuer-fund';section.id='fundamental-'+k;
  make(section,'summary','Fundamental analysis');block.after(section);
  const box=make(section,'div');box.className='fund-body';
  section.ontoggle=async()=>{
   if(!section.open||box.dataset.ready)return;
   box.textContent='Loading annual statements…';
   try{
    pending??=fetch('profile-fundamentals.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()});
    const f=(await pending)[k];box.replaceChildren();display(box,f);box.dataset.ready='true';
   }catch{pending=null;box.textContent='Annual statements unavailable. Reopen to retry.'}
  };
 }
 function reveal(){
  if(!location.hash.startsWith('#fundamental-'))return;
  const el=document.getElementById(location.hash.slice(1));if(!el)return;
  for(let n=el;n;n=n.parentElement)if(n.tagName==='DETAILS'){if(n.id.startsWith('share-'))n.hidden=false;n.open=true}
  requestAnimationFrame(()=>el.scrollIntoView({block:'start'}));
 }
 addEventListener('hashchange',reveal);addEventListener('load',reveal);reveal();
 }
 if(document.readyState==='complete')install();else document.addEventListener('DOMContentLoaded',install,{once:true});
})();
