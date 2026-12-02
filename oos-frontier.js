(()=>{'use strict';
const $=id=>document.getElementById(id),finite=Number.isFinite,mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
let data,current=[],shown=[],limit=100,selected=null;
function pareto(points){return points.filter(a=>!points.some(b=>b.x>=a.x&&b.y>=a.y&&(b.x>a.x||b.y>a.y)))}
function policyOf(name){return name==='Current'?'REFERENCE':name.split(' / ')[1]?.split(' [')[0]||'REFERENCE'}
function aggregate(rows){
 const groups=new Map();for(const r of rows){const key=r[1]+' | '+r[0];if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}
 let common=null;for(const group of groups.values()){const dates=new Set(group.map(r=>r[4]));common=common===null?dates:new Set([...common].filter(d=>dates.has(d)))}
 const dates=[...(common||[])].sort(),points=[];
 for(const [key,group] of groups){const matched=group.filter(r=>common.has(r[4]));if(matched.length)points.push({id:key,label:key,model:group[0][0],policy:policyOf(group[0][0]),x:mean(matched.map(r=>r[5])),y:mean(matched.map(r=>r[6])),n:matched.length,first:dates[0],last:dates.at(-1),available:group.length})}
 return {points,dates,groups:groups.size};
}
function num(x,d=6){return finite(x)?x.toFixed(d):'Unavailable'}
function controls(){const c=$('cohort').value;document.querySelectorAll('.rolling-control').forEach(e=>e.hidden=c!=='rolling');document.querySelectorAll('.grid-control').forEach(e=>e.hidden=c!=='grid');$('period-label').hidden=c==='fixed';selected=null;limit=100;render()}
function selection(id){selected=current.find(p=>p.id===id);if(!selected)return;const p=selected;
 $('selection').textContent=p.label+' | netSD '+num(p.x,9)+' | mean daily return '+num(100*p.y,7)+'% | '+p.n+( $('cohort').value==='fixed'?' observations':' matched origins')+' | '+(p.front?'Pareto nondominated':'Dominated within this displayed comparison')+(p.preference!=null?' | preference '+num(p.preference,9)+' (grid index '+p.grid_index+')':'')+'. '+(p.first?'Origin range: '+p.first+' to '+p.last+'.':'');
}
function table(){const body=$('rows');body.replaceChildren();for(const p of shown.slice(0,limit)){const tr=document.createElement('tr');tr.dataset.front=String(p.front);const name=tr.insertCell(),button=document.createElement('button');button.type='button';button.textContent=p.label;button.addEventListener('click',()=>selection(p.id));name.append(button);for(const v of [num(p.x),num(p.y*100),p.n,p.front?'Yes':'No'])tr.insertCell().textContent=v;body.append(tr)}$('more').hidden=shown.length<=limit;$('table-note').textContent=shown.length+' comparable points; '+current.filter(p=>p.front).length+' Pareto points. Showing '+Math.min(limit,shown.length)+' rows. Download includes all currently displayed comparison points.'}
function render(){
 if(!data)return;const cohort=$('cohort').value,period=$('period').value,policy=$('policy').value,search=$('search').value.trim().toLowerCase();let points,coverage;
 const eligible=p=>(policy==='ALL'||p.policy===policy)&&(!search||p.label.toLowerCase().includes(search));
 if(cohort==='rolling'){
  const cost=Number($('cost').value),tree=$('tree').value,raw=data.rolling.rows.filter(r=>r[2]===period&&r[3]===cost&&(tree==='ALL'||r[1]===tree)&&eligible({label:r[1]+' | '+r[0],policy:policyOf(r[0])}));
  const result=aggregate(raw);points=result.points;coverage='Exactly '+result.dates.length+' common origins across '+result.groups+' analysed portfolio/tree configurations'+(result.dates.length?' ('+result.dates[0]+' to '+result.dates.at(-1)+')':'')+'. Both axes use those same origins. '+cost+' basis points transaction cost. No missing value becomes zero.';
  $('scope').textContent=period+' rolling strategy comparison. Six-month IS, one-month OOS and weekly origins; historical trade-only sector rules, fixed retrospective inventory and frozen market data through November17,2026. C4 and Full scenario trees are labelled separately. Monthly tests overlap; these means are not compounded long-term returns.';
 }else if(cohort==='grid'){
  const method=$('method').value,variant=$('variant').value;
  points=data.grid.points.filter(p=>p.period===period&&(method==='ALL'||p.method===method)&&(variant==='ALL'||p.variant===variant)).map(p=>({...p,label:p.model+' / '+p.policy+' · '+p.variant+' · '+(p.method==='epsilon_constraint'?'return floor':'weighted sum')+' · preference '+num(p.preference,6)})).filter(eligible);
  coverage='All '+data.grid.origins+' identical outer origins: '+data.grid.first_origin+' to '+data.grid.last_origin+'. Every point is one fixed model/policy/preference configuration; different preferences are not independent models.';
  $('scope').textContent=period+' parameter research. Completed fixed-preference outer results using frozen historical inputs through November25,2026. Nested preference selection is incomplete; this is exploratory comparison, not a selected or prospectively verified winning model. '+data.grid.scope;
 }else{
  points=data.fixed.points.filter(eligible).map(p=>({...p}));const n=[...new Set(points.map(p=>p.n))];
  coverage='Saved fixed-allocation snapshot '+data.fixed.asof+'; diagnostic tail observations: '+n.join(', ')+'. '+data.fixed.unavailable.length+' unavailable entries remain excluded: '+data.fixed.unavailable.map(p=>p.label+' ('+p.reason+')').join('; ')+'. Current is the saved inventory reference, including MRK '+data.fixed.holdings.MRK1T+' units.';
  $('scope').textContent='OOS-labelled chronological diagnostic tail of fixed allocations. This is not a rolling trading-strategy backtest or realised account performance. Historical and forecast-law results are not mixed. Prices and allocations belong to their stated snapshot; Current is a historical reference here.';
 }
 const front=new Set(pareto(points).map(p=>p.id));current=points.map(p=>({...p,front:front.has(p.id)}));shown=current.filter(p=>!$('front-only').checked||p.front).sort((a,b)=>Number(b.front)-Number(a.front)||b.x-a.x||b.y-a.y||a.label.localeCompare(b.label));
 $('coverage').textContent=coverage;const dominated=shown.filter(p=>!p.front),edge=shown.filter(p=>p.front).sort((a,b)=>a.x-b.x||a.y-b.y);
 const trace=(rows,name,color,mode='markers')=>({type:'scatter',mode,name,x:rows.map(p=>p.x),y:rows.map(p=>100*p.y),text:rows.map(p=>p.label),customdata:rows.map(p=>p.id),marker:{size:rows.map(p=>p.id.includes('Current')||p.id==='CURRENT'?13:8),color,opacity:.8},line:{color,width:2},hovertemplate:'%{text}<br>netSD %{x:.6f}<br>Mean daily return %{y:.6f}%<extra>'+name+'</extra>'});
 window.Plotly.react('plot',[trace(dominated,'Other attained portfolios','#7d93a7'),trace(edge,'Attained Pareto envelope','#197c54','lines+markers')],{margin:{l:innerWidth<600?65:85,r:18,t:25,b:95},xaxis:{title:{text:period==='IS'&&cohort!=='fixed'?'IS netSD':'OOS netSD'},automargin:true},yaxis:{title:{text:'Mean daily return (%)'},automargin:true},legend:{orientation:'h',y:-.22},showlegend:true,hovermode:'closest',paper_bgcolor:'#fff',plot_bgcolor:'#fff'},{responsive:true,displaylogo:false,modeBarButtonsToRemove:['select2d','lasso2d']});
 const plot=$('plot');plot.removeAllListeners?.('plotly_click');plot.on('plotly_click',e=>selection(e.points[0].customdata));
 if(selected&&current.some(p=>p.id===selected.id))selection(selected.id);else $('selection').textContent=points.length?'Click a plotted point or a portfolio name in the table to inspect it.':'No valid comparable points for this selection. Missing results are not zero.';
 table();window.OOSFrontier.points=current;window.OOSFrontier.shown=shown;window.OOSFrontier.cohort=cohort;window.OOSFrontier.ready=true;
}
window.OOSFrontier={pareto,aggregate,ready:false};
for(const id of ['period','tree','cost','method','variant','policy','front-only'])$(id).addEventListener('change',()=>{limit=100;render()});$('cohort').addEventListener('change',controls);let timer;$('search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{limit=100;render()},180)});$('more').addEventListener('click',()=>{limit+=100;table()});
$('download').addEventListener('click',()=>{const c=$('cohort').value,period=c==='fixed'?'OOS':$('period').value;const cols=['portfolio','netSD','mean_daily_return','mean_daily_return_percent','observations_or_origins','pareto','preference','grid_index','cohort','evaluation','first_origin','last_origin','tree_filter','cost_bps','source_snapshot'];const escape=x=>'"'+String(x??'').replaceAll('"','""')+'"';const csv=[cols,...shown.map(p=>[p.label,p.x,p.y,p.y*100,p.n,p.front,p.preference,p.grid_index,c,period,p.first??(c==='grid'?data.grid.first_origin:''),p.last??(c==='grid'?data.grid.last_origin:''),c==='rolling'?$('tree').value:'',c==='rolling'?$('cost').value:'',c==='fixed'?data.fixed.asof:'Frozen study'])].map(r=>r.map(escape).join(',')).join('\r\n');const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='portfolio-'+c+'-'+period+'-frontier.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
fetch(document.querySelector('script[src*="oos-frontier.js"]').dataset.frontierSrc).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(d=>{data=d;window.OOSFrontier.data=d;controls()}).catch(e=>{$('scope').textContent='Verified frontier data unavailable: '+e.message;window.OOSFrontier.error=e.message});
})();
