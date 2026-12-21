(()=>{'use strict';
const cache=new Map();
async function ensurePlotly(){if(window.Plotly)return;if(!window._profileSMIPlotly)window._profileSMIPlotly=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/plotly/plotly-3.1.0.min.js';script.onload=resolve;script.onerror=()=>{window._profileSMIPlotly=null;reject(Error('Interactive chart library unavailable'))};document.head.append(script)});await window._profileSMIPlotly}
const load=url=>{if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('OHLC download failed: '+r.status);return r.json()}));return cache.get(url)};

const palette=['#e5eaef','#86b8d3','#e6bd77','#b8a0d3','#dd8f8d'];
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
   shapes.push({type:'rect',xref:'x',yref:'y domain',x0:new Date(Date.parse(x[start])-43200000).toISOString(),x1:new Date(Date.parse(x[i-1])+43200000).toISOString(),y0:0,y1:1,fillcolor:palette[tags[start]],opacity:.38,line:{width:0},layer:'below'});
   start=i;
 }
 let key=host.previousElementSibling;
 if(!key?.classList.contains('regime-key')){
   key=document.createElement('div');key.className='regime-key';host.before(key);
 }
 key.style.cssText='display:flex;gap:14px;align-items:center;flex-wrap:wrap;font-size:13px;margin:9px 0';
 key.innerHTML='<b>Market regime</b>'+[1,2,3,4,0].map(i=>'<span><i style="display:inline-block;width:14px;height:12px;background:'+palette[i]+'"></i> '+names[i]+'</span>').join('');
 if(!m.size)key.textContent='Market regime data unavailable';
 return shapes;
}
const sourceOf=host=>host.dataset.smiSrc||host.dataset.closeSrc;
const ro=new ResizeObserver(entries=>{for(const {target} of entries)if(target.offsetWidth&&target.data&&Math.abs(target.offsetWidth-target._fullLayout.width)>1)Plotly.Plots.resize(target)});
async function draw(host,data,count){
 await ensurePlotly();
 const c=data.close,hasCandles=Array.isArray(data.open)&&Array.isArray(c);
 const N=c.length,mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function sma(a,n){return a.map((_,i)=>{const w=a.slice(Math.max(0,i-n+1),i+1);return w.length===n&&w.every(Number.isFinite)?mean(w):null;});}
 function ema(a,n){let last=null,seed=[];return a.map(v=>{if(!Number.isFinite(v))return null;if(last===null){seed.push(v);if(seed.length<n)return null;last=mean(seed);}else last+=2/(n+1)*(v-last);return last;});}
 const mid=sma(c,20),sd=c.map((_,i)=>mid[i]===null?null:Math.sqrt(mean(c.slice(i-19,i+1).map(v=>(v-mid[i])**2))));
 const rsi=Array(N).fill(null);let gain=0,loss=0;for(let i=1;i<N;i++){const change=c[i]-c[i-1];if(i<=14){gain+=Math.max(change,0)/14;loss+=Math.max(-change,0)/14;}else{gain=(13*gain+Math.max(change,0))/14;loss=(13*loss+Math.max(-change,0))/14;}if(i>=14)rsi[i]=loss===0?(gain===0?50:100):100-100/(1+gain/loss);}
 const fast=ema(c,12),slow=ema(c,26),macd=c.map((_,i)=>fast[i]===null||slow[i]===null?null:fast[i]-slow[i]),signal=ema(macd,9),hist=macd.map((v,i)=>v===null||signal[i]===null?null:v-signal[i]);
 const raw=rsi.map((v,i)=>{const w=rsi.slice(Math.max(0,i-13),i+1);if(w.length<14||!w.every(Number.isFinite))return null;const lo=Math.min(...w),hi=Math.max(...w);return hi===lo?50:100*(v-lo)/(hi-lo);}),K=sma(raw,3),D=sma(K,3);
 let start=0;if(count){const cutoff=new Date(data.dates.at(-1)+'T00:00:00Z');cutoff.setUTCFullYear(cutoff.getUTCFullYear()-1);const date=cutoff.toISOString().slice(0,10);start=data.dates.findIndex(x=>x>=date);if(start<0)start=0;}
 const x=data.dates.slice(start),slice=a=>a.slice(start),style=window.ChartEntityStyles?.style(data.asset)||{color:'#087c92',dash:'solid'},traces=[];
 const line=(name,values,color,yaxis='y',dash='solid')=>({type:'scatter',mode:'lines',name,x,y:slice(values),yaxis,line:{color,width:1.5,dash},hovertemplate:'%{x}<br>'+name+': %{y:.3f}<extra></extra>'});
 if(!hasCandles)traces.push(line('Close / NAV',c,'#135077'));else traces.push({type:'candlestick',name:data.asset,x,open:slice(data.open),high:slice(data.high),low:slice(data.low),close:slice(c),increasing:{line:{color:'#178057'}},decreasing:{line:{color:'#c43e49'}},yaxis:'y'});
 traces.push(line('Bollinger lower',mid.map((v,i)=>v===null?null:v-2*sd[i]),'#778ca3','y','dot'),line('SMA(20)',mid,'#4169a1'),line('Bollinger upper',mid.map((v,i)=>v===null?null:v+2*sd[i]),'#778ca3','y','dot'));
 traces.push(line('RSI(14)',rsi,'#7355a6','y2'));
 traces.push({type:'bar',name:'MACD histogram',x,y:slice(hist),yaxis:'y3',marker:{color:slice(hist).map(v=>v>=0?'#64a98c':'#d18a8f')}},line('MACD',macd,'#197ba6','y3'),line('MACD signal',signal,'#c56e00','y3'));
 traces.push(line('Stoch RSI %K',K,'#197ba6','y4'),line('Stoch RSI %D',D,'#c56e00','y4','dash'));
 if(hasCandles)traces.push(line('SMI (10,3,3,10)',data.SMI,style.color,'y5',style.dash),line('SMI EMA(10)',data.signal,'#c56e00','y5','dash'));
 const shapes=await bands(host,x);for(const [axis,levels] of [['y2',[30,70]],['y4',[20,80]],['y5',[-40,40]]])if(hasCandles||axis!=="y5")for(const v of levels)shapes.push({type:'line',xref:'paper',x0:0,x1:1,yref:axis,y0:v,y1:v,line:{color:'#999',dash:'dot',width:1}});
 const layout={height:host.closest('dialog')?Math.max(800,innerHeight-130):1000,autosize:true,margin:{l:65,r:20,t:100,b:60},xaxis:{type:'date',rangeslider:{visible:false},showspikes:true,spikemode:'across',spikesnap:'cursor'},yaxis:{domain:[.59,1],title:{text:data.currency||'Price'},fixedrange:false},yaxis2:{domain:[.45,.56],title:{text:'RSI'},range:[0,100]},yaxis3:{domain:[.30,.42],title:{text:'MACD'}},yaxis4:{domain:[.16,.27],title:{text:'Stoch RSI'},range:[0,100]},yaxis5:{domain:[0,.13],title:{text:'SMI'},range:[-105,105]},hovermode:'x unified',legend:{orientation:'h',y:1.11,yanchor:'bottom',font:{size:10}},shapes,paper_bgcolor:'#fff',plot_bgcolor:'#fff'};
 if(!hasCandles){
  delete layout.yaxis5;layout.yaxis4.domain=[0,.17];layout.yaxis3.domain=[.21,.36];layout.yaxis2.domain=[.40,.56];
 }
 await Plotly.react(host,traces,layout,{responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{filename:data.asset+'-daily-candles-SMI'}});
 ro.observe(host);
}
async function render(detail){
 const host=detail.querySelector('.smi-plot');if(!host||!detail.closest('details.technical-indicators')?.open)return;
 try{const data=await load(sourceOf(host));await draw(host,data,+detail.querySelector('select').value);host.dataset.ready='true'}catch(e){host.textContent='SMI chart unavailable: '+e.message}
}

const css=document.createElement('style');css.textContent='.technical-indicators,.technical-indicators .smi-indicator,.technical-indicators .smi-plot{display:block;width:100%!important;max-width:none!important;min-width:0;box-sizing:border-box;grid-column:1/-1}.technical-indicators .smi-indicator{padding:0!important;margin:0!important;border:none!important}';document.head.append(css);
for(const el of document.querySelectorAll('.technical-indicators .smi-indicator')){
 const block=el.closest('.technical-indicators');
 el.querySelector('h4')?.remove();
 if(el.querySelector('.smi-plot'))block.querySelectorAll(':scope>img').forEach(n=>n.remove());
 el.dataset.integratedTechnical='true';
}
for(const detail of document.querySelectorAll('.smi-indicator')){
 const choose=detail.querySelector('select');if(choose){choose.options[0].value='252';choose.options[0].textContent=detail.querySelector('[data-close-src]')?'Last 12 months - close / NAV':'Last 12 months - daily candles';choose.value='252';}const block=detail.closest('details.technical-indicators');block?.addEventListener('toggle',()=>render(detail));if(block?.open)render(detail);detail.querySelector('select')?.addEventListener('change',()=>render(detail));
 detail.querySelector('[data-smi-fullscreen]')?.addEventListener('click',async()=>{
  const source=detail.querySelector('.smi-plot'),dialog=document.createElement('dialog');dialog.style.cssText='width:96vw;max-width:none;height:94vh;max-height:none;box-sizing:border-box;padding:12px;background:white';
  const close=document.createElement('button');close.textContent='Close enlarged chart';close.onclick=()=>dialog.close();dialog.append(close);const host=document.createElement('div');host.style.width='100%';dialog.append(host);document.body.append(dialog);dialog.addEventListener('close',()=>{ro.unobserve(host);window.Plotly?.purge(host);dialog.remove()},{once:true});dialog.showModal();
  try{await draw(host,await load(sourceOf(source)),+detail.querySelector('select').value)}catch(e){host.textContent=e.message}
 });
}
})();
