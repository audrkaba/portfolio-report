(()=>{'use strict';
const cache=new Map();
async function ensurePlotly(){if(window.Plotly)return;if(!window._profileSMIPlotly)window._profileSMIPlotly=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/plotly/plotly-3.1.0.min.js';script.onload=resolve;script.onerror=()=>{window._profileSMIPlotly=null;reject(Error('Interactive chart library unavailable'))};document.head.append(script)});await window._profileSMIPlotly}
const load=url=>{if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('OHLC download failed: '+r.status);return r.json()}));return cache.get(url)};
async function drawSMIOnly(host,data,count){
 await ensurePlotly();
 const start=count?Math.max(0,data.dates.length-count):0,x=data.dates.slice(start),s=window.ChartEntityStyles?.style(data.asset)||{color:'#087c92',dash:'solid'};
 const series=(name,y,line,extra={})=>({type:'scatter',mode:'lines',name,x,y:y.slice(start),line,hovertemplate:'%{x}<br>'+name+': %{y:.3f}<extra></extra>',...extra});
 const traces=[series('SMI (10,3,3)',data.SMI,{color:s.color,dash:s.dash,width:2},{meta:{entity_id:data.asset}}),series('EMA(10) signal',data.signal,{color:'#c56e00',dash:'dash',width:1.6})];
 const layout={height:host.closest('dialog')?Math.max(400,innerHeight-120):360,autosize:true,margin:{l:45,r:12,t:90,b:70},title:{text:data.asset+' - SMI (10,3,3,10)',y:.99,yanchor:'top',font:{size:14}},xaxis:{type:'date',title:{text:'Completed daily observation',font:{size:10}},tickfont:{size:10},rangeslider:{visible:false}},yaxis:{title:{text:'SMI',font:{size:11}},tickfont:{size:10},range:[-105,105],zeroline:true},hovermode:'x unified',legend:{orientation:'h',x:0,y:1.03,yanchor:'bottom',font:{size:10}},shapes:[-40,40].map(y=>({type:'line',xref:'paper',x0:0,x1:1,y0:y,y1:y,line:{color:'#777',dash:'dot',width:1}})),paper_bgcolor:'#fff',plot_bgcolor:'#fff'};
 await Plotly.react(host,traces,layout,{responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{filename:data.asset+'-SMI-10-3-3-10'}});
}
async function draw(host,data,count){
 await ensurePlotly();
 const c=data.close,hasCandles=Array.isArray(data.open)&&Array.isArray(c);if(!hasCandles)return drawSMIOnly(host,data,count);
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
 traces.push({type:'candlestick',name:data.asset,x,open:slice(data.open),high:slice(data.high),low:slice(data.low),close:slice(c),increasing:{line:{color:'#178057'}},decreasing:{line:{color:'#c43e49'}},yaxis:'y'});
 traces.push(line('Bollinger lower',mid.map((v,i)=>v===null?null:v-2*sd[i]),'#778ca3','y','dot'),line('SMA(20)',mid,'#4169a1'),line('Bollinger upper',mid.map((v,i)=>v===null?null:v+2*sd[i]),'#778ca3','y','dot'));
 traces.push(line('RSI(14)',rsi,'#7355a6','y2'));
 traces.push({type:'bar',name:'MACD histogram',x,y:slice(hist),yaxis:'y3',marker:{color:slice(hist).map(v=>v>=0?'#64a98c':'#d18a8f')}},line('MACD',macd,'#197ba6','y3'),line('MACD signal',signal,'#c56e00','y3'));
 traces.push(line('Stoch RSI %K',K,'#197ba6','y4'),line('Stoch RSI %D',D,'#c56e00','y4','dash'));
 traces.push(line('SMI (10,3,3)',data.SMI,style.color,'y5',style.dash),line('SMI EMA(10)',data.signal,'#c56e00','y5','dash'));
 const shapes=[];for(const [axis,levels] of [['y2',[30,70]],['y4',[20,80]],['y5',[-40,40]]])for(const v of levels)shapes.push({type:'line',xref:'paper',x0:0,x1:1,yref:axis,y0:v,y1:v,line:{color:'#999',dash:'dot',width:1}});
 const layout={height:host.closest('dialog')?Math.max(800,innerHeight-130):1000,autosize:true,margin:{l:65,r:20,t:100,b:60},xaxis:{type:'date',rangeslider:{visible:false},showspikes:true,spikemode:'across',spikesnap:'cursor'},yaxis:{domain:[.59,1],title:{text:data.currency||'Price'},fixedrange:false},yaxis2:{domain:[.45,.56],title:{text:'RSI'},range:[0,100]},yaxis3:{domain:[.30,.42],title:{text:'MACD'}},yaxis4:{domain:[.16,.27],title:{text:'Stoch RSI'},range:[0,100]},yaxis5:{domain:[0,.13],title:{text:'SMI'},range:[-105,105]},hovermode:'x unified',legend:{orientation:'h',y:1.11,yanchor:'bottom',font:{size:10}},shapes,paper_bgcolor:'#fff',plot_bgcolor:'#fff'};
 await Plotly.react(host,traces,layout,{responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{filename:data.asset+'-daily-candles-SMI'}});
 const block=host.closest('details.technical-indicators');if(block){const img=[...block.children].find(n=>n.tagName==='IMG');if(img)img.hidden=true;host.closest('.smi-indicator').dataset.dailyCandles='true';}
}

async function render(detail){
 const host=detail.querySelector('.smi-plot');if(!host||!detail.closest('details.technical-indicators')?.open)return;
 try{const data=await load(host.dataset.smiSrc);await draw(host,data,+detail.querySelector('select').value);host.dataset.ready='true'}catch(e){host.textContent='SMI chart unavailable: '+e.message}
}
// Keep SMI visible inside the common technical block, directly after Stochastic RSI.
for(const old of document.querySelectorAll('details.technical-indicators .smi-indicator')){
 const block=old.closest('details.technical-indicators');let panel=old;
 if(old.tagName==='DETAILS'){
  panel=document.createElement('section');for(const a of old.attributes)if(a.name!=='open')panel.setAttribute(a.name,a.value);
  const heading=document.createElement('h4');heading.textContent='Stochastic Momentum Index (10,3,3,10)';panel.append(heading);
  for(const child of [...old.childNodes])if(child.nodeType!==1||child.tagName!=='SUMMARY')panel.append(child);
  old.replaceWith(panel);
 }
 const main=[...block.children].find(n=>n.tagName==='IMG');if(main&&main.nextElementSibling!==panel)main.after(panel);
 panel.dataset.integratedTechnical='true';
}
for(const detail of document.querySelectorAll('.smi-indicator')){
 const choose=detail.querySelector('select');if(choose){choose.options[0].value='252';choose.options[0].textContent='Last 12 months ? daily candles';choose.value='252';}const block=detail.closest('details.technical-indicators');block?.addEventListener('toggle',()=>render(detail));if(block?.open)render(detail);detail.querySelector('select')?.addEventListener('change',()=>render(detail));
 detail.querySelector('[data-smi-fullscreen]')?.addEventListener('click',async()=>{
  const source=detail.querySelector('.smi-plot'),dialog=document.createElement('dialog');dialog.style.cssText='width:96vw;max-width:none;height:94vh;max-height:none;box-sizing:border-box;padding:12px;background:white';
  const close=document.createElement('button');close.textContent='Close enlarged chart';close.onclick=()=>dialog.close();dialog.append(close);const host=document.createElement('div');host.style.width='100%';dialog.append(host);document.body.append(dialog);dialog.addEventListener('close',()=>{window.Plotly?.purge(host);dialog.remove()},{once:true});dialog.showModal();
  try{await draw(host,await load(source.dataset.smiSrc),+detail.querySelector('select').value)}catch(e){host.textContent=e.message}
 });
}
})();
