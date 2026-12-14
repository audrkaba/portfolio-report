(()=>{'use strict';
const cache=new Map();
async function ensurePlotly(){if(window.Plotly)return;if(!window._profileSMIPlotly)window._profileSMIPlotly=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='vendor/plotly/plotly-3.1.0.min.js';script.onload=resolve;script.onerror=()=>{window._profileSMIPlotly=null;reject(Error('Interactive chart library unavailable'))};document.head.append(script)});await window._profileSMIPlotly}
const load=url=>{if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('OHLC download failed: '+r.status);return r.json()}));return cache.get(url)};
async function draw(host,data,count){
 await ensurePlotly();
 const start=count?Math.max(0,data.dates.length-count):0,x=data.dates.slice(start),s=window.ChartEntityStyles?.style(data.asset)||{color:'#087c92',dash:'solid'};
 const series=(name,y,line,extra={})=>({type:'scatter',mode:'lines',name,x,y:y.slice(start),line,hovertemplate:'%{x}<br>'+name+': %{y:.3f}<extra></extra>',...extra});
 const traces=[series('SMI (10,3,3)',data.SMI,{color:s.color,dash:s.dash,width:2},{meta:{entity_id:data.asset}}),series('EMA(10) signal',data.signal,{color:'#c56e00',dash:'dash',width:1.6})];
 const layout={height:host.closest('dialog')?Math.max(400,innerHeight-120):360,autosize:true,margin:{l:45,r:12,t:90,b:70},title:{text:data.asset+' - SMI (10,3,3,10)',y:.99,yanchor:'top',font:{size:14}},xaxis:{type:'date',title:{text:'Completed daily observation',font:{size:10}},tickfont:{size:10},rangeslider:{visible:false}},yaxis:{title:{text:'SMI',font:{size:11}},tickfont:{size:10},range:[-105,105],zeroline:true},hovermode:'x unified',legend:{orientation:'h',x:0,y:1.03,yanchor:'bottom',font:{size:10}},shapes:[-40,40].map(y=>({type:'line',xref:'paper',x0:0,x1:1,y0:y,y1:y,line:{color:'#777',dash:'dot',width:1}})),paper_bgcolor:'#fff',plot_bgcolor:'#fff'};
 await Plotly.react(host,traces,layout,{responsive:true,displaylogo:false,scrollZoom:true,toImageButtonOptions:{filename:data.asset+'-SMI-10-3-3-10'}});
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
 const block=detail.closest('details.technical-indicators');block?.addEventListener('toggle',()=>render(detail));if(block?.open)render(detail);detail.querySelector('select')?.addEventListener('change',()=>render(detail));
 detail.querySelector('[data-smi-fullscreen]')?.addEventListener('click',async()=>{
  const source=detail.querySelector('.smi-plot'),dialog=document.createElement('dialog');dialog.style.cssText='width:96vw;max-width:none;height:94vh;max-height:none;box-sizing:border-box;padding:12px;background:white';
  const close=document.createElement('button');close.textContent='Close enlarged chart';close.onclick=()=>dialog.close();dialog.append(close);const host=document.createElement('div');host.style.width='100%';dialog.append(host);document.body.append(dialog);dialog.addEventListener('close',()=>{window.Plotly?.purge(host);dialog.remove()},{once:true});dialog.showModal();
  try{await draw(host,await load(source.dataset.smiSrc),+detail.querySelector('select').value)}catch(e){host.textContent=e.message}
 });
}
})();
