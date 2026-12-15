(function(){
 'use strict';let pending,generation=0,last;
 const metrics=['netSD','mean_return','cumulative_return','Rachev'];
 const labels={netSD:'netSD',mean_return:'Mean daily return',cumulative_return:'Window cumulative return',Rachev:'Rachev ratio'};
 const fmt=(v,m)=>v==null?'Unavailable':['mean_return','cumulative_return'].includes(m)?(100*v).toFixed(3)+'%':v.toFixed(5);
 const dates=r=>r.worst_origins.slice(0,2).join(', ')+(r.worst_origins.length>2?' (+'+(r.worst_origins.length-2)+' dates)':'');
 window.renderOOSMaximin=async function(scope,regime){
  last={scope,regime};const token=++generation;
  pending??=fetch('is-oos-final-data/maximin.json').then(r=>{if(!r.ok)throw Error('Maximin research data unavailable');return r.json()});
  const d=await pending;if(token!==generation)return;
  const groups=d.groups.filter(g=>g.scope===scope&&g.regime===regime),rows=[];
  for(const g of groups)for(const r of g.winners)rows.push([labels[g.metric],r.portfolio,fmt(r.minimum,g.metric),dates(r),r.windows+' / '+r.expected_windows]);
  table('extrema',['Metric','Portfolio','Highest worst-window value','Worst window: decision date','Windows'],rows);
  const first=groups[0];document.getElementById('maximin-note').textContent=first?scope+'; '+(regime==='ALL'?'all regimes':'R'+regime)+'. Complete history: '+first.expected_windows+' windows, decision dates '+first.first_origin+' to '+first.last_origin+'. Rank by each portfolio’s minimum window metric, then choose the largest minimum. Incomplete/undefined histories cannot win. Mean daily return means the average within the worst window, not the worst individual trading day.':'No observations in this selection.';
  const choice=document.getElementById('maximin-metric');choice.onchange=()=>renderOOSMaximin(last.scope,last.regime).catch(fail);
  const g=groups.find(g=>g.metric===choice.value);
  table('maximin-ranking',['Rank','Portfolio','Worst-window value','Worst window: decision date','Windows'],(g?.ranking||[]).map(r=>[1+g.ranking.filter(q=>q.minimum>r.minimum+1e-12).length,r.portfolio,fmt(r.minimum,g.metric),dates(r),r.windows+' / '+r.expected_windows]));
  table('maximin-incomplete',['Portfolio','Available windows','Required windows','Status'],(g?.incomplete||[]).map(r=>[r.portfolio,r.windows,r.expected_windows,'Not ranked: incomplete/undefined metric history']));
  window.maximinReady={scope,regime,expected_windows:first?.expected_windows,winners:rows.length};
 };
})();
