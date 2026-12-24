
const metricModal=document.createElement('div');
metricModal.className='metric-modal';metricModal.hidden=true;
metricModal.innerHTML='<div class="metric-modal-card" role="dialog" aria-modal="true" aria-labelledby="metric-modal-title"><button type="button" class="metric-modal-close" aria-label="Close">&times;</button><h3 id="metric-modal-title"></h3><p><strong>Meaning:</strong> <span class="metric-modal-meaning"></span></p><p><strong>Calculation:</strong> <span class="metric-modal-calculation"></span></p><p><strong>Interpretation:</strong> <span class="metric-modal-interpretation"></span></p></div>';
document.body.appendChild(metricModal);
function closeMetricModal(){metricModal.hidden=true;}
document.addEventListener('click',function(event){
  const button=event.target.closest('.metric-help-button');
  if(button){metricModal.querySelector('h3').textContent=button.dataset.metric;metricModal.querySelector('.metric-modal-meaning').textContent=button.dataset.meaning;const calc=metricModal.querySelector('.metric-modal-calculation');window.MathJax?.typesetClear?.([calc]);calc.textContent=window.metricFormulaTex?.(button.dataset.metric,button.dataset.calculation)??button.dataset.calculation;metricModal.querySelector('.metric-modal-interpretation').textContent=button.dataset.interpretation;metricModal.hidden=false;window.renderReportMath?.([calc]);metricModal.querySelector('.metric-modal-close').focus();return;}
  if(event.target===metricModal||event.target.closest('.metric-modal-close'))closeMetricModal();
});
document.addEventListener('keydown',function(event){if(event.key==='Escape')closeMetricModal();});
document.querySelectorAll('table.scenario-period-table').forEach(function(table){
  const headerDirections={'Mean':1,'Median':1,'SD':-1,'VaR 95% loss':-1,'CVaR 95% loss':-1,'Maximum drawdown':1};
  const directions={};
  [...table.tHead.rows[0].cells].forEach((cell,i)=>{const key=cell.textContent.trim();if(key in headerDirections)directions[i]=headerDirections[key];});
  const rows=[...table.tBodies[0].rows];
  Object.entries(directions).forEach(([columnText,direction])=>{
    const column=Number(columnText), cells=rows.map(row=>row.cells[column]);
    const values=cells.map(cell=>Number.parseFloat(cell.textContent.replace(/[^0-9eE+.-]/g,'')));
    const finite=values.filter(Number.isFinite); if(!finite.length)return;
    const minimum=Math.min(...finite),maximum=Math.max(...finite),spread=maximum-minimum;
    cells.forEach((cell,index)=>{if(!Number.isFinite(values[index]))return;let score=spread?((values[index]-minimum)/spread):.5;if(direction<0)score=1-score;const hue=120*score;cell.style.backgroundColor=`hsl(${hue} 68% 82%)`;cell.style.color='#17212b';cell.title=`Investor-benefit score within this column: ${(100*score).toFixed(0)}%`;} );
  });
});
document.querySelectorAll('.report-chapter-nav a').forEach(function(link) {
  link.addEventListener('click',function(){
    const target=document.getElementById(link.hash.slice(1));
    if(target&&target.tagName==='DETAILS')target.open=true;
  });
});
document.querySelectorAll('details.stock-profile').forEach(function(profile) {
  profile.addEventListener('toggle', function() {
    if (!profile.open) return;
    document.querySelectorAll('details.stock-profile[open]').forEach(function(other) {
      if (other !== profile && !window.reportExpandAllActive) other.open = false;
    });
    profile.querySelectorAll('details.dominance-components[open] .dominance-explorer').forEach(initialiseDominanceExplorer);
    profile.querySelectorAll('details.frontier-components[open] .frontier-explorer').forEach(initialiseFrontierExplorer);
  });
});
document.querySelectorAll('.profile-filters').forEach(function(filterBlock) {
  const section=filterBlock.closest('details.report-section');
  if (!section) return;
    const signalFilters=[...filterBlock.querySelectorAll('.signal-filters input[type="checkbox"]')];
    const netsdFilters=[...filterBlock.querySelectorAll('.netsd-filters input[type="checkbox"]')];
    const dividendFilters=[...filterBlock.querySelectorAll('.dividend-filters input[type="checkbox"]')];
    const instrumentFilters=[...filterBlock.querySelectorAll('.instrument-type-filters input[type="radio"]')];
    const portfolioFilters=[...filterBlock.querySelectorAll('.portfolio-scope-filters input[type="radio"]')];
    const saleFilters=[...filterBlock.querySelectorAll('.sale-policy-filters input[type="radio"]')];
    const updateFilters=[...filterBlock.querySelectorAll('.update-filters input[type="radio"]')];
    const filters=[...signalFilters,...netsdFilters,...dividendFilters,...instrumentFilters,...portfolioFilters,...saleFilters,...updateFilters];

  const counter=filterBlock.querySelector('.profile-filter-count');
  function applyProfileFilters() {
    const profiles=[...section.querySelectorAll('details.stock-profile')];
      const selectedSignals=new Set(signalFilters.filter(box=>box.checked).map(box=>box.value));
      const selectedNetsdEffects=new Set(netsdFilters.filter(box=>box.checked).map(box=>box.value));
      const selectedDividendStatuses=new Set(dividendFilters.filter(box=>box.checked).map(box=>box.value));
    const selectedType=instrumentFilters.find(box=>box.checked)?.value || 'ALL';
    const selectedScope=portfolioFilters.find(box=>box.checked)?.value || 'STOCHASTIC2';
    const selectedSale=saleFilters.find(box=>box.checked)?.value || 'ALL';
    const selectedUpdate=updateFilters.find(box=>box.checked)?.value || 'ALL';
    let visible=0;
    profiles.forEach(function(profile) {
        if(window.updateSelectedPortfolioProfile)window.updateSelectedPortfolioProfile(profile,selectedScope,selectedSale);
        const type=profile.classList.contains('fund-profile')?'FUND':'SHARE';
        const scopes=(profile.dataset.portfolioScopes??'STOCHASTIC ANY').split(' ');
        const saleMembership=JSON.parse(profile.dataset.saleMembership||'{}');
        const saleMatch=selectedScope==='CURRENT'||selectedSale==='ALL'||(saleMembership[selectedScope]||[]).includes(selectedSale);
        const updateMatch=selectedUpdate==='ALL'||profile.dataset.hasUpdate==='true';
        const signalMatch=(profile.dataset.signal||'').split(' ').some(signal=>selectedSignals.has(signal));
        const effectMatch=(profile.dataset.netsdEffect||'').split(' ').some(effect=>selectedNetsdEffects.has(effect));
        const show=updateMatch && saleMatch && (selectedScope==='ALL'||scopes.includes(selectedScope)) && (selectedType==='ALL'||selectedType===type) && signalMatch && effectMatch && selectedDividendStatuses.has(profile.dataset.dividendStatus);
      profile.hidden=!show;
      if (!show) profile.open=false;
      if (show) visible++;
    });
    if (counter) counter.textContent=`${visible} / ${profiles.length} shown`;
  }
  filters.forEach(box=>box.addEventListener('change',applyProfileFilters));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',applyProfileFilters,{once:true});
  else applyProfileFilters();
});
document.querySelectorAll('details.portfolio-sensitivity').forEach(function(sensitivity) {
  sensitivity.addEventListener('toggle', function() {
    if (!sensitivity.open) return;
    const components = sensitivity.querySelector('details.dominance-components');
    if (components && components.open) { const box=components.querySelector('.dominance-explorer'); if(box)initialiseDominanceExplorer(box); }
  });
});

const reportVersion='049a84b77195';
const palette = ['#1b1b1b','#e41a1c','#377eb8','#4daf4a','#984ea3','#ff7f00','#a65628','#f781bf','#008080','#6a3d9a','#b2182b','#2166ac','#1b9e77','#d95f02'];
const linePatterns = [[],[10,5],[2,4],[10,4,2,4],[14,5],[6,3],[2,3,8,3],[12,3,3,3]];
function isExplorerVisible(box) {
  if(!box)return false;
  for(let node=box;node;node=node.parentElement){
    if(node.hidden || (node.tagName==='DETAILS'&&!node.open))return false;
  }
  return true;
}
function comparisonDataUrl(url){const map={'interactive/dominance/Portfolio.json':'interactive/equal-weight-archived/Portfolio.json','interactive/frontiers.json':'interactive/equal-weight-archived/frontiers.json','interactive/cumulative_drawdown.json':'interactive/equal-weight-archived/cumulative_drawdown.json'};return map[url]||url;}
const dominanceJsonPromises=new Map();
function initialiseDominanceExplorer(box) {
  if (!isExplorerVisible(box) || box.dataset.loaded) return;
  box.dataset.loaded = 'loading';
  const profile = box.dataset.asset, target = box.dataset.target || profile;
  const loadJson=input=>{const url=comparisonDataUrl(input);if(!dominanceJsonPromises.has(url))dominanceJsonPromises.set(url,fetch(url+(url.includes('?')?'&':'?')+'v='+reportVersion).then(r=>{if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();}).catch(error=>{dominanceJsonPromises.delete(url);throw error;}));return dominanceJsonPromises.get(url);};
  Promise.all([loadJson(box.dataset.source||`interactive/dominance/${profile}.json`),profile==='Portfolio'?Promise.resolve(null):loadJson(box.dataset.universe||'interactive/dominance/Portfolio.json')]).then(([data,universe]) => {
    // Individual files stay compact.  Other-share curves are interpolated from
    // the one shared universe file only when a stock profile is opened.
    if(universe){
      data.series_types=universe.series_types||{};
      data.portfolio_codes=universe.portfolio_codes||{};
      data.sorted_returns=universe.sorted_returns;
      const interpolate=(xs,ys,x)=>{if(x<=xs[0])return ys[0];if(x>=xs[xs.length-1])return ys[ys.length-1];let lo=0,hi=xs.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(xs[mid]<=x)lo=mid;else hi=mid;}const w=(x-xs[lo])/(xs[hi]-xs[lo]||1);return ys[lo]+w*(ys[hi]-ys[lo]);};
      Object.keys(data.orders).forEach(component=>{const destination=data.orders[component],source=universe.orders[component];Object.entries(source.series).forEach(([name,values])=>{if(!destination.series[name])destination.series[name]=destination.x.map(x=>interpolate(source.x,values,x));});});
    }
    const displayLabel=name=>name==='update3_stochastic_recourse_sell'?'Main: gated recourse':name==='update3_stochastic_sell'?'Stochastic: gated sales both stages':name==='update3_stochastic_no_sell'?'Stochastic: no sales':name==='Baltic_NetSD'?'Update: sales allowed':name==='curent_update_baltic'?'Update: no sales':name==='update2_penalty_sell'?'Update2 penalty: sales allowed':name==='update2_penalty_no_sell'?'Update2 penalty: no sales':name;
    const displayName=name=>`${(data.portfolio_codes||{})[name]?data.portfolio_codes[name]+' — ':''}${displayLabel(name)}`;
    const first=data.orders.FSD, seriesNames=Object.keys(first.series), preferred=profile==='Portfolio'?['Current','Update long: gated recourse','Update long: no sales','Update long: gated sales both stages','update3_stochastic_recourse_sell','update3_stochastic_no_sell','update3_stochastic_sell','Baltic_NetSD','curent_update_baltic','update2_penalty_sell','update2_penalty_no_sell','SP500']:[ 'Current','update3_stochastic_recourse_sell','update3_stochastic_no_sell','update3_stochastic_sell','SP500','curent_update_baltic','Baltic_NetSD','update2_penalty_sell','update2_penalty_no_sell'];
    const portfolioNames=seriesNames.filter(x=>(data.series_types||{})[x]==='portfolio');
    const shareNames=seriesNames.filter(x=>['share','fund'].includes((data.series_types||{})[x]));
    const fundNames=shareNames.filter(x=>(data.series_types||{})[x]==='fund');
    const benchmarkPool=profile==='Portfolio'?seriesNames:portfolioNames;
    const benchmarks=[...preferred.filter(x=>benchmarkPool.includes(x)),...benchmarkPool.filter(x=>!preferred.includes(x))];
    const otherShares=shareNames.filter(x=>x!==target);
    const defaultSelected=new Set(preferred.filter(x=>seriesNames.includes(x)).slice(0,3));
    const defaultComparators=new Set(['Current','Update long: gated recourse','Update long: no sales','Update long: gated sales both stages','Baltic_NetSD','curent_update_baltic','update2_penalty_sell','update2_penalty_no_sell','update3_funds_sell','update3_funds_no_sell','update3_stochastic_recourse_sell','update3_stochastic_no_sell','update3_stochastic_sell'].filter(x=>benchmarks.includes(x)));
    box.innerHTML = `${profile==='Portfolio'?`<p class="dom-exact-note">Same portfolio codes and ${data.sample?.observations||''} historical observations as the portfolio-only dominance matrices. FSD is an exact right-continuous empirical step function. Row A dominates column B when F(A) ≤ F(B) everywhere, with strict inequality somewhere; other selected curves may still cross. In the lower panels, B minus A is then nonnegative.</p><div class="dom-matrix-pair"><label>Matrix row (candidate dominator)<select class="dom-pair-row">${portfolioNames.filter(x=>data.portfolio_codes?.[x]).map(x=>`<option value="${x}"${x==='update3_stochastic_no_sell'?' selected':''}>${displayName(x)}</option>`).join('')}</select></label><label>Matrix column<select class="dom-pair-column">${portfolioNames.filter(x=>data.portfolio_codes?.[x]).map(x=>`<option value="${x}"${x==='Baltic_NetSD'?' selected':''}>${displayName(x)}</option>`).join('')}</select></label><button type="button" class="dom-pair-check">Show this matrix pair only</button></div><p class="dom-pair-result" role="status"></p>`:''}<div class="dominance-controls">
      <label>Component<select class="dom-order"><option>FSD</option><option>SSD</option><option>TSD</option></select></label>
      ${profile==='Portfolio'?`<label>Comparison base<select class="dom-benchmark">${benchmarks.map(x=>`<option value="${x}"${x===target?' selected':''}>${displayName(x)}</option>`).join('')}</select></label>`:
      `<label class="dominance-compact-wrap">Comparison portfolios
        <select class="dom-comparators dominance-multiselect dominance-compact-select" multiple size="5">${benchmarks.map(x=>`<option value="${x}"${defaultComparators.has(x)?' selected':''}>${displayName(x)}</option>`).join('')}</select>
        <small>Ctrl/Cmd selects several.</small></label>
       <label class="dominance-compact-wrap">Other shares
        <select class="dom-share-comparators dominance-multiselect dominance-compact-select" multiple size="5">${otherShares.map(x=>`<option value="${x}">${x}</option>`).join('')}</select>
        <small>Optional share comparisons.</small></label>`}
      ${profile==='Portfolio'?`<label class="dominance-multiselect-wrap">Displayed portfolios and shares
        <select class="dominance-multiselect" multiple size="10">
          <optgroup label="Portfolios">${portfolioNames.map(x=>`<option value="${x}"${defaultSelected.has(x)?' selected':''}>${displayName(x)}</option>`).join('')}</optgroup>
          <optgroup label="Shares">${shareNames.filter(x=>!fundNames.includes(x)).map(x=>`<option value="${x}">${x}</option>`).join('')}</optgroup>
          <optgroup label="Funds">${fundNames.map(x=>`<option value="${x}">${x}</option>`).join('')}</optgroup>
        </select><small>Use Ctrl (Windows) or Cmd (Mac) to select several entries.</small></label>`:''}
      <label>X position: <output class="dom-xout">50.0%</output><input class="dom-xpos" type="range" min="0" max="1000" value="500" step="1"></label>
      <label>Horizontal magnification: <output class="dom-hout">8x</output><input class="dom-hzoom" type="range" min="1" max="100" value="8" step="1"></label>
      <button class="dom-save" type="button">Save high-resolution PNG</button>
    </div><canvas class="dominance-canvas"></canvas><p class="dominance-status">Move the x-position slider, click a left-hand graph, or use the mouse wheel over it. The right-hand panels magnify the selected interval.</p>`;
    const canvas=box.querySelector('canvas'), order=box.querySelector('.dom-order'), benchmark=box.querySelector('.dom-benchmark'), comparators=box.querySelector('.dom-comparators'), shareComparators=box.querySelector('.dom-share-comparators'), multi=profile==='Portfolio'?box.querySelector('.dominance-multiselect'):null, xpos=box.querySelector('.dom-xpos'), hz=box.querySelector('.dom-hzoom'), status=box.querySelector('.dominance-status');
    let centre=.5, hit=[];
    const upperBound=(a,x)=>{let l=0,r=a.length;while(l<r){const m=(l+r)>>1;if(a[m]<=x)l=m+1;else r=m;}return l;};
    function render() {
      let d=data.orders[order.value]; const selected=multi?[...multi.selectedOptions].map(o=>o.value):[];
      const selectedComparators=[...(comparators?[...comparators.selectedOptions].map(o=>o.value):[]),...(shareComparators?[...shareComparators.selectedOptions].map(o=>o.value):[])];
      const bench=profile==='Portfolio'?benchmark.value:(selectedComparators[0]||'');
      // A share profile always compares that concrete share with the selected
      // portfolio.  The portfolio explorer instead uses the selected benchmark
      // as its base and may compare it with several selected entities.
      const baseName=profile==='Portfolio'?bench:target;
      const names=(profile==='Portfolio'?[baseName,...selected]:[target,...selectedComparators]).filter((k,i,a)=>d.series[k]&&a.indexOf(k)===i);
      if(order.value==='FSD'&&data.sorted_returns&&names.every(k=>data.sorted_returns[k])){
        const support=[...new Set(names.flatMap(k=>data.sorted_returns[k]))].sort((a,b)=>a-b),padding=Math.max((support.at(-1)-support[0])*.01,1e-8);
        const exactX=[support[0]-padding,...support,support.at(-1)+padding];
        d={x:exactX,series:Object.fromEntries(names.map(k=>{const a=data.sorted_returns[k];return[k,exactX.map(v=>upperBound(a,v)/a.length)];}))};
      } else if(box.dataset.source&&data.sorted_returns&&names.every(k=>data.sorted_returns[k])) {
        const low=Math.min(...names.map(k=>data.sorted_returns[k][0])),high=Math.max(...names.map(k=>data.sorted_returns[k].at(-1))),padding=Math.max((high-low)*.01,1e-8);
        const indices=d.x.map((v,i)=>i).filter(i=>d.x[i]>=low-padding&&d.x[i]<=high+padding);
        if(indices.length>2)d={x:indices.map(i=>d.x[i]),series:Object.fromEntries(names.map(k=>[k,indices.map(i=>d.series[k][i])]))};
      }
      const x=d.x,n=x.length;
      const rect=canvas.getBoundingClientRect(), ratio=Math.min(Math.max(window.devicePixelRatio||1,2),3);
      canvas.width=Math.max(900,Math.round(rect.width*ratio)); canvas.height=Math.round(rect.height*ratio);
      const ctx=canvas.getContext('2d'); ctx.setTransform(ratio,0,0,ratio,0,0); const W=canvas.width/ratio,H=canvas.height/ratio;
      ctx.clearRect(0,0,W,H); ctx.font='12px system-ui';
      const L=67,R=18,T=Math.max(128,48+Math.ceil(names.length/3)*23),rowGap=64,colGap=48,leftW=(W-L-R-colGap)*.64,rightW=(W-L-R-colGap)*.36,panelH=(H-T-rowGap-48)/2;
      const main={l:L,r:L+leftW,t:T,b:T+panelH}, zoom={l:L+leftW+colGap,r:W-R,t:T,b:T+panelH};
      const diff={l:L,r:L+leftW,t:T+panelH+rowGap,b:T+2*panelH+rowGap}, diffZoom={l:L+leftW+colGap,r:W-R,t:T+panelH+rowGap,b:T+2*panelH+rowGap}; hit=[main,diff];
      const mid=Math.round(centre*(n-1)), count=Math.max(8,Math.round(n/Number(hz.value))), lo=Math.max(0,Math.min(n-count,mid-Math.floor(count/2))), hi=Math.min(n-1,lo+count-1);
      const comparisonNames=profile==='Portfolio'?names.filter(k=>k!==baseName):selectedComparators.filter(k=>d.series[k]);
      if(!comparisonNames.length){status.textContent='Select at least one portfolio or share in addition to the comparison base.';return;}
      const differences=Object.fromEntries(comparisonNames.map(k=>[k,d.series[baseName].map((v,i)=>v-d.series[k][i])]));
      const focus=profile==='Portfolio'?comparisonNames[0]:bench, difference=differences[focus];
      function yrange(i0,i1,keys=names) { let mn=Infinity,mx=-Infinity; keys.forEach(k=>{for(let i=i0;i<=i1;i++){const v=d.series[k][i];if(v<mn)mn=v;if(v>mx)mx=v;}}); if(mx===mn){mx+=1;mn-=1} return [mn,mx]; }
      function arrayRange(a,i0,i1){let mn=Infinity,mx=-Infinity;for(let i=i0;i<=i1;i++){if(a[i]<mn)mn=a[i];if(a[i]>mx)mx=a[i];}if(mx===mn){mx+=1;mn-=1}return[mn,mx];}
      function differenceRange(i0,i1){let mn=Infinity,mx=-Infinity;comparisonNames.forEach(k=>{const r=arrayRange(differences[k],i0,i1);mn=Math.min(mn,r[0]);mx=Math.max(mx,r[1]);});if(mx===mn){mx+=1;mn-=1}return[mn,mx];}
      function axes(p,x0,x1,y0,y1,label) { ctx.strokeStyle='#9aabb5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.l,p.t);ctx.lineTo(p.l,p.b);ctx.lineTo(p.r,p.b);ctx.stroke();ctx.fillStyle='#263d4b';ctx.fillText(label,p.l,p.t-9); for(let j=0;j<=6;j++){const xx=p.l+(p.r-p.l)*j/6,xv=x0+(x1-x0)*j/6;ctx.fillText(xv.toFixed(5),xx-22,p.b+17);} for(let j=0;j<=5;j++){const yy=p.b-(p.b-p.t)*j/5,yv=y0+(y1-y0)*j/5;ctx.fillText(yv.toExponential(2),Math.max(1,p.l-62),yy+4);} if(x0<=0&&x1>=0){const zx=p.l+(0-x0)/(x1-x0)*(p.r-p.l);ctx.strokeStyle='#17212b';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(zx,p.t);ctx.lineTo(zx,p.b);ctx.stroke();ctx.setLineDash([]);} if(y0<=0&&y1>=0){const zy=p.b-(0-y0)/(y1-y0)*(p.b-p.t);ctx.strokeStyle='#17212b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.l,zy);ctx.lineTo(p.r,zy);ctx.stroke();ctx.fillStyle='#17212b';ctx.font='bold 13px system-ui';ctx.fillText('0',p.l-15,zy+4);ctx.font='12px system-ui';} }
      function seriesStyle(k,ki){
        if(window.ChartEntityStyles){const s=ChartEntityStyles.style(k);return{colour:s.color,dash:s.canvasDash,width:k===baseName?3.6:2.2,alpha:1}}
        if(k===baseName)return{colour:profile==='Portfolio'?'#111111':'#c2185b',dash:[],width:3.6,alpha:1};
        if(k==='Current')return{colour:'#009e73',dash:[12,5],width:3.0,alpha:1};
        if(k==='Baltic_NetSD')return{colour:'#0072b2',dash:[2,4],width:3.0,alpha:1};
        if(k==='curent_update_baltic')return{colour:'#d55e00',dash:[10,4,2,4],width:3.0,alpha:1};
        if(k===bench)return{colour:'#6a3d9a',dash:[14,5],width:3.0,alpha:1};
        return{colour:palette[ki%palette.length],dash:linePatterns[ki%linePatterns.length],width:1.6,alpha:.62};
      }
      function plot(p,i0,i1,y0,y1) { names.forEach((k,ki)=>{const style=seriesStyle(k,ki);ctx.strokeStyle=style.colour;ctx.setLineDash(style.dash);ctx.globalAlpha=style.alpha;ctx.lineWidth=style.width;ctx.beginPath();for(let i=i0;i<=i1;i++){const px=p.l+(x[i]-x[i0])/(x[i1]-x[i0]||1)*(p.r-p.l),py=p.b-(d.series[k][i]-y0)/(y1-y0||1)*(p.b-p.t);if(i===i0)ctx.moveTo(px,py);else {if(order.value==='FSD')ctx.lineTo(px,p.b-(d.series[k][i-1]-y0)/(y1-y0||1)*(p.b-p.t));ctx.lineTo(px,py);}}ctx.stroke();});ctx.globalAlpha=1;ctx.setLineDash([]); }
      function plotDifference(p,i0,i1,y0,y1){comparisonNames.forEach(k=>{const a=differences[k],style=seriesStyle(k,names.indexOf(k));ctx.strokeStyle=style.colour;ctx.setLineDash(style.dash);ctx.lineWidth=k===bench?3.4:(profile==='Portfolio'?1.7:2.8);ctx.globalAlpha=k===bench?1:(profile==='Portfolio'?.68:1);ctx.beginPath();for(let i=i0;i<=i1;i++){const px=p.l+(x[i]-x[i0])/(x[i1]-x[i0]||1)*(p.r-p.l),py=p.b-(a[i]-y0)/(y1-y0||1)*(p.b-p.t);if(i===i0)ctx.moveTo(px,py);else {if(order.value==='FSD')ctx.lineTo(px,p.b-(a[i-1]-y0)/(y1-y0||1)*(p.b-p.t));ctx.lineTo(px,py);}}ctx.stroke();});ctx.globalAlpha=1;ctx.setLineDash([]);}
      const ym=yrange(0,n-1); axes(main,x[0],x[n-1],ym[0],ym[1],`${displayName(baseName)}: ${order.value} components - scroll or click to move`); plot(main,0,n-1,ym[0],ym[1]);
      const sx0=main.l+(x[lo]-x[0])/(x[n-1]-x[0])*(main.r-main.l), sx1=main.l+(x[hi]-x[0])/(x[n-1]-x[0])*(main.r-main.l);ctx.strokeStyle='#d7191c';ctx.lineWidth=2;ctx.strokeRect(sx0,main.t,Math.max(2,sx1-sx0),main.b-main.t);
      let yz=yrange(lo,hi); axes(zoom,x[lo],x[hi],yz[0],yz[1],`Selected component interval (${hz.value}x horizontal)`); plot(zoom,lo,hi,yz[0],yz[1]);
      let yd=differenceRange(0,n-1);axes(diff,x[0],x[n-1],yd[0],yd[1],profile==='Portfolio'?`${displayName(baseName)} minus selected portfolios and shares`:`${target} minus selected portfolios and shares`);plotDifference(diff,0,n-1,yd[0],yd[1]);ctx.strokeStyle='#d7191c';ctx.lineWidth=2;ctx.strokeRect(sx0,diff.t,Math.max(2,sx1-sx0),diff.b-diff.t);
      let ydz=differenceRange(lo,hi);axes(diffZoom,x[lo],x[hi],ydz[0],ydz[1],`Selected difference interval (${hz.value}x horizontal)`);plotDifference(diffZoom,lo,hi,ydz[0],ydz[1]);
      const legend=names; legend.forEach((k,j)=>{const style=seriesStyle(k,names.indexOf(k)),lx=L+(j%3)*Math.max(190,(W-L-R)/3),ly=20+Math.floor(j/3)*20;ctx.strokeStyle=style.colour;ctx.setLineDash(style.dash);ctx.lineWidth=style.width;ctx.beginPath();ctx.moveTo(lx,ly);ctx.lineTo(lx+24,ly);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#263d4b';ctx.fillText(displayName(k),lx+31,ly+4);});
      const values=names.map(k=>`${displayName(k)}=${d.series[k][mid].toExponential(5)}`).join(' | '); status.textContent=`x=${x[mid].toFixed(6)}; selected interval [${x[lo].toFixed(6)}, ${x[hi].toFixed(6)}]; ${displayName(baseName)}-${displayName(focus)}=${difference[mid].toExponential(5)} | ${values}`;
      xpos.value=Math.round(centre*1000);box.querySelector('.dom-xout').value=`${(100*centre).toFixed(1)}%`;box.querySelector('.dom-hout').value=`${hz.value}x`;
    }
    [order,benchmark,comparators,shareComparators,hz,multi].filter(Boolean).forEach(el=>el.addEventListener('input',render));xpos.addEventListener('input',()=>{centre=Number(xpos.value)/1000;render();});
    if(profile==='Portfolio')box.querySelector('.dom-pair-check').addEventListener('click',()=>{
      const row=box.querySelector('.dom-pair-row').value,column=box.querySelector('.dom-pair-column').value;
      benchmark.value=column;[...multi.options].forEach(o=>o.selected=o.value===row);order.value='FSD';centre=.5;render();
      const a=(data.fsd_pair_audit||[]).find(a=>a.row===row&&a.column===column);
      box.querySelector('.dom-pair-result').textContent=a?`${displayName(row)} ${a.dominates?'FSD dominates':'does not FSD dominate'} ${displayName(column)}. Exact F(row) − F(column): minimum ${a.minimum.toFixed(8)}, maximum ${a.maximum.toFixed(8)} over the entire empirical support.`:'Pair audit unavailable.';
    });
    canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;const p=hit.find(q=>px>=q.l&&px<=q.r&&py>=q.t&&py<=q.b);if(p){centre=Math.max(0,Math.min(1,(px-p.l)/(p.r-p.l)));render();}});
    canvas.addEventListener('wheel',e=>{const r=canvas.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;if(hit.some(q=>px>=q.l&&px<=q.r&&py>=q.t&&py<=q.b)){e.preventDefault();centre=Math.max(0,Math.min(1,centre+Math.sign(e.deltaY)*.015));render();}},{passive:false});
    box.querySelector('.dom-save').addEventListener('click',()=>{const a=document.createElement('a');a.download=`${profile==='Portfolio'?benchmark.value:target}_${order.value}_interactive.png`;a.href=canvas.toDataURL('image/png');a.click();});
    window.addEventListener('resize',render); render(); box.dataset.loaded='yes';
  }).catch(err=>{box.innerHTML=`<p>Interactive graph could not be loaded: ${err.message}</p>`;box.dataset.loaded='';});
}
document.querySelectorAll('details.dominance-components').forEach(function(d) { d.addEventListener('toggle',function(){if(d.open){const box=d.querySelector('.dominance-explorer');if(box)initialiseDominanceExplorer(box);}}); });

function initialiseFrontierExplorer(box) {
  if (!isExplorerVisible(box) || box.dataset.loaded) return;
  box.dataset.loaded='loading';
  fetch(comparisonDataUrl(box.dataset.source||'interactive/frontiers.json')+'?v='+reportVersion).then(r=>{if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();}).then(data=>{
    const models=Object.keys(data.models), first=data.models[models[0]], names=first.portfolios.map(p=>p.name);
    const portfolioNames=first.portfolios.filter(p=>p.type==='portfolio'&&p.name!=='Current').map(p=>p.name), sharePoints=first.portfolios.filter(p=>['share','fund'].includes(p.type)), shareNames=sharePoints.map(p=>p.name), fundNames=sharePoints.filter(p=>p.type==='fund').map(p=>p.name), heldShares=new Set(sharePoints.filter(p=>p.held).map(p=>p.name));
    const preferred=['update3_funds_sell','update3_funds_no_sell','update3_stochastic_recourse_sell','update3_stochastic_no_sell','update3_stochastic_sell','Baltic_NetSD','curent_update_baltic','update2_penalty_sell','update2_penalty_no_sell','NetSD_full','NetSD_training'];
    box.innerHTML=`<div class="frontier-controls">
      <label class="frontier-multiselect-wrap">Compare Current with portfolios and shares
        <select class="frontier-multiselect" multiple size="10">
          <optgroup label="Portfolios">${[...preferred.filter(x=>portfolioNames.includes(x)),...portfolioNames.filter(x=>!preferred.includes(x))].map(x=>`<option value="${x}" ${['Update long: gated recourse','Update long: no sales','Update long: gated sales both stages','Current','Baltic_NetSD','curent_update_baltic','update2_penalty_sell','update2_penalty_no_sell','update3_funds_sell','update3_funds_no_sell','update3_stochastic_recourse_sell','update3_stochastic_no_sell','update3_stochastic_sell'].includes(x)?'selected':''}>${x}</option>`).join('')}</optgroup>
          <optgroup label="Shares currently held">${shareNames.filter(x=>heldShares.has(x)&&!fundNames.includes(x)).map(x=>`<option value="${x}" selected>${x}</option>`).join('')}</optgroup>
          <optgroup label="Other shares">${shareNames.filter(x=>!heldShares.has(x)&&!fundNames.includes(x)).map(x=>`<option value="${x}"${x===box.dataset.highlight?' selected':''}>${x}</option>`).join('')}</optgroup>
          <optgroup label="Funds">${fundNames.map(x=>`<option value="${x}"${(x===box.dataset.highlight||heldShares.has(x))?' selected':''}>${x}</option>`).join('')}</optgroup>
        </select><span class="frontier-select-help">Hold Ctrl (Windows) or Command (Mac) to select several entries.</span>
      </label>
      <label>Horizontal view: <output class="front-xout">100%</output><input class="front-xzoom" type="range" min="20" max="100" value="100" step="1"></label>
      <label>Vertical view: <output class="front-yout">100%</output><input class="front-yzoom" type="range" min="20" max="100" value="100" step="1"></label>
      <button class="front-reset" type="button">Reset view</button><button class="front-save" type="button">Save high-resolution PNG</button>
    </div><div class="frontier-canvas-grid">
      <div class="frontier-panel"><label>Left frontier model<select class="front-model-left">${models.map(x=>`<option${x==='Markowitz'?' selected':''}>${x}</option>`).join('')}</select></label><canvas class="frontier-canvas"></canvas></div>
      <div class="frontier-panel"><label>Right frontier model<select class="front-model-right">${models.map(x=>`<option${x==='NetSD'?' selected':''}>${x}</option>`).join('')}</select></label><canvas class="frontier-canvas"></canvas></div>
    </div><p class="frontier-status"></p>
    <details class="frontier-dividend-copy" open><summary><strong>Mean return and five-year average dividend yield versus all portfolios</strong></summary><div class="dividend-explorer" data-source="${box.dataset.source?'interactive/dominance/LongDividends.json':''}" data-highlight="${box.dataset.highlight||''}" data-static="figures/return_dividend_all_portfolios.png"></div><p>The horizontal axis is realised mean one-period return. The vertical axis is the five-year mean annual cash dividend divided by the dated snapshot price; see the data scope below. Other eligible shares are transparent background points; portfolios are labelled. This is historical and is not a dividend forecast.</p></details>`;
    initialiseDividendExplorer(box.querySelector('.dividend-explorer'));
    const canvases=[...box.querySelectorAll('canvas')], leftModel=box.querySelector('.front-model-left'), rightModel=box.querySelector('.front-model-right'), compareSelect=box.querySelector('.frontier-multiselect'), xzoom=box.querySelector('.front-xzoom'), yzoom=box.querySelector('.front-yzoom'), status=box.querySelector('.frontier-status');
    function draw(canvas,modelValue){
      const d=data.models[modelValue], displayPoint=p=>modelValue==='NetSD'?{...p,risk:1-p.risk}:p, frontier=d.frontier.map(displayPoint), points=d.portfolios.map(displayPoint);
      const ratio=Math.min(Math.max(window.devicePixelRatio||1,2),3), rect=canvas.getBoundingClientRect();
      canvas.width=Math.max(900,Math.round(rect.width*ratio));canvas.height=Math.round(rect.height*ratio);
      const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);const W=canvas.width/ratio,H=canvas.height/ratio,L=82,R=28,T=45,B=68;
      ctx.clearRect(0,0,W,H);ctx.font='12px system-ui';
      const risks=[...frontier.map(p=>p.risk),...points.map(p=>p.risk)], means=[...frontier.map(p=>p.mean),...points.map(p=>p.mean)];
      const fullX=modelValue==='NetSD'?[-1,1]:[Math.min(...risks,0),Math.max(...risks)*1.10],fullY=[Math.min(...means,0),Math.max(...means)*1.10];
      const xf=Number(xzoom.value)/100,yf=Number(yzoom.value)/100;
      const x0=fullX[0],x1=x0+(fullX[1]-x0)*xf,y0=fullY[0],y1=y0+(fullY[1]-y0)*yf;
      const sx=x=>L+(x-x0)/(x1-x0||1)*(W-L-R), sy=y=>H-B-(y-y0)/(y1-y0||1)*(H-T-B);
      ctx.strokeStyle='#9aabb5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(L,T);ctx.lineTo(L,H-B);ctx.lineTo(W-R,H-B);ctx.stroke();
      if(modelValue==='NetSD'&&x0<=0&&x1>=0){ctx.strokeStyle='#8996a0';ctx.beginPath();ctx.moveTo(sx(0),T);ctx.lineTo(sx(0),H-B);ctx.stroke();}
      for(let j=0;j<=6;j++){const v=x0+(x1-x0)*j/6,px=sx(v);ctx.fillStyle='#344c5a';ctx.fillText(v.toFixed(5),px-22,H-B+20);}
      for(let j=0;j<=6;j++){const v=y0+(y1-y0)*j/6,py=sy(v);ctx.fillStyle='#344c5a';ctx.fillText(v.toFixed(5),8,py+4);}
      ctx.font='bold 13px system-ui';ctx.fillStyle='#173246';ctx.fillText(modelValue==='NetSD'?'netSD (higher is better)':d.risk_label,L,H-18);ctx.save();ctx.translate(18,(T+H-B)/2);ctx.rotate(-Math.PI/2);ctx.fillText('Mean daily return',0,0);ctx.restore();
      ctx.strokeStyle='#007f8b';ctx.lineWidth=3;ctx.beginPath();frontier.forEach((p,i)=>{const px=sx(p.risk),py=sy(p.mean);if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});ctx.stroke();
      const selected=new Set([...compareSelect.selectedOptions].map(x=>x.value)), labelled=new Set(['Current',...selected,...(box.frontierPinnedNames||[])]);canvas.frontierHitPoints=[];canvas.frontierViewWidth=W;canvas.frontierViewHeight=H;
      points.forEach((p,pi)=>{if(p.risk<x0||p.risk>x1||p.mean<y0||p.mean>y1)return;canvas.frontierHitPoints.push({name:p.name,label:p.label||p.name,x:sx(p.risk),y:sy(p.mean)});const isCurrent=p.name==='Current',isSelected=selected.has(p.name),isShare=p.type==='share';ctx.beginPath();if(isShare&&isSelected){ctx.rect(sx(p.risk)-6,sy(p.mean)-6,12,12);}else{ctx.arc(sx(p.risk),sy(p.mean),isCurrent||isSelected?7:(isShare?3:4),0,2*Math.PI);}ctx.fillStyle=window.ChartEntityStyles?ChartEntityStyles.style(p.name).color:isCurrent?'#d7191c':isSelected?(p.name==='Baltic_NetSD'?'#0072b2':p.name==='curent_update_baltic'?'#009e73':palette[pi%palette.length]):(isShare?'#d5dadd':'#8f9ba2');ctx.fill();ctx.strokeStyle=isSelected?'#17212b':'#fff';ctx.lineWidth=isSelected?1.5:1;ctx.stroke();if(labelled.has(p.name)){ctx.font='bold 12px system-ui';ctx.fillStyle='#17212b';const label=p.label||p.name,tw=ctx.measureText(label).width;ctx.fillText(label,Math.max(2,Math.min(W-tw-4,sx(p.risk)+9)),Math.max(14,sy(p.mean)-7));}});
      ctx.strokeStyle='#007f8b';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(L,T-20);ctx.lineTo(L+28,T-20);ctx.stroke();ctx.fillStyle='#17212b';ctx.font='12px system-ui';ctx.fillText(modelValue==='NetSD'?(frontier.length?'Observed nondominated envelope':'Discrete netSD candidate points'):modelValue==='Robust'?'Empirical mean-CVaR relaxation':'Efficient frontier',L+36,T-16);
      return points.find(p=>p.name==='Current');
    }
    function render(){const left=draw(canvases[0],leftModel.value),right=draw(canvases[1],rightModel.value);status.textContent=`Left ${leftModel.value}: Current ${leftModel.value==='NetSD'?'netSD':'risk'} ${left.risk.toFixed(6)}, mean ${left.mean.toFixed(6)} | Right ${rightModel.value}: Current ${rightModel.value==='NetSD'?'netSD':'risk'} ${right.risk.toFixed(6)}, mean ${right.mean.toFixed(6)}. ${data.models[leftModel.value].note||''} ${data.models[rightModel.value].note||''}`;box.querySelector('.front-xout').value=`${xzoom.value}%`;box.querySelector('.front-yout').value=`${yzoom.value}%`;}
    [leftModel,rightModel,xzoom,yzoom,compareSelect].forEach(x=>x.addEventListener('input',render));
    canvases.forEach(canvas=>canvas.addEventListener('wheel',e=>{e.preventDefault();const control=e.shiftKey?yzoom:xzoom;control.value=Math.max(20,Math.min(100,Number(control.value)+Math.sign(e.deltaY)*4));render();},{passive:false}));
    box.querySelector('.front-reset').addEventListener('click',()=>{xzoom.value=100;yzoom.value=100;render();});
    box.querySelector('.front-save').addEventListener('click',()=>{canvases.forEach((canvas,index)=>{const a=document.createElement('a');a.download=`${index?'right':'left'}_${index?rightModel.value:leftModel.value}_interactive_frontier.png`;a.href=canvas.toDataURL('image/png');a.click();});});
    canvases.forEach(canvas=>window.FrontierView?.attach(canvas.closest('.frontier-panel'),render));
    installFrontierPointLabels(box,canvases,render);window.addEventListener('resize',render);render();box.dataset.loaded='yes';
  }).catch(err=>{box.innerHTML=`<p>Interactive frontier could not be loaded: ${err.message}</p>`;box.dataset.loaded='';});
}
document.querySelectorAll('details.frontier-components').forEach(function(d){d.addEventListener('toggle',function(){if(d.open){const box=d.querySelector('.frontier-explorer');if(box)initialiseFrontierExplorer(box);}});if(d.open){const box=d.querySelector('.frontier-explorer');if(box)initialiseFrontierExplorer(box);}});

function initialiseCumulativeExplorer(box) {
  if (!isExplorerVisible(box) || box.dataset.loaded) return;
  box.dataset.loaded='loading';
  fetch(comparisonDataUrl('interactive/cumulative_drawdown.json')+'?v='+reportVersion).then(r=>{if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();}).then(data=>{
    const names=Object.keys(data.series), types=data.series_types||{};
    const portfolios=names.filter(x=>types[x]==='portfolio'), shares=names.filter(x=>types[x]==='share'),funds=names.filter(x=>types[x]==='fund');
    const preferred=['Current','Baltic_NetSD','curent_update_baltic','update2_penalty_sell','update2_penalty_no_sell','SP500'];
    const orderedPortfolios=[...preferred.filter(x=>portfolios.includes(x)),...portfolios.filter(x=>!preferred.includes(x))];
    const defaults=new Set(['Current','Baltic_NetSD','curent_update_baltic','update2_penalty_sell','update2_penalty_no_sell','update3_funds_sell','update3_funds_no_sell','update3_stochastic_recourse_sell','update3_stochastic_no_sell','update3_stochastic_sell']);
    box.innerHTML=`<div class="cumulative-controls">
      <label class="cumulative-multiselect-wrap">Displayed portfolios, benchmark and shares
        <select class="cumulative-multiselect" multiple size="10">
          <optgroup label="Portfolios and benchmark">${orderedPortfolios.map(x=>`<option value="${x}"${defaults.has(x)?' selected':''}>${x}</option>`).join('')}</optgroup>
          <optgroup label="Individual shares">${shares.map(x=>`<option value="${x}">${x}</option>`).join('')}</optgroup>
          <optgroup label="Funds">${funds.map(x=>`<option value="${x}">${x}</option>`).join('')}</optgroup>
        </select><small>Use Ctrl (Windows) or Cmd (Mac) to select several entries.</small>
      </label><button class="cum-reset" type="button">Reset selection</button><button class="cum-save" type="button">Save high-resolution PNG</button>
    </div><canvas class="cumulative-canvas"></canvas><p class="cumulative-status"></p>`;
    const select=box.querySelector('.cumulative-multiselect'), canvas=box.querySelector('canvas'), status=box.querySelector('.cumulative-status');
    function styleFor(name,index){
      if(window.ChartEntityStyles){const s=ChartEntityStyles.style(name);return{colour:s.color,dash:s.canvasDash,width:2.4}}
      if(name==='Current')return{colour:'#d7191c',dash:[],width:3.4};
      if(name==='Baltic_NetSD')return{colour:'#0072b2',dash:[10,4],width:3};
      if(name==='curent_update_baltic')return{colour:'#009e73',dash:[2,4],width:3};
      if(name==='SP500')return{colour:'#7b3294',dash:[12,4,2,4],width:2.8};
      return{colour:palette[index%palette.length],dash:linePatterns[index%linePatterns.length],width:2};
    }
    function render(){
      const selected=[...select.selectedOptions].map(o=>o.value);
      if(!selected.length){status.textContent='Select at least one portfolio or share.';return;}
      const ratio=Math.min(Math.max(window.devicePixelRatio||1,2),3), rect=canvas.getBoundingClientRect();
      canvas.width=Math.max(900,Math.round(rect.width*ratio));canvas.height=Math.round(rect.height*ratio);
      const ctx=canvas.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);const W=canvas.width/ratio,H=canvas.height/ratio;
      ctx.clearRect(0,0,W,H);ctx.font='12px system-ui';
      const L=72,R=24,T=Math.max(58,28+Math.ceil(selected.length/4)*19),B=48,G=56,panelH=(H-T-B-G)/2;
      const upper={l:L,r:W-R,t:T,b:T+panelH},lower={l:L,r:W-R,t:T+panelH+G,b:H-B};
      const n=data.dates.length, dates=data.dates.map(x=>new Date(x+'T00:00:00'));
      function range(key){let mn=Infinity,mx=-Infinity;selected.forEach(name=>data.series[name][key].forEach(v=>{mn=Math.min(mn,v);mx=Math.max(mx,v);}));if(mx===mn){mx+=1;mn-=1}const pad=(mx-mn)*.06;return[mn-pad,mx+pad];}
      function axes(p,yr,label,showDates){ctx.strokeStyle='#9aabb5';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.l,p.t);ctx.lineTo(p.l,p.b);ctx.lineTo(p.r,p.b);ctx.stroke();ctx.fillStyle='#263d4b';ctx.font='bold 12px system-ui';ctx.fillText(label,p.l,p.t-9);ctx.font='12px system-ui';for(let j=0;j<=5;j++){const v=yr[0]+(yr[1]-yr[0])*j/5,y=p.b-(v-yr[0])/(yr[1]-yr[0])*(p.b-p.t);ctx.fillText(v.toFixed(label.startsWith('Drawdown')?2:3),5,y+4);ctx.strokeStyle='#e1e8eb';ctx.beginPath();ctx.moveTo(p.l,y);ctx.lineTo(p.r,y);ctx.stroke();}if(showDates){for(let j=0;j<=6;j++){const i=Math.round((n-1)*j/6),x=p.l+(p.r-p.l)*j/6;ctx.fillStyle='#344c5a';ctx.fillText(data.dates[i].slice(0,7),x-23,p.b+18);}}}
      function plot(p,key,yr){selected.forEach((name,index)=>{const values=data.series[name][key],s=styleFor(name,index);ctx.strokeStyle=s.colour;ctx.setLineDash(s.dash);ctx.lineWidth=s.width;ctx.beginPath();values.forEach((v,i)=>{const x=p.l+(p.r-p.l)*i/(n-1),y=p.b-(v-yr[0])/(yr[1]-yr[0])*(p.b-p.t);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();});ctx.setLineDash([]);}
      const wealthRange=range('cumulative'),drawRange=range('drawdown');axes(upper,wealthRange,'Cumulative value of 1 monetary unit',false);plot(upper,'cumulative',wealthRange);axes(lower,drawRange,'Drawdown from previous peak',true);plot(lower,'drawdown',drawRange);
      selected.forEach((name,j)=>{const s=styleFor(name,j),x=L+(j%4)*Math.max(150,(W-L-R)/4),y=18+Math.floor(j/4)*19;ctx.strokeStyle=s.colour;ctx.setLineDash(s.dash);ctx.lineWidth=s.width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+24,y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#263d4b';ctx.font='12px system-ui';ctx.fillText(name,x+30,y+4);});
      status.textContent=selected.map(name=>{const s=data.series[name],last=s.cumulative.length-1;return`${name}: final value ${s.cumulative[last].toFixed(3)}, maximum drawdown ${(100*Math.min(...s.drawdown)).toFixed(2)}%`;}).join(' | ');
    }
    select.addEventListener('input',render);
    box.querySelector('.cum-reset').addEventListener('click',()=>{[...select.options].forEach(o=>o.selected=defaults.has(o.value));render();});
    box.querySelector('.cum-save').addEventListener('click',()=>{const a=document.createElement('a');a.download='interactive_cumulative_value_drawdowns.png';a.href=canvas.toDataURL('image/png');a.click();});
    window.addEventListener('resize',render);render();box.dataset.loaded='yes';
  }).catch(err=>{box.innerHTML=`<p>Interactive graph could not be loaded: ${err.message}</p>`;box.dataset.loaded='';});
}
document.querySelectorAll('details.cumulative-components').forEach(function(d){d.addEventListener('toggle',function(){if(d.open){const box=d.querySelector('.cumulative-explorer');if(box)initialiseCumulativeExplorer(box);}});if(d.open){const box=d.querySelector('.cumulative-explorer');if(box)initialiseCumulativeExplorer(box);}});
document.querySelectorAll('details.report-section').forEach(function(section){section.addEventListener('toggle',function(){if(!section.open)return;section.querySelectorAll('details.dominance-components[open] .dominance-explorer').forEach(initialiseDominanceExplorer);section.querySelectorAll('details.frontier-components[open] .frontier-explorer').forEach(initialiseFrontierExplorer);section.querySelectorAll('details.cumulative-components[open] .cumulative-explorer').forEach(initialiseCumulativeExplorer);});});
// Independent label selection for each asset's pair of frontier charts.
function installFrontierPointLabels(box, canvases, render) {
  const pinned = new Set();
  box.frontierPinnedNames = pinned;
  const controls = box.querySelector('.frontier-controls');
  const clear = document.createElement('button');
  clear.type = 'button'; clear.textContent = 'Clear pinned labels';
  controls.append(clear);
  const note = document.createElement('p');
  note.textContent = 'Click a point to pin its name on both charts. Click it again to unpin. Labels remain when changing models or zooming.';
  controls.after(note);
  const output = document.createElement('p');
  output.className = 'frontier-pinned-labels';
  output.setAttribute('aria-live', 'polite'); note.after(output);
  function nearest(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * canvas.frontierViewWidth / rect.width;
    const y = (event.clientY - rect.top) * canvas.frontierViewHeight / rect.height;
    return (canvas.frontierHitPoints || []).map(p => ({...p, distance: Math.hypot(x-p.x, y-p.y)}))
      .filter(p => p.distance <= 12).sort((a,b) => a.distance-b.distance)[0];
  }
  function announce() { output.textContent = pinned.size ? 'Pinned: ' + [...pinned].join('; ') : 'No pinned labels.'; }
  canvases.forEach(canvas => {
    canvas.addEventListener('mousemove', event => {
      const p = nearest(canvas, event);
      canvas.style.cursor = p ? 'pointer' : 'default';
      canvas.title = p ? p.label : '';
    });
    canvas.addEventListener('click', event => {
      const p = nearest(canvas, event); if (!p) return;
      if (pinned.has(p.name)) pinned.delete(p.name); else pinned.add(p.name);
      announce(); render();
    });
  });
  clear.addEventListener('click', () => { pinned.clear(); announce(); render(); });
  announce();
}

let dividendScatterData;
const dividendScatterVariants={};
function initialiseDividendExplorer(box) {
  if(!box||box.dataset.loaded)return;
  box.dataset.loaded='loading';
  const source=box.dataset.source==='interactive/dominance/LongDividends.json'?'profile-return-dividend.json':box.dataset.source||'interactive/return_dividend.json';
  if(!dividendScatterVariants[source])dividendScatterVariants[source]=fetch(source+'?v='+reportVersion).then(r=>{if(!r.ok)throw Error(`HTTP ${r.status}`);return r.json();});
  dividendScatterVariants[source].then(data=>{
    const highlight=box.dataset.highlight||'', points=data.points.filter(p=>Number.isFinite(p.mean)&&Number.isFinite(p.yield_percent));
    const unavailable=[...(data.missing||[]),...data.points.filter(p=>!Number.isFinite(p.mean)||!Number.isFinite(p.yield_percent))];if(!points.length){box.dataset.loaded='';box.textContent='Return/dividend coordinates unavailable: no complete dividend histories.';return;}
    const ns='http://www.w3.org/2000/svg';
    const make=(tag,attrs={},parent=null,text=null)=>{const e=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));if(text!==null)e.textContent=text;if(parent)parent.appendChild(e);return e;};
    box.innerHTML='<div class="dividend-toolbar"><span>Hover for details · click a point to pin/unpin its name.</span><button type="button" class="dividend-clear">Clear labels</button><button type="button" class="dividend-save">Save SVG</button></div><div class="dividend-plot"></div><div class="dividend-tooltip" role="tooltip" hidden></div><p class="dividend-selection" aria-live="polite"></p>';
    const svg=make('svg',{viewBox:'0 0 1000 520',role:'group','aria-label':'Mean daily return and five-year average dividend yield','font-family':'system-ui, sans-serif','font-size':11},box.querySelector('.dividend-plot'));
    make('title',{},svg,'Mean return and five-year average dividend yield versus all portfolios');
    make('rect',{x:0,y:0,width:1000,height:520,fill:'white'},svg);
    const L=78,R=975,T=45,B=452;
    let xmin=Math.min(0,...points.map(p=>p.mean)), xmax=Math.max(0,...points.map(p=>p.mean));
    const xp=Math.max((xmax-xmin)*.09,.0001);xmin-=xp;xmax+=xp;
    const ymax=Math.max(1,...points.map(p=>p.yield_percent))*1.12,ymin=-ymax*.035;
    const sx=x=>L+(x-xmin)/(xmax-xmin)*(R-L),sy=y=>B-(y-ymin)/(ymax-ymin)*(B-T);
    for(let j=0;j<=6;j++){
      const x=xmin+(xmax-xmin)*j/6, px=sx(x);
      make('line',{x1:px,y1:T,x2:px,y2:B,stroke:'#e6edef'},svg);
      make('text',{x:px,y:B+22,'text-anchor':'middle',fill:'#405968'},svg,x.toFixed(3));
    }
    for(let j=0;j<=5;j++){
      const y=ymax*j/5,py=sy(y);
      make('line',{x1:L,y1:py,x2:R,y2:py,stroke:j===0?'#6d818c':'#e6edef','stroke-width':j===0?1.4:1},svg);
      make('text',{x:L-10,y:py+4,'text-anchor':'end',fill:'#405968'},svg,y.toFixed(1));
    }
    make('path',{d:`M ${L} ${T} V ${B} H ${R}`,fill:'none',stroke:'#8ea3ad'},svg);
    if(xmin<0&&xmax>0)make('line',{x1:sx(0),y1:T,x2:sx(0),y2:B,stroke:'#7d919b','stroke-dasharray':'4 4'},svg);
    make('text',{x:(L+R)/2,y:498,'text-anchor':'middle',fill:'#29485a','font-size':13},svg,'Mean daily return (%)');
    make('text',{x:18,y:(T+B)/2,transform:`rotate(-90 18 ${(T+B)/2})`,'text-anchor':'middle',fill:'#29485a','font-size':13},svg,data.y_label||'Five-year average annual dividend yield (%)');
    const legend=[['#53616a','Shares: circles'],['#53616a','Funds: triangles'],['#53616a','Portfolios: diamonds'],['#53616a','Selected: thicker outline']];
    legend.forEach(([colour,name],i)=>{const x=L+[0,135,460,610][i];if(i===1)make('path',{d:`M ${x} 13 L ${x+5} 22 L ${x-5} 22 Z`,fill:colour},svg);else if(i===2)make('path',{d:`M ${x} 13 L ${x+5} 18 L ${x} 23 L ${x-5} 18 Z`,fill:colour},svg);else make('circle',{cx:x,cy:18,r:4,fill:colour},svg);make('text',{x:x+10,y:22,fill:'#29485a'},svg,name);});
    const pointLayer=make('g',{},svg), labelLayer=make('g',{'class':'dividend-labels','pointer-events':'none'},svg);
    const pinned=new Set(points.filter(p=>p.type==='portfolio'||p.id===highlight).map(p=>p.id));
    const nodes=new Map(), colours=new Map(), tip=box.querySelector('.dividend-tooltip');
    const palette=['#111111','#0072b2','#d55e00','#009e73','#6a3d9a','#b2182b','#008080'];let pi=0;
    points.forEach(p=>{
      const x=sx(p.mean),y=sy(p.yield_percent),colour=window.ChartEntityStyles?ChartEntityStyles.style(p.id).color:(p.id===highlight?'#c2185b':p.type==='portfolio'?palette[pi++%palette.length]:p.type==='fund'?'#d28b00':'#788c97');
      colours.set(p.id,colour);
      const node=make('g',{'class':'dividend-point','data-name':p.id,tabindex:0,role:'button','aria-label':`${p.label}: ${p.name}. Mean return ${p.mean.toFixed(5)}%, dividend yield ${p.yield_percent.toFixed(3)}%. Click to pin or unpin.`,style:'cursor:pointer'},pointLayer);
      make('circle',{cx:x,cy:y,r:9,fill:'transparent'},node);
      const attrs={fill:p.partial_dividends?'white':colour,'fill-opacity':p.id===highlight||p.type==='portfolio'?1:p.type==='fund'?.6:.33,stroke:colour,'stroke-width':p.id===highlight?3:1,'stroke-dasharray':window.ChartEntityStyles?ChartEntityStyles.style(p.id).canvasDash.join(' '):''};
      if(p.type==='portfolio')make('path',{...attrs,d:`M ${x} ${y-6} L ${x+6} ${y} L ${x} ${y+6} L ${x-6} ${y} Z`},node);
      else if(p.type==='fund')make('path',{...attrs,d:`M ${x} ${y-6} L ${x+6} ${y+4} L ${x-6} ${y+4} Z`},node);
      else make('circle',{...attrs,cx:x,cy:y,r:p.id===highlight?6:4.5},node);
      nodes.set(p.id,node);
      const showTip=e=>{
        const label=p.type==='share'?`${p.id} — ${p.name}`:p.name;
        tip.textContent=`${label}\nMean daily return: ${p.mean.toFixed(5)}%\nHistorical cash dividend / value: ${p.yield_percent.toFixed(3)}%${p.partial_dividends?' ? KNOWN COMPONENT ONLY; '+(100*p.dividend_value_coverage).toFixed(1)+'% of invested value has dividend data':''}`;
        tip.hidden=false;
        const rect=box.getBoundingClientRect(),nr=node.getBoundingClientRect();
        const x=(Number.isFinite(e.clientX)?e.clientX:nr.x+nr.width/2)-rect.left;
        const y=(Number.isFinite(e.clientY)?e.clientY:nr.y)-rect.top;
        tip.style.left=Math.max(4,Math.min(x+14,rect.width-tip.offsetWidth-8))+'px';
        tip.style.top=Math.max(4,Math.min(y+14,rect.height-tip.offsetHeight-4))+'px';
      };
      node.addEventListener('pointerenter',showTip);node.addEventListener('pointermove',showTip);
      node.addEventListener('pointerleave',()=>tip.hidden=true);node.addEventListener('focus',showTip);node.addEventListener('blur',()=>tip.hidden=true);
      const toggle=()=>{if(pinned.has(p.id))pinned.delete(p.id);else pinned.add(p.id);renderLabels();};
      node.addEventListener('click',toggle);node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}if(e.key==='Escape')tip.hidden=true;});
    });
    function renderLabels(){
      labelLayer.replaceChildren();const occupied=[];
      points.filter(p=>pinned.has(p.id)).forEach(p=>{
        const x=sx(p.mean),y=sy(p.yield_percent),w=Math.min(225,p.label.length*6.5+6),h=17;
        const offsets=[[10,-12],[10,19],[-w-10,-12],[-w-10,19],[10,-33],[10,40],[-w-10,-33],[-w-10,40]];
        let best=null,score=Infinity;
        offsets.forEach(([dx,dy])=>{const r={x:Math.max(L,Math.min(R-w,x+dx)),y:Math.max(T+13,Math.min(B-4,y+dy)),w,h};const overlap=occupied.reduce((s,o)=>s+(r.x<o.x+o.w&&r.x+r.w>o.x&&r.y-h<o.y&&r.y>o.y-o.h?1:0),0);if(overlap<score){score=overlap;best=r;}});
        occupied.push(best);
        make('line',{x1:x,y1:y,x2:best.x+w/2,y2:best.y-5,stroke:colours.get(p.id),'stroke-dasharray':window.ChartEntityStyles?ChartEntityStyles.style(p.id).canvasDash.join(' '):'','stroke-opacity':.45,'stroke-width':.8},labelLayer);
        make('text',{'class':'dividend-pinned-label','data-name':p.id,x:best.x,y:best.y,fill:colours.get(p.id),'font-size':11,'font-weight':600,stroke:'white','stroke-width':3,'paint-order':'stroke'},labelLayer,p.label);
      });
      nodes.forEach((node,name)=>node.setAttribute('aria-pressed',String(pinned.has(name))));
      box.querySelector('.dividend-selection').textContent=`${pinned.size} names pinned · ${data.observations} observations (${data.sample_start}–${data.sample_end}). Click again to remove a name.`;
    }
    box.querySelector('.dividend-clear').addEventListener('click',()=>{pinned.clear();renderLabels();});
    box.querySelector('.dividend-save').addEventListener('click',()=>{const blob=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='return_dividend_'+(highlight||'all')+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
    if(box.dataset.static){const fallback=document.createElement('details');fallback.className='dividend-static';const summary=document.createElement('summary');summary.textContent='Archived original PNG ? legacy styling';fallback.appendChild(summary);const img=document.createElement('img');img.src=box.dataset.static+(box.dataset.static.includes('?')?'&':'?')+'report='+reportVersion;img.alt='Static mean-return and dividend-yield comparison';fallback.appendChild(img);box.appendChild(fallback);}
    renderLabels();const scope=document.createElement('p');scope.className='dividend-data-scope';scope.textContent=(data.scope||'Retained historical dividend comparison; refer to its dated dataset.')+' '+(unavailable.length?'Not plotted: '+unavailable.map(p=>p.label||p.id).join(', ')+' ? missing return or complete dividend coverage.':'');box.append(scope);box.dataset.loaded='yes';
  }).catch(err=>{box.dataset.loaded='';box.textContent='Interactive return/dividend graph could not be loaded: '+err.message;});
}
const dividendObserver=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){initialiseDividendExplorer(e.target);dividendObserver.unobserve(e.target);}}),{rootMargin:'200px'});
document.querySelectorAll('.dividend-explorer').forEach(box=>dividendObserver.observe(box));

// Forecast links open existing collapsed profiles; search stays local to this table.
document.querySelectorAll('.weekly-forecast-overview').forEach(box=>{
 const search=box.querySelector('.weekly-forecast-search'),kind=box.querySelector('.weekly-forecast-type');
 const rows=[...box.querySelectorAll('.weekly-forecast-summary>tbody>tr')];
 function filter(){let count=0;for(const row of rows){const ok=(!search.value||row.cells[0].textContent.toLowerCase().includes(search.value.toLowerCase()))&&(!kind.value||row.cells[1].textContent.trim()===kind.value);row.hidden=!ok;if(ok)count++;}box.querySelector('.weekly-forecast-count').textContent=`${count} / ${rows.length} shown`;}
 search.addEventListener('input',filter);kind.addEventListener('change',filter);filter();
});
document.querySelectorAll('a.weekly-asset-link').forEach(link=>link.addEventListener('click',event=>{
 const target=document.getElementById(link.hash.slice(1));if(!target)return;event.preventDefault();
 for(let el=target;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
 requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'smooth'}));
}));

/* Report-only HTML fragments avoid Markdown conversion and large hidden DOMs. */
function initialiseReportFragment(box) {
  if(!isExplorerVisible(box)||['yes','loading'].includes(box.dataset.loaded))return;
  box.dataset.loaded='loading';box.textContent='Loading tables and figures…';
  const url=new URL(box.dataset.fragmentSrc,document.baseURI);
  if(url.origin!==location.origin){box.dataset.loaded='no';box.textContent='Invalid report fragment location.';return;}
  fetch(url.href).then(response=>{if(!response.ok)throw new Error(`HTTP ${response.status}`);return response.text();}).then(content=>{
    box.innerHTML=content;box.dataset.loaded='yes';
    box.querySelectorAll('.dominance-explorer').forEach(initialiseDominanceExplorer);
    box.querySelectorAll('.frontier-explorer').forEach(initialiseFrontierExplorer);
    box.querySelectorAll('.dividend-explorer').forEach(initialiseDividendExplorer);
  }).catch(error=>{box.dataset.loaded='no';box.textContent='Tables could not be loaded: '+error.message+'. Close and reopen this section to retry.';});
}
document.addEventListener('toggle',function(event){
  if(event.target.tagName==='DETAILS'&&event.target.open){event.target.querySelectorAll('.native-report-fragment').forEach(initialiseReportFragment);event.target.querySelectorAll('.dominance-explorer').forEach(initialiseDominanceExplorer);event.target.querySelectorAll('.frontier-explorer').forEach(initialiseFrontierExplorer);}
},true);
document.querySelectorAll('.native-report-fragment').forEach(initialiseReportFragment);

// A report cross-reference must reveal its collapsed ancestor sections.
function revealReportAnchor() {
  let id;try{id=decodeURIComponent(location.hash.slice(1));}catch(_){return;}
  if(!id)return;
  const target=document.getElementById(id);if(!target)return;
  for(let node=target;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
  requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
}
window.addEventListener('hashchange',revealReportAnchor);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',revealReportAnchor);else revealReportAnchor();

// The portfolio analysis is a lazy fragment, so initialise when it enters the DOM.
(()=>{
const observer=new IntersectionObserver(entries=>{for(const entry of entries){entry.target._tvNear=entry.isIntersecting;refresh(entry.target);}},{rootMargin:'100px',threshold:0.01});
function visible(card){
 if(card.hidden||!card._tvNear)return false;
 for(let p=card.parentElement;p;p=p.parentElement)if(p.hidden||(p.tagName==='DETAILS'&&!p.open))return false;
 return true;
}
function refresh(card){
 const host=card.querySelector('.portfolio-tv-host');if(!host)return;
 if(!visible(card)){host.querySelectorAll('iframe').forEach(frame=>{if(!card._tvFrame&&(frame.src.includes('advanced-chart')||frame.src.includes('fund-chart.html'))){card._tvFrame=frame;card._tvParent=frame.parentElement;card._tvNext=frame.nextSibling;}frame.remove();});return;}
 if(card._tvFrame){if(!card._tvFrame.isConnected){const parent=card._tvParent?.isConnected?card._tvParent:host;parent.insertBefore(card._tvFrame,card._tvNext?.parentNode===parent?card._tvNext:null);}return;}
 if(card._tvLoading)return;card._tvLoading=true;
 const period=card.closest('.portfolio-tv-period');
 if(card.dataset.yahoo){
  const status=card.querySelector('.portfolio-tv-status'),frame=document.createElement('iframe');
  frame.src='fund-chart.html?asset='+encodeURIComponent(card.dataset.yahoo)+'&period='+period.dataset.period+'&v='+card.dataset.yahooVersion;
  frame.title=card.dataset.asset+' Yahoo daily NAV, Bollinger Bands, Stoch RSI and MACD';frame.loading='lazy';
  frame.addEventListener('load',()=>{status.hidden=true;});
  card._tvFrame=frame;card._tvParent=host;card._tvNext=null;host.appendChild(frame);return;
 }

 const assetStudies=Boolean(card.closest('.asset-tv'));
 const studies=assetStudies?['STD;Bollinger_Bands','StochasticRSI@tv-basicstudies','MACD@tv-basicstudies']:['STD;Bollinger_Bands'];
 const status=card.querySelector('.portfolio-tv-status');status.textContent='Loading TradingView…';
 const watch=new MutationObserver(()=>{
  const frame=host.querySelector('iframe');if(!frame)return;
  card._tvFrame=frame;card._tvParent=frame.parentElement;card._tvNext=frame.nextSibling;frame.title=card.dataset.asset+' '+period.dataset.period+' candlesticks and Bollinger Bands'+(assetStudies?', Stochastic RSI and MACD on a shared time axis':'');
  if(!frame.dataset.statusHook){frame.dataset.statusHook='true';frame.addEventListener('load',()=>{status.hidden=true;});}
  if(!visible(card))frame.remove();
 });watch.observe(host,{childList:true,subtree:true});
 const script=document.createElement('script');script.async=true;
 script.src='https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
 script.textContent=JSON.stringify({autosize:true,symbol:card.dataset.symbol,interval:period.dataset.interval,range:period.dataset.range,timezone:'Europe/Vilnius',theme:'light',style:'1',locale:'en',allow_symbol_change:false,save_image:false,hide_side_toolbar:true,hide_top_toolbar:false,withdateranges:true,studies:studies,support_host:'https://www.tradingview.com'});
 script.onerror=()=>{watch.disconnect();card._tvLoading=false;status.hidden=false;status.textContent='TradingView could not load. Use the TradingView chart link.';};
 host.appendChild(script);
}
function initialise(group){
 if(group.dataset.ready)return;group.dataset.ready='true';
 const select=group.querySelector('.portfolio-tv-select select');
 const cards=[...group.querySelectorAll('.portfolio-tv-card')];
 function update(){
  group.querySelectorAll('[data-units]').forEach(item=>{const units=JSON.parse(item.dataset.units)[select.value]||0;item.hidden=units===0;item.querySelector('.portfolio-tv-units').textContent=units;});
  cards.forEach(refresh);
 }
 if(select)select.addEventListener('change',update);
 group.querySelectorAll('.portfolio-tv-period').forEach(period=>{
  const outer=period.closest('details.asset-tradingview');
  if(outer && period.dataset.period==='year' && outer.querySelectorAll('.portfolio-tv-period').length===1 && outer.querySelector('[data-symbol]')){
   if(period.tagName==='DETAILS'){
    const inline=document.createElement('div');
    for(const a of period.attributes)if(a.name!=='open')inline.setAttribute(a.name,a.value);
    period.querySelector(':scope > summary')?.remove();
    inline.append(...period.childNodes);period.replaceWith(inline);
   }
   outer.addEventListener('toggle',()=>cards.forEach(refresh));return;
  }
  if(period.tagName!=='DETAILS')return;
  period.querySelector(':scope > summary').addEventListener('click',event=>{
   event.preventDefault();const open=!period.open;
   if(!open)period.querySelectorAll('iframe').forEach(frame=>frame.remove());
   period.open=open;cards.forEach(refresh);
  });
  period.addEventListener('toggle',()=>{cards.forEach(refresh);if(!period.open)period.querySelectorAll('iframe').forEach(frame=>frame.remove());});
 });
 cards.filter(card=>card.dataset.symbol||card.dataset.yahoo).forEach(card=>observer.observe(card));update();
}
document.querySelectorAll('.portfolio-tv').forEach(initialise);
new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes){if(node.nodeType!==1)continue;if(node.matches('.portfolio-tv'))initialise(node);node.querySelectorAll('.portfolio-tv').forEach(initialise);}document.querySelectorAll('details.portfolio-tv-period:not([open]) iframe').forEach(frame=>{const card=frame.closest('.portfolio-tv-card');if(card&&(frame.src.includes('advanced-chart')||frame.src.includes('fund-chart.html'))){card._tvFrame=frame;card._tvParent=frame.parentElement;card._tvNext=frame.nextSibling;}frame.remove();});}).observe(document.body,{childList:true,subtree:true});
})();

// TradingView range presets select their own resolution (5D -> 5m, 1D -> 1m).
// Set the requested candle interval after the embedded chart has initialised.
(()=>{
window.addEventListener('message',event=>{
 if(!/^https:\/\/(www\.)?tradingview(-widget)?\.com$/.test(event.origin))return;
 let message=event.data;
 if(typeof message==='string'){try{message=JSON.parse(message);}catch{return;}}
 if(message?.name!=='tv-widget-load')return;
 for(const frame of document.querySelectorAll('.portfolio-tv-host iframe,.mini-panel iframe')){
  if(frame.contentWindow!==event.source||new URL(frame.src).origin!==event.origin)continue;
  const interval=frame.closest('.portfolio-tv-period,.mini-panel')?.dataset.interval;
  if(!interval)return;
  clearTimeout(frame._tvIntervalTimer);
  frame._tvIntervalTimer=setTimeout(()=>{
   if(frame.isConnected)frame.contentWindow.postMessage({name:'set-interval',data:{interval}},event.origin);
  },500);
  break;
 }
});
})();

// Official gauges load only for open profiles near the viewport.
(()=>{'use strict';
let pending=false;
const profileOpen=box=>{for(let p=box;p;p=p.parentElement)if(p.hidden||(p.tagName==='DETAILS'&&!p.open))return false;return true;};
const visible=box=>box._taNear&&profileOpen(box);
function refresh(box){
 const host=box.querySelector('.tv-technicals-host'),status=box.querySelector('.tv-technicals-status');
 if(!profileOpen(box)){if(box._taFrame?.isConnected)box._taFrame.remove();return;}
 if(!box._taNear)return;
 if(box._taFrame){if(!box._taFrame.isConnected)box._taParent.appendChild(box._taFrame);return;}
 if(box._taLoading||box._taFailed)return;box._taLoading=true;status.textContent='Loading TradingView Technicals…';
 const watch=new MutationObserver(()=>{
  const frame=host.querySelector('iframe');if(!frame)return;
  box._taFrame=frame;box._taParent=frame.parentElement;frame.setAttribute('scrolling','no');frame.title=box.dataset.taSymbol+' TradingView Technicals: summary, oscillators and moving averages';
  frame.addEventListener('load',()=>{status.hidden=true;});watch.disconnect();if(!visible(box))frame.remove();
 });watch.observe(host,{childList:true,subtree:true});
 const script=document.createElement('script');script.async=true;script.src='https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js';
 script.textContent=JSON.stringify({interval:box.dataset.taInterval,width:800,height:720,symbol:box.dataset.taSymbol,showIntervalTabs:true,displayMode:'multiple',locale:'en',colorTheme:'light',isTransparent:false,disableInterval:false});
 script.onerror=()=>{watch.disconnect();box._taLoading=false;box._taFailed=true;status.hidden=false;status.textContent='TradingView could not load. Open the technical-analysis link above.';};host.appendChild(script);
}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;document.querySelectorAll('.tv-technicals').forEach(refresh);});}
const observer=new IntersectionObserver(entries=>{for(const entry of entries){entry.target._taNear=entry.isIntersecting;refresh(entry.target);}},{rootMargin:'120px',threshold:.01});
const sizes=new ResizeObserver(entries=>{for(const {target,contentRect} of entries){const width=Math.min(416.7,contentRect.width),height=294*Math.min(1,width/416.7);target.style.setProperty('--ta-scale-x',width/800);target.style.setProperty('--ta-scale-y',height/744);target.style.height=height+'px';}});
function initialise(){document.querySelectorAll('.tv-technicals:not([data-ta-ready])').forEach(box=>{box.dataset.taReady='true';sizes.observe(box.querySelector('.tv-technicals-scroll'));observer.observe(box);});}
document.addEventListener('toggle',schedule,true);
new MutationObserver(records=>{if(records.some(r=>r.type==='childList'))initialise();schedule();}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
initialise();
})();

(function () {
  function initEnergy() {
    const section = document.getElementById('compute-energy');
    if (!section || section.dataset.energyReady) return;
    section.dataset.energyReady = 'yes';
    const workload = Number(section.dataset.energyWorkload) || 512;
    const controls = Array.from(section.querySelectorAll('[data-energy-control]'));
    const rows = Array.from(section.querySelectorAll('#compute-energy-scenarios tbody tr'));
    function update() {
      if (controls.some(input => !input.value.trim() || !input.validity.valid)) {
        section.querySelector('[data-energy-status]').textContent = 'Enter valid assumptions within the displayed input limits.';
        rows.forEach(row => ['kwh','cost','co2'].forEach(key => row.querySelector('[data-energy-'+key+']').textContent = '—'));
        return;
      }
      const value = Object.fromEntries(controls.map(input => [input.dataset.energyControl, Number(input.value)]));
      const energy = rows.map(row => (Number(row.dataset.energyComponentJ) + value.other * Number(row.dataset.energySeconds)) / (value.efficiency / 100) / 3600000 * value.evaluations / workload);
      const largest = Math.max(...energy);
      rows.forEach((row,index) => {
        row.querySelector('[data-energy-kwh]').textContent = energy[index].toFixed(6);
        row.querySelector('[data-energy-cost]').textContent = (energy[index] * value.price).toFixed(6);
        row.querySelector('[data-energy-co2]').textContent = (energy[index] * value.carbon).toFixed(4);
        row.querySelector('[data-energy-bar]').style.width = (largest ? energy[index] / largest * 100 : 0) + '%';
      });
      section.querySelector('[data-energy-status]').textContent = 'Illustrative scenario recalculated for ' + value.evaluations.toLocaleString('en') + ' candidate evaluations; startup excluded.';
    }
    controls.forEach(input => input.addEventListener('input', update));
    update();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initEnergy);
  else initEnergy();
})();

(()=>{'use strict';
 const metric={
 ActiveReturn:String.raw`R_p-R_b`,AnnualizedReturn_Arithmetic:String.raw`252\,\operatorname{mean}(R)`,AnnualizedReturn_Geometric:String.raw`\left[\prod_{t=1}^{n}(1+R_t)\right]^{252/n}-1`,
 ArithmeticReturn:String.raw`\operatorname{mean}(R_t)`,BernardoLedoit:String.raw`\frac{\mathbb E[\max(R,0)]}{\mathbb E[\max(-R,0)]}`,
 Appraisal:String.raw`\frac{\alpha_{\mathrm{CAPM}}}{\text{specific risk}}`,Burke:String.raw`\frac{\text{excess return}}{\sqrt{\sum_j\mathrm{DD}_j^2}}`,Calmar:String.raw`\frac{\text{annualised return}}{|\mathrm{MDD}|}`,
 CAPMAlpha:String.raw`\operatorname{mean}(R_p-R_f)-\beta\operatorname{mean}(R_b-R_f)`,CAPMBeta:String.raw`\frac{\operatorname{Cov}(R_p,R_b)}{\operatorname{Var}(R_b)}`,
 CoKurtosis:String.raw`\mathbb E[(R_p-\mu_p)(R_b-\mu_b)^3]`,CoSkewness:String.raw`\mathbb E[(R_p-\mu_p)(R_b-\mu_b)^2]`,
 CumulativeReturn:String.raw`\prod_{t=1}^{n}(1+R_t)-1`,GeometricReturn:String.raw`\left[\prod_{t=1}^{n}(1+R_t)\right]^{1/n}-1`,
 DownNumber:String.raw`\#\{t:R_t<0\}`,DownPercent:String.raw`\frac{\#\{t:R_t<0\}}{n}`,UpNumber:String.raw`\#\{t:R_t>0\}`,UpPercent:String.raw`\frac{\#\{t:R_t>0\}}{n}`,
 Information_Daily:String.raw`\frac{\operatorname{mean}(R_p-R_b)}{\operatorname{sd}(R_p-R_b)}`,Information_Annualized:String.raw`\frac{\text{annualised active return}}{\text{annualised tracking error}}`,
 JensenAlpha:String.raw`R_p-[R_f+\beta(R_b-R_f)]`,Kappa:String.raw`\frac{\operatorname{mean}(R)-\mathrm{MAR}}{\mathrm{LPM}_n^{1/n}}`,
 M2Sortino:String.raw`R_f+\operatorname{Sortino}\,\mathrm{DD}_b`,Martin:String.raw`\frac{\text{excess return}}{\text{Ulcer Index}}`,
 MaximumDrawdown:String.raw`\min_t\left(\frac{W_t}{\max_{u\le t}W_u}-1\right)`,Modigliani:String.raw`R_f+\operatorname{Sharpe}_p\,\sigma_b`,
 PainRatio:String.raw`\frac{\text{excess return}}{\text{Pain Index}}`,Rachev:String.raw`\frac{\text{upper-tail expected return}}{\text{lower-tail expected loss}}`,
 Sharpe_Annualized:String.raw`\frac{\text{annualised excess return}}{\text{annualised SD}}`,Sharpe_Daily:String.raw`\frac{\operatorname{mean}(R-R_f)}{\operatorname{sd}(R-R_f)}`,
 Sharpe_ES:String.raw`\frac{\text{mean excess return}}{\text{ES loss}}`,Sharpe_VaR:String.raw`\frac{\text{mean excess return}}{\text{VaR loss}}`,
 Sortino:String.raw`\frac{\operatorname{mean}(R-\mathrm{MAR})}{\text{downside deviation}}`,
 TrackingError_Daily:String.raw`\operatorname{sd}(R_p-R_b)`,TrackingError_Annualized:String.raw`\operatorname{sd}(R_p-R_b)\sqrt{252}`,
 Treynor_Daily:String.raw`\frac{\text{mean daily excess return}}{\beta}`,Treynor_Annualized:String.raw`\frac{\text{annualised excess return}}{\beta}`,
 UpsidePotential:String.raw`\operatorname{mean}[\max(R-\mathrm{MAR},0)]`,Volatility:String.raw`\operatorname{sd}(R_t)`,Volatility_Annualized:String.raw`\operatorname{sd}(R_t)\sqrt{252}`,
 ZeroVolumeFraction:String.raw`\frac{\#\{t:V_t=0\}}{n}`,ActiveTradingDayFraction:String.raw`\frac{\#\{t:V_t>0\}}{n}`,TurnoverCoefficientVariation:String.raw`\frac{\operatorname{sd}(\mathrm{turnover})}{\operatorname{mean}(\mathrm{turnover})}`,
 AmihudIlliquidityPerEUR1m:String.raw`10^6\operatorname{mean}_{V_t>0}\!\left(\frac{|R_t|}{\mathrm{turnover}_t}\right)`
 };
 Object.assign(metric,{VaR_Loss:String.raw`Q_{0.95}(-R)`,ES_Loss:String.raw`\mathbb E[-R\mid -R\ge Q_{0.95}(-R)]`,MSquaredExcess:String.raw`\mathrm M^2-R_b`,MedianDailyVolume:String.raw`\operatorname{median}(V_t)`,MeanDailyVolume:String.raw`\operatorname{mean}(V_t)`,MedianDailyTurnoverEUR:String.raw`\operatorname{median}(P_tV_t)\;\mathrm{EUR}`,MeanDailyTurnoverEUR:String.raw`\operatorname{mean}(P_tV_t)\;\mathrm{EUR}`});
 function words(value){
  const lines=[];let line='';for(const word of value.replace(/\.$/,'').split(' ')){if((line+' '+word).length>27&&line){lines.push(line);line='';}line+=(line?' ':'')+word;}if(line)lines.push(line);
  const escape=s=>s.replace(/([#%&_{}$])/g,'\\$1');return String.raw`\substack{${lines.map(s=>String.raw`\text{${escape(s)}}`).join(String.raw`\\`)}}`;
 }
 window.metricFormulaTex=(name,calculation='')=>{
  if(name==='SystematicRisk')return String.raw`\[\beta^2\operatorname{Var}(R_b)\] Or its square-root form under the implementation.`;
  if(metric[name])return String.raw`\[${metric[name]}\]`;
  const ratio=calculation.split(' / ');if(ratio.length===2)return String.raw`\[\frac{${words(ratio[0])}}{${words(ratio[1])}}\]`;
  return undefined;
 };
 let chain=Promise.resolve();const pending=new Set();let timer;
 const inMath=node=>node.nodeType===1&&node.closest('mjx-container,svg,math,script,style,code,pre');
 function hasRaw(node){return /\\\(|\\\[|\$\$|\$[^$\n]+\$/.test(node.textContent||'');}
 function fit(root){
  for(const m of root.querySelectorAll('mjx-container')){
   const svg=m.querySelector(':scope > svg');if(!svg)continue;
   const available=Math.max(1,(m.closest('.report-equation')||m.parentElement).clientWidth);
   svg.style.maxWidth='100%';svg.style.height='auto';m.style.maxWidth='100%';
   if(m.getBoundingClientRect().width>available+1)m.style.width='100%';
  }
 }
 window.renderReportMath=(nodes=[document.body])=>{
  chain=chain.then(()=>window.MathJax?.startup?.promise).then(()=>{
   if(!window.MathJax?.typesetPromise)throw new Error('MathJax unavailable');
   return MathJax.typesetPromise(nodes.filter(n=>n.isConnected));
  }).then(()=>{nodes.forEach(n=>n.isConnected&&fit(n));document.documentElement.dataset.mathReady='true';}).catch(e=>{document.documentElement.dataset.mathError=e.message;console.error('Formula rendering:',e);});
  window.reportMathIdle=chain;return chain;
 };
 function schedule(node){
  const element=node.nodeType===1?node:node.parentElement;
  if(!element||inMath(element)||!hasRaw(element))return;
  pending.add(element);clearTimeout(timer);timer=setTimeout(()=>{const nodes=[...pending].filter(n=>n.isConnected);pending.clear();if(nodes.length)window.renderReportMath(nodes);},35);
 }
 function start(){
  window.renderReportMath();
  new MutationObserver(records=>{for(const r of records){if(r.type==='characterData')schedule(r.target);else r.addedNodes.forEach(schedule);}}).observe(document.body,{childList:true,subtree:true,characterData:true});
  new ResizeObserver(()=>fit(document.body)).observe(document.body);
  document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'&&e.target.open){fit(e.target);if(hasRaw(e.target))schedule(e.target);}},true);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();

// Each baseline retains its fitted path. Only the explicit regime models react
// to a changed initial state; no arbitrary drift adjustment is applied.
// One transposed table per forecast dataset; never split methods into batches.
function layoutForecastTables(scope=document,force=false){
 for(const source of scope.querySelectorAll('.weekly-forecast table:not(.forecast-transposed)')){
  const rows=[...(source.tBodies[0]?.rows||[])],heads=[...(source.tHead?.rows[0]?.cells||[])];
  if(!heads.length||rows.some(r=>r.cells.length!==heads.length))continue;
  const signature=JSON.stringify([heads.map(h=>h.textContent),rows.map(r=>[...r.cells].map(c=>c.textContent))]);
  if(!force&&source.dataset.forecastLayout===signature)continue;
  source.nextElementSibling?.classList.contains('forecast-transposed-groups')&&source.nextElementSibling.remove();
  const wrap=document.createElement('div');wrap.className='forecast-transposed-groups';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Forecast comparison table; scroll horizontally to compare all columns');
  const table=document.createElement('table');table.className='research-table horizontal-summary-group forecast-transposed';table.style.setProperty('--forecast-table-width',(180+84*rows.length)+'px');
  const columns=document.createElement('colgroup');for(let i=0;i<=rows.length;i++){const col=document.createElement('col');col.style.width=(i?84:180)+'px';columns.append(col)}table.append(columns);
  const header=table.createTHead().insertRow(),corner=document.createElement('th');corner.scope='col';corner.textContent='Measure';header.append(corner);
  for(const original of rows){const th=document.createElement('th');th.scope='col';th.textContent=original.cells[0].textContent;th.dataset.method=original.dataset.method||'';header.append(th)}
  const body=table.createTBody();
  if(!rows.length){const caption=table.createCaption();caption.textContent='No methods selected.'}
  else for(let j=1;j<heads.length;j++){
   const row=body.insertRow(),label=document.createElement('th');label.scope='row';label.textContent=heads[j].textContent.trim().replaceAll('_',' ');row.append(label);
   for(const original of rows){const cell=row.insertCell();for(const node of original.cells[j].childNodes)cell.append(node.cloneNode(true))}
  }
  wrap.append(table);source.hidden=true;source.classList.add('horizontal-summary-group','forecast-orientation-source');source.classList.remove('fit-stacked');source.after(wrap);source.dataset.forecastLayout=signature;
 }
}
if(!document.getElementById('forecast-transposed-style')){
 const style=document.createElement('style');style.id='forecast-transposed-style';style.textContent=`
 .forecast-orientation-source[hidden]{display:none!important}
 .weekly-forecast .forecast-transposed-groups{display:block;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;margin:.6rem 0}
 .weekly-forecast .forecast-transposed{display:table!important;width:var(--forecast-table-width)!important;min-width:100%;table-layout:fixed!important;margin:0!important;border-collapse:separate;border-spacing:0}
 .weekly-forecast .forecast-transposed :is(thead,tbody){position:static!important;display:table-row-group!important}
 .weekly-forecast .forecast-transposed tr{display:table-row!important}
 .weekly-forecast .forecast-transposed :is(th,td){display:table-cell!important;max-width:none!important;white-space:normal!important;overflow-wrap:anywhere!important;padding:.35rem!important;font-size:.78rem!important;vertical-align:middle}
 .weekly-forecast .forecast-transposed thead th:not(:first-child){writing-mode:vertical-rl!important;transform:rotate(180deg)!important;height:230px!important;text-align:left!important;width:84px!important}
 .weekly-forecast .forecast-transposed thead th:first-child,.weekly-forecast .forecast-transposed tbody th{writing-mode:horizontal-tb!important;transform:none!important;width:180px!important;position:sticky!important;left:0;background:#fff;z-index:1;text-align:left!important}
 .weekly-forecast .forecast-transposed td{writing-mode:horizontal-tb!important;transform:none!important;text-align:right}
 .weekly-forecast .forecast-transposed :is(th,td)::before{display:none!important}
 `;document.head.append(style);
 document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'&&e.target.open&&e.target.closest('.weekly-forecast'))requestAnimationFrame(()=>layoutForecastTables(e.target.closest('.weekly-forecast')));},true);
}

// Each baseline retains its fitted path. Only the explicit regime models react
// to a changed initial state; no arbitrary drift adjustment is applied.
function initialiseForecastComparison(box) {
 const section=box.closest('details.weekly-forecast'),heading=section?.querySelector(':scope > summary');
 if(heading&&heading.nextElementSibling!==box)heading.after(box);
 const firstChart=box.querySelector('canvas.forecast-comparison-chart');if(firstChart&&box.firstElementChild!==firstChart)box.prepend(firstChart);
 if(box.dataset.ready)return;
 box.dataset.ready='yes';
 const data=JSON.parse(box.querySelector('.forecast-comparison-data').textContent);
 const context=box.querySelector('.forecast-context'),family=box.querySelector('.forecast-family');
 const historyToggle=box.querySelector('.forecast-show-history');
 const canvas=box.querySelector('canvas'),note=box.querySelector('.forecast-context-note');
 const table=box.querySelector('tbody'),options=box.querySelector('.forecast-method-options');
 const global=document.querySelector('select[name="profile-history-regime"]');
 const chosen=new Set(data.models.map(m=>m.label));
 const colours=data.models.map((m,i)=>m.label==='Regime-weighted central'?'#111111':`hsl(${i*137.508%360} 65% 36%)`);
 Object.entries(data.contexts).forEach(([key,label])=>{const option=document.createElement('option');option.value=key;option.textContent=label;context.append(option);});
 context.value=global?.value||'CURRENT';
 data.models.forEach((model,i)=>{
  const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;
  label.style.color=colours[i];label.style.fontSize='.8rem';label.append(check,document.createTextNode(model.label));options.append(label);
  check.addEventListener('change',()=>{if(check.checked)chosen.add(model.label);else chosen.delete(model.label);render();});
 });
 function values(model){return model.group==='Regime'?data.scenarios[context.value][model.label]:model.values;}
 function visible(model){return chosen.has(model.label)&&(family.value==='ALL'||family.value===model.group);}
 function draw(){
  if(!canvas.getBoundingClientRect().width)return;
  const width=Math.max(240,canvas.getBoundingClientRect().width),height=360,scale=devicePixelRatio||1;
  canvas.width=width*scale;canvas.height=height*scale;const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
  const left=width<500?58:78,right=14,top=22,bottom=48;
  const shown=data.models.filter(m=>visible(m)&&values(m));
  const history=historyToggle.checked?data.history:[];
  canvas.dataset.historyPoints=history.length;
  const all=[data.last_price,...history.map(p=>p.price),...shown.flatMap(values)],lo=Math.min(...all),hi=Math.max(...all);
  const pad=Math.max((hi-lo)*.12,data.last_price*.001),low=lo-pad,high=hi+pad;
  const times=[data.origin,...data.dates].map(d=>Date.parse(d+'T12:00:00Z'));
  const start=history.length?Date.parse(history[0].date+'T12:00:00Z'):times[0];
  const xTime=t=>left+(t-start)/(times.at(-1)-start)*(width-left-right),x=j=>xTime(times[j]);
  const y=v=>top+(high-v)/(high-low)*(height-top-bottom);
  ctx.fillStyle='#f0f7fb';ctx.fillRect(x(0),top,width-right-x(0),height-top-bottom);
  ctx.font='11px sans-serif';ctx.lineWidth=1;
  for(let k=0;k<=5;k++){
   const value=low+(high-low)*k/5,yy=y(value);ctx.strokeStyle='#e2e7eb';ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(width-right,yy);ctx.stroke();
   ctx.fillStyle='#40515e';ctx.textAlign='right';ctx.fillText(value.toFixed(value<1?4:2),left-6,yy+4);
  }
  if(history.length){
   const labels=[history[0],history[Math.floor(history.length/3)],history[Math.floor(2*history.length/3)]];
   for(const [i,p] of labels.entries()){ctx.fillStyle='#40515e';ctx.textAlign=i===0?'left':'center';ctx.fillText(p.date.slice(5),xTime(Date.parse(p.date+'T12:00:00Z')),height-bottom+18);}
   ctx.strokeStyle=window.ChartEntityStyles?ChartEntityStyles.style(box.closest('details.stock-profile')?.dataset.currentAsset||box.closest('details.stock-profile')?.id.replace(/^(share-|fund-)/,'')||'History').color:'#65717c';ctx.lineWidth=2;ctx.beginPath();history.forEach((p,i)=>{const xx=xTime(Date.parse(p.date+'T12:00:00Z'));if(i)ctx.lineTo(xx,y(p.price));else ctx.moveTo(xx,y(p.price));});ctx.stroke();
   ctx.setLineDash([4,3]);ctx.strokeStyle='#738692';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x(0),top);ctx.lineTo(x(0),height-bottom);ctx.stroke();ctx.setLineDash([]);
  }
  for(const j of (history.length?[0,20]:[0,5,10,15,20]).filter(j=>j<times.length)){
   ctx.fillStyle='#40515e';ctx.textAlign=j===0?'left':j===20?'right':'center';ctx.fillText(j===0?'Origin':`W${j/5}`,x(j),height-bottom+(history.length&&width<=600&&j===0?34:18));
   if(width>600)ctx.fillText((j===0?data.origin:data.dates[j-1]).slice(5),x(j),height-bottom+34);
  }
  data.models.forEach((model,i)=>{
   if(!visible(model)||!values(model))return;
   const path=[data.last_price,...values(model)];ctx.strokeStyle=colours[i];ctx.lineWidth=model.label==='Regime-weighted central'?3:1.5;
   ctx.setLineDash(model.group==='Regime'?[]:model.group==='Weekly'?[3,3]:[7,3]);ctx.beginPath();path.forEach((v,j)=>{if(j)ctx.lineTo(x(j),y(v));else ctx.moveTo(x(j),y(v));});ctx.stroke();
  });ctx.setLineDash([]);
  ctx.textAlign='left';ctx.fillStyle='#40515e';ctx.fillText('EUR per unit',left,13);
  canvas.dataset.context=context.value;canvas.dataset.methodCount=shown.length;
 }
 function render(){
  canvas.dataset.context=context.value;
  const central=data.scenarios[context.value]['Regime-weighted central'].at(-1);
  note.textContent=`${data.contexts[context.value]}. Central EUR ${central.toFixed(4)} (${(100*(central/data.last_price-1)).toFixed(2)}%) on ${data.dates.at(-1)}. Information cutoff ${data.as_of}; last quote ${data.origin}. Baseline methods use full history; they do not change with this selector.`;
  table.replaceChildren();
  data.models.forEach((model,i)=>{
   if(!visible(model))return;
   const path=values(model),row=table.insertRow();row.dataset.method=model.label;row.dataset.context=context.value;
   const number=v=>v==null?'—':Number(v).toFixed(4);
   const cells=[model.label+(model.selected?' [production selected]':''),model.group==='Regime'?(context.value==='FULL'?'Pooled':context.value):'Full history',
    ...[4,9,14,19].map(j=>path?number(path[j]):'Unavailable'),path?number(100*(path.at(-1)/data.last_price-1)):'—',
    number(model.validation_MAE_pp),number(model.test_MAE_pp),model.status];
   cells.forEach((value,j)=>{const cell=row.insertCell();cell.textContent=value;if(j===0){cell.style.borderLeft=`4px solid ${colours[i]}`;cell.style.whiteSpace='normal';}});
  });canvas.dataset.methodCount=data.models.filter(m=>visible(m)&&values(m)).length;draw();layoutForecastTables(box.closest('.weekly-forecast')||box);
 }
 context.addEventListener('change',render);family.addEventListener('change',render);
 historyToggle.addEventListener('change',draw);
 global?.addEventListener('change',()=>{context.value=global.value;render();});
 new ResizeObserver(draw).observe(canvas);
 box.closest('.weekly-forecast')?.addEventListener('toggle',()=>{if(box.closest('.weekly-forecast').open)draw();});
 render();
}
document.querySelectorAll('.forecast-comparison').forEach(initialiseForecastComparison);

layoutForecastTables();




const basketDataElement=document.getElementById('current-portfolio-baskets');
if(basketDataElement){
 const fullData=JSON.parse(basketDataElement.textContent), host=document.querySelector('.current-portfolio-composition');
 let data=fullData;
 const regimeDataElement=document.getElementById('regime-netsd-data'),regimeData=regimeDataElement?JSON.parse(regimeDataElement.textContent):null;
 const historyFilter=document.querySelector('select[name="profile-history-regime"]');
 let activeHistory=historyFilter?.value||'FULL';
 if(regimeData)data={...fullData,NETSD:regimeData.portfolios[activeHistory]};
 function historyKey(){return historyFilter?.value||'FULL';}
 function evaluation(scope,policy){return regimeData?.evaluations[historyKey()]?.[scope]?.[policy];}
 const assetInfo={};Object.values(data).forEach(cases=>Object.values(cases).forEach(b=>b.rows.forEach(z=>assetInfo[z.asset]=z)));
 if(regimeData)Object.values(regimeData.portfolios).forEach(cases=>Object.values(cases).forEach(b=>b.rows.forEach(z=>assetInfo[z.asset]=z)));
 const originals=new WeakMap();
 const sensitivityElement=document.getElementById('portfolio-sensitivity-data');
const sensitivityData=sensitivityElement?JSON.parse(sensitivityElement.textContent):null;
const sensitivityKeys=new WeakMap();
window.renderSelectedPortfolioSensitivity=function(profile,scope,policy){
 const host=profile.querySelector('.selected-portfolio-sensitivity');if(!host||!sensitivityData)return;
 const renderKey=JSON.stringify([scope,policy,historyKey()]);if(sensitivityKeys.get(host)===renderKey)return;
 const asset=profile.id.replace(/^(share-|fund-)/,'').toUpperCase(),context=sensitivityData.contexts[historyKey()];
 host.replaceChildren();
 const paragraph=text=>{const p=document.createElement('p');p.textContent=text;host.append(p);};
 const fmt=value=>value==null?'—':Number(value).toFixed(6),units=value=>value==null?'—':String(Number(Number(value).toFixed(3)));
 const labels={maximum:'Maximum',median:'Probability-weighted median',minimum_positive:'Smallest positive'};
 const caseOrder=['minimum_positive','median','maximum'];
 const cases=context?.portfolios[scope];
 if(!cases){paragraph('Select a portfolio and sale policy to view decision-specific portfolio sensitivity.');return;}
 const gross=sensitivityData.quantity_basis==='gross_purchases';
 function table(headers,kind='selected-sensitivity-table',parent=host){const t=document.createElement('table');t.className='research-table '+kind;const r=t.createTHead().insertRow();headers.forEach(text=>{const h=document.createElement('th');h.textContent=text;r.append(h);});parent.append(t);return t.createTBody();}
 for(const [key,rows] of Object.entries(cases)){
  if(policy!=='ALL'&&policy!==key)continue;
  const item=rows[asset];if(!item)continue;
  const title=document.createElement('h5');title.textContent=scope+' \u00b7 '+(key==='SALE'?'Sale':'No-sale');host.append(title);
  const tree=sensitivityData.full_tree?.[scope]?.[key],treeAsset=tree?.assets[asset];
  if(tree&&treeAsset){
   paragraph('ENTIRE SCENARIO TREE: '+tree.scenarios.toLocaleString('en-US')+' positive-probability outcomes; total probability 100%; four-week terminal return distributions, including cash. No scenario subset is selected for the following tables. Denominator D='+tree.denominator+'.');
   const total=table(['Complete policy','Terminal netSD','Change vs Current','Change vs initial only'],'whole-tree-sensitivity-table');
   for(const [label,score,delta,versus] of [['No trades: Current plus cash',tree.no_trades,0,null],['Execute stage 1 only',tree.initial_only,tree.initial_only.netSD-tree.no_trades.netSD,0],['Execute ALL decision stages',tree.all_stages,tree.change_vs_current,tree.change_vs_initial]]){
    const r=total.insertRow();r.dataset.wholeTreePolicy=label;r.dataset.scenarios=tree.scenarios;r.dataset.probability=tree.probability;r.dataset.afterNetsd=score.netSD;
    [label,fmt(score.netSD),fmt(delta),fmt(versus)].forEach(v=>r.insertCell().textContent=v);
   }
   paragraph('Asset sensitivity over the SAME ENTIRE TREE: every OTHER asset keeps its selected-model trades at every node. Only this asset changes; the portfolio is not reoptimised. Prices and cash are replayed at each actual decision stage. Changes below are relative to the complete selected-model policy, not to Current. Removal sells the entire current holding at stage 1 and cancels this asset’s proposed purchases and sales; it is a diagnostic even when No-sale is selected.');
   const marginal=table(['Asset quantity case','First trade, units','Later gross buys, units','Total gross buys, units','Final asset units','Terminal netSD','Change vs full model'],'whole-tree-sensitivity-table');
   function treeRow(label,kind,row,immediate,later){
    const r=marginal.insertRow();r.dataset.wholeTreeCase=kind;r.dataset.policy=key;r.dataset.afterNetsd=row.terminal?.netSD??'';r.dataset.scenarios=tree.scenarios;r.dataset.probability=1;r.dataset.targetUnits=row.final_units??'';r.dataset.deltaVsModel=row.delta_vs_model??'';
    const note=row.terminal?'':row.status,total=row.total_gross_purchase_units??(later==null?null:Math.max(immediate,0)+later),retained=row.original_asset_trades_retained;
    const final=row.final_units==null&&row.final_units_min!=null?units(row.final_units_min)+'–'+units(row.final_units_max):units(row.final_units);
    [label+(note?' — '+note:''),units(immediate),retained?'As model':units(later),retained?'As model':units(total),final,fmt(row.terminal?.netSD),fmt(row.delta_vs_model)].forEach(v=>r.insertCell().textContent=v);
   }
   treeRow(treeAsset.current_units>0?'Remove entire current holding; no re-entry':'Removal: no existing holding (model unchanged)','remove',treeAsset.removal,treeAsset.removal.initial_target_units-treeAsset.current_units,0);
   treeRow('Stage 1: exact signed proposed trade','initial',treeAsset.initial,treeAsset.initial_change,0);
   for(const row of [...treeAsset.all_stages].sort((a,b)=>caseOrder.indexOf(a.case)-caseOrder.indexOf(b.case)))treeRow('Stage 1 + later: '+labels[row.case],row.case,row,treeAsset.initial_change,row.later_units);
   paragraph('Later quantities sum GROSS purchases after stage 1 on each complete path. The minimum excludes zero; the probability-weighted median includes zero; the maximum occurs on at least one positive-probability path. Later sales do not subtract from gross purchases, but they remain in terminal holdings and cash. For a quantity attained by several schedules, the most probable actual complete signed schedule is applied at the same stages across the entire tree; ties are deterministic, without choosing by return. Other assets retain their original branch-dependent trades.');
   const schedules=document.createElement('details'),scheduleTitle=document.createElement('summary');scheduleTitle.textContent='Actual stage schedules and feasibility used in these counterfactuals';schedules.append(scheduleTitle);host.append(schedules);
   for(const [kind,row] of [['Removal',treeAsset.removal],['Stage 1 only for this asset',treeAsset.initial],...treeAsset.all_stages.map(r=>[labels[r.case],r])]){const p=document.createElement('p');p.textContent=kind+': '+(row.future_signed_trades?(tree.future_steps||[]).map((step,i)=>'week '+step/5+': '+units(row.future_signed_trades[i])+' signed units').join('; ')+'. Minimum cash across all paths/stages EUR '+Number(row.minimum_cash_EUR).toFixed(2)+'. Infeasible-path probability '+(100*row.infeasible_probability).toFixed(6)+'%.':row.status);schedules.append(p)}
   paragraph('Each asset case is separate. A counterfactual requiring borrowing or negative holdings on any positive-probability path has no terminal netSD value; violating paths are not discarded. These are sensitivity diagnostics, not reoptimised executable orders. Historical regime filters below do not discard branches from the whole-tree forecast law.');
  }
  paragraph('Supplementary HISTORICAL marginal sensitivity: '+(regimeData?.contexts[historyKey()]?.label||historyKey())+'. Only this asset changes in Current; other Current holdings remain fixed. These daily-return diagnostics exclude uninvested cash and use the selected historical network. They are separate from the whole-tree terminal results above.');
  paragraph('Current holding: '+units(item.current_units)+' units. Quantities below are units of this asset. Removal and each purchase case are separate counterfactuals.');
  const body=table(['Quantity case','Immediate change, units','Later gross purchases, units','Total gross purchases, units','Current netSD','After change netSD','netSD change']);
  function row(label,immediate,later,total,target,after,delta,kind){const r=body.insertRow();r.dataset.case=kind;r.dataset.policy=key;r.dataset.targetUnits=target??'';r.dataset.changeUnits=target==null?'':Number((target-item.current_units).toFixed(3));r.dataset.laterUnits=later??'';r.dataset.totalPurchaseUnits=total??'';r.dataset.afterNetsd=after??'';
   [label,units(immediate),units(later),units(total),fmt(context.baseline.netSD),fmt(after),fmt(delta)].forEach(v=>r.insertCell().textContent=v);
  }
  row(item.current_units>0?'Remove the entire current holding':'Removal: no current holding',-item.current_units,0,0,0,item.removal.netSD,item.removal_delta,'remove');
  const firstBuy=Math.max(item.initial_change,0);
  row(item.initial_change>0?'Stage 1: exact proposed buy':item.initial_change<0?'Stage 1: exact proposed sale':'Stage 1: no change',item.initial_change,0,firstBuy,item.initial_target,item.initial.netSD,item.initial_delta,'initial');
  for(const stat of [...item.all_stages].sort((a,b)=>caseOrder.indexOf(a.case)-caseOrder.indexOf(b.case))){
   if(stat.units==null){row('Later stages: '+labels[stat.case]+' unavailable (no later purchases)',item.initial_change,null,null,null,null,null,stat.case);continue;}
   row('Stage 1 + later stages: '+labels[stat.case],item.initial_change,stat.later_units,stat.units,stat.target_units,stat.historical.netSD,stat.delta,stat.case);
  }
  if(!item.all_stages.length){paragraph('This is a single-decision model; it has no later-stage scenario quantities.');continue;}
  paragraph('Later gross purchases sum all positive purchases after stage 1 along each complete scenario path. Their smallest positive total excludes paths with zero later purchases; the probability-weighted median includes zero and the maximum is attained on at least one positive-probability path. Total gross purchases include the stage-1 buy; sales do not subtract from this purchase total.');
  paragraph('Each later historical row applies the exact stage-1 buy or sale, then adds that later purchase quantity to this asset. It leaves every other current holding fixed and does not subtract later sales. These rows are marginal diagnostics, not complete executable policies. A sale can therefore make the net holding change differ from total gross purchases.');
  const conditional=document.createElement('details'),conditionalTitle=document.createElement('summary');conditionalTitle.textContent='Supplementary: conditional scenario subsets (not the whole tree)';conditional.append(conditionalTitle);host.append(conditional);
  const conditionalNote=document.createElement('p');conditionalNote.textContent='Each row below selects ONLY paths with this later purchase quantity; rows can overlap. These conditional diagnostics are not the unconditional whole-tree result above.';conditional.append(conditionalNote);
  const terminal=table(['Later purchase quantity case','Scenario probability, %','No-trade terminal netSD','Initial-only terminal netSD','All-stage terminal netSD','Change vs initial-only'],'selected-sensitivity-table',conditional);
  for(const stat of [...(sensitivityData.native[scope]?.[key]?.[asset]||[])].sort((a,b)=>caseOrder.indexOf(a.case)-caseOrder.indexOf(b.case))){
   if(!stat.terminal)continue;
   const r=terminal.insertRow(),t=stat.terminal;r.dataset.case=stat.case;r.dataset.policy=key;r.dataset.denominator=t.denominator;r.dataset.terminalDelta=t.change_vs_initial;
   [labels[stat.case],(100*t.probability).toFixed(4),fmt(t.no_trades.netSD),fmt(t.initial_only.netSD),fmt(t.all_stages.netSD),fmt(t.change_vs_initial)].forEach(v=>r.insertCell().textContent=v);
  }
  paragraph('Terminal netSD compares true probability-weighted four-week return distributions on actual scenarios with that later purchase quantity. Initial-only keeps the first allocation without later trades; All-stage executes the complete portfolio policy, including other assets, stage prices, sales and cash. The same scenario subset and references are used within each row. Quantities from incompatible scenarios are never combined. The terminal model retains its native training sample and scenario law.');
 }
 sensitivityKeys.set(host,renderKey);
};

 const profileRenderKeys=new WeakMap();
 const policyActivity=JSON.parse(document.getElementById('asset-policy-activity-data')?.textContent||'{}');
 window.updateSelectedPortfolioProfile=function(profile,scope,policy){
  window.renderSelectedPortfolioSensitivity?.(profile,scope,policy);
  const renderKey=JSON.stringify([scope,policy,historyKey()]);
  if(profileRenderKeys.get(profile)===renderKey)return;
  const table=profile.querySelector('table'),summary=profile.querySelector(':scope > summary');if(!table||!summary)return;
  if(!originals.has(profile))originals.set(profile,{table:table.innerHTML,summary:summary.innerHTML,name:summary.textContent.split('|')[0].trim().replace(/^.*?\u2014\s*/,'')});
  const saved=originals.get(profile),asset=profile.id.replace(/^(share-|fund-)/,'').toUpperCase();
  const context=regimeData?.contexts[historyKey()],diagnostic=context?.diagnostics[asset];
  table.innerHTML=saved.table;table.classList.add('selected-portfolio-allocation');
  const labels=[...table.querySelectorAll('thead th')].map(x=>x.textContent.trim().replace(/\s+/g,' ').toLowerCase());
  const row=table.tBodies[0]?.rows[0];if(!row)return;
  const current=assetInfo[asset]?.current_units??Number(row.cells[labels.indexOf('current units')]?.textContent||0);
  const setCell=(name,value)=>{const i=labels.indexOf(name);if(i>=0)row.cells[i].textContent=value;};
  const fmt=value=>value==null?'\u2014':Number(value).toFixed(6);
  const signed=value=>(value>0?'+':'')+fmt(value);
  const modes={},scopes=new Set(['ALL']),allModes=new Set(),purchaseModes=new Set();
  const hasPurchase=b=>Number(b.rows.find(z=>z.asset===asset)?.units??0)>currentHolding(asset,b)+1e-8||Number(b.future_purchases?.[asset]?.total_maximum)>1e-8;
  for(const [model,cases] of Object.entries(data)){
   modes[model]=Object.entries(cases).filter(([key,b])=>currentHolding(asset,b)>0||b.rows.some(z=>z.asset===asset&&Number(z.units)>1e-8)||Number(b.future_purchases?.[asset]?.total_maximum)>1e-8||(!b.future_purchases&&b.future_assets?.includes(asset))).map(([key])=>key);
   if(modes[model].length)scopes.add(model);modes[model].forEach(key=>allModes.add(key));
   Object.entries(cases).filter(([,b])=>hasPurchase(b)).forEach(([key])=>purchaseModes.add(key));
  }
  modes.ALL=[...allModes];modes.ANY=[...purchaseModes];if(purchaseModes.size)scopes.add('ANY');
  profile.dataset.saleMembership=JSON.stringify(modes);profile.dataset.portfolioScopes=[...scopes].join(' ');
  const cases=data[scope]?Object.entries(data[scope]).filter(([key])=>policy==='ALL'||policy===key).map(([key,basket])=>[scope,key,basket]):(scope==='ANY'||scope==='ALL')?Object.entries(data).flatMap(([model,cases])=>Object.entries(cases).filter(([key,b])=>(policy==='ALL'||policy===key)&&(scope==='ANY'?hasPurchase(b):(Math.abs(Number(b.rows.find(z=>z.asset===asset)?.units??0)-currentHolding(asset,b))>1e-8||Number(b.rows.find(z=>z.asset===asset)?.units)>1e-8||Number(b.future_purchases?.[asset]?.total_maximum)>1e-8||!!policyActivity.models?.[model]?.[key]?.assets[asset]))).map(([key,b])=>[model,key,b])):[];
  const plans=cases.map(([model,key,basket])=>{
   const selected=basket.rows.find(z=>z.asset===asset),target=selected?.units??0,change=Number((target-current).toFixed(6));
   return {model,key,target,change,weight:selected?.weight??0,value:selected?.value??0,decision:change>0?'BUY':change<0?'SELL':'HOLD',impact:evaluation(model,key)?.changes[asset],future:basket.future_purchases?.[asset]};
  });
  for(const plan of plans){const tree=policyActivity.models?.[plan.model]?.[plan.key];plan.activity=tree?.assets[asset];plan.relevant=tree?!!plan.activity:(Math.abs(plan.change)>1e-8||Number(plan.future?.total_maximum)>1e-8);}
  const relevantPlans=plans.filter(p=>p.relevant);
  const consensus=field=>plans.length>0&&plans.every(z=>z[field]===plans[0][field])?plans[0][field]:null;
  const target=consensus('target'),change=consensus('change'),weight=consensus('weight');
  setCell('current units',current);setCell('target units',target??'\u2014');setCell('change',change??'\u2014');setCell('weight %',weight==null?'\u2014':(100*weight).toFixed(2)+'%');
  const targetValue=consensus('value');setCell('target value eur',targetValue==null?'\u2014':targetValue.toFixed(2));
  if(diagnostic){setCell('individual netsd',fmt(diagnostic.individual_netSD));setCell('out',diagnostic.individual_OUT);setCell('in',diagnostic.individual_IN);}
  profile.querySelector(':scope > .regime-asset-impact')?.remove();
  let notes=profile.querySelector(':scope > .profile-allocation-notes');
  if(!notes){notes=document.createElement('div');notes.className='profile-allocation-notes';}
  table.after(notes);notes.replaceChildren();
  const intro=document.createElement('p');intro.className='profile-context-note';
  intro.textContent='Portfolio: '+(data[scope]?scope:scope==='ALL'?'All instruments':'Any portfolio')+'; policy: '+(policy==='ALL'?'All policies':policy==='SALE'?'Sale':policy==='NO_INITIAL_SALES'?'No initial non-US sales':'No-sale')+'; history: '+(context?.label||'Full history')+(context?' ('+context.observations+' observations)':'')+'.';notes.append(intro);
  if(scope==='ANY'){const p=document.createElement('p');p.className='profile-any-purchase-explanation';p.textContent='This filter includes only assets with a positive additional purchase in at least one model under the selected sale policy, initially or later in its scenario tree. It does not combine model orders. A zero initial quantity can mean conditional later purchases; the exact stage quantities are listed below. Different model quantities have no single common target, so the table shows a dash.';notes.append(p);}
  if(relevantPlans.length){
   const detail=document.createElement('details');detail.className='profile-policy-details';detail.open=false;const summary=document.createElement('summary');summary.textContent='Saved model trades and portfolio impact ('+relevantPlans.length+' plans)';detail.append(summary);notes.append(detail);
   for(const plan of relevantPlans){
    const policyName=plan.key==='SALE'?'Sale':plan.key==='NO_INITIAL_SALES'?'No initial non-US sales':'No-sale',prefix=plan.model+' / '+policyName;
    const signedInitial=plan.activity?.initial_signed_units??plan.change,initialTarget=plan.activity?.initial_target_units??plan.target;
    const units=v=>String(Number(Number(v).toFixed(8)));
    const p=document.createElement('p');p.className='profile-policy-note';p.dataset.model=plan.model;p.dataset.policy=plan.key;p.dataset.targetUnits=initialTarget;p.dataset.changeUnits=signedInitial;p.dataset.decision=signedInitial>0?'BUY':signedInitial<0?'SELL':'HOLD';
    p.textContent=prefix+': saved initial target '+units(initialTarget)+' units; '+(signedInitial>0?'initial BUY '+units(signedInitial)+' additional units':signedInitial<0?'initial SELL '+units(-signedInitial)+' units':'initial HOLD; trading occurs only in later conditional stages')+'; initial weight '+(100*plan.weight).toFixed(2)+'%.';
    if(plan.impact&&Math.abs(signedInitial)>1e-8){const e=plan.impact;p.dataset.tradeNetsdDelta=e.delta;p.dataset.portfolioNetsd=e.portfolio_netSD;p.textContent+=' Initial-trade historical diagnostic: Current netSD before '+fmt(e.before_netSD)+'; after '+fmt(e.after_netSD)+'; change '+signed(e.delta)+'. Saved portfolio netSD '+fmt(e.portfolio_netSD)+'; without this asset '+fmt(e.without_asset_netSD)+'; change on removal '+signed(e.removal_delta)+'.';}
    detail.append(p);
    if(plan.activity?.later.length){
     const later=document.createElement('p');later.className='profile-future-trades';later.dataset.model=plan.model;later.dataset.policy=plan.key;
     later.textContent=prefix+' ? conditional later trades: '+plan.activity.later.map(stage=>'Session '+stage.step+': '+[stage.buy_nodes?'BUY '+units(stage.buy_minimum)+'?'+units(stage.buy_maximum)+' units ('+stage.buy_nodes+'/'+stage.nodes+' nodes)':'',stage.sell_nodes?'SELL '+units(stage.sell_minimum)+'?'+units(stage.sell_maximum)+' units ('+stage.sell_nodes+'/'+stage.nodes+' nodes)':''].filter(Boolean).join('; ')).join('. ')+'. Quantities are per decision node, not cumulative orders; branches are alternatives. These saved quantities are conditional, not instructions to trade now.';
     detail.append(later);
    }else if(Number(plan.future?.total_maximum)>1e-8){
     const later=document.createElement('p');later.className='profile-future-purchases';later.dataset.model=plan.model;later.dataset.policy=plan.key;later.textContent=prefix+' ? conditional later BUY: '+plan.future.stages.filter(s=>Number(s.maximum)>1e-8).map(s=>'Stage '+s.stage+' ('+s.date+'): '+units(s.minimum)+'?'+units(s.maximum)+' units').join('; ')+'. Saved conditional quantities, not instructions to buy now.';detail.append(later);
    }
   }
  }
  if(diagnostic){const detail=document.createElement('details');detail.className='profile-hypothetical-details';detail.innerHTML='<summary>Hypothetical asset-only sensitivity</summary>';notes.append(detail);const p=document.createElement('p');p.className='regime-asset-impact';p.textContent='Standardised addition: Current netSD '+fmt(diagnostic.current_netSD)+'; after adding '+diagnostic.add_units+' units (EUR '+diagnostic.add_value_EUR.toFixed(2)+') '+fmt(diagnostic.after_add_netSD)+'; change '+signed(diagnostic.add_delta)+'. Hypothetical diagnostic, not an executable order.';detail.append(p);}
  const metricNote=document.createElement('p');metricNote.className='profile-metric-scope-note';metricNote.textContent='Individual netSD, OUT and IN use the selected history. Rachev and Sortino in the table use the full training sample; technical indicators use the latest price history. A red attractiveness score fails your EUR 1,000 weekly market-turnover minimum; open the score for its liquidity breakdown. Portfolio sensitivity follows the selected portfolio, policy and history; the original Stochastic reference diagnostics are separately labelled.';notes.append(metricNote);
  // Section 1.1 displays the initial allocation. Possible later purchases are
  // explanatory notes, not an initial update and must not admit HOLD rows.
  if(plans.length){profile.dataset.signal=[...new Set(plans.map(z=>z.decision))].join(' ');profile.dataset.hasUpdate=String(plans.some(z=>z.change!==0));profile.dataset.netsdEffect=[...new Set(plans.map(z=>effect(z.impact?.delta??diagnostic?.add_delta??0)))].join(' ');}
  else{const changes=Object.values(data).flatMap(cases=>Object.entries(cases).filter(([key])=>policy==='ALL'||policy===key).map(([,b])=>(b.rows.find(z=>z.asset===asset)?.units??0)-currentHolding(asset,b)));profile.dataset.signal=[...new Set(changes.map(v=>v>0?'BUY':v<0?'SELL':'HOLD'))].join(' ');profile.dataset.hasUpdate=String(changes.some(v=>v!==0));if(diagnostic)profile.dataset.netsdEffect=effect(diagnostic.add_delta);}
  summary.textContent=asset+' \u2014 '+(assetInfo[asset]?.name??saved.name??asset)+(plans.length?' | current action: '+[...new Set(plans.map(z=>z.decision))].join(' / ')+' | allocation target '+(target??'\u2014')+' units':'');
  const laterPlans=plans.filter(p=>Number(p.future?.total_maximum)>1e-8);
  if(laterPlans.length){
   const laterText=laterPlans.map(p=>((scope==='ANY'||scope==='ALL')?p.model+' / ':'')+(policy==='ALL'?(p.key==='SALE'?'Sale: ':'No-sale: '):'')+(p.future.stages||[]).filter(s=>Number(s.maximum)>1e-8).map(s=>'stage '+s.stage+' ('+s.date+'): up to '+s.maximum+' additional units; common '+s.minimum).join('; ')).join(' / ');
   summary.textContent+=' | Conditional later BUY: '+laterText;
  }
  profile.dataset.futurePurchase=String(laterPlans.length>0);
  profileRenderKeys.set(profile,renderKey);
 };

 function currentHolding(asset,basket){return assetInfo[asset]?.current_units??basket.rows.find(z=>z.asset===asset)?.current_units??0;}
 function effect(delta){return delta>1e-10?'INCREASE':delta< -1e-10?'DECREASE':'UNCHANGED';}
 function drawBasket(){
  if(!host)return;
  const scope=document.querySelector('input[name="portfolio-scope"]:checked')?.value||'STOCHASTIC2';
  const policy=document.querySelector('input[name="sale-policy"]:checked')?.value||'ALL';
  host.replaceChildren();
  const cases=data[scope];
  const context=regimeData?.contexts[historyKey()],noteHost=document.querySelector('.regime-analysis-note'),comparison=document.querySelector('.regime-portfolio-comparison');
  if(context&&noteHost){noteHost.textContent=context.label+': '+context.observations+' training observations; reference denominator D='+context.denominator+'. '+(context.small_sample?'Small sample: results are exploratory and can be unstable. ':'')+'Retrospective historical regime labels; '+context.unclassified_training_observations+' training sessions have no common-market regime label and are excluded only from R1–R4. Full history retains all training observations; the 126 diagnostic observations are not used to fit portfolios. netSD compares invested holdings, excluding cash, consistently with the existing reference network. Only the netSD model is independently optimised for each regime; other model allocations remain their full-history results and are evaluated in the selected regime.';}
  if(context&&comparison){
   comparison.replaceChildren();const box=document.createElement('details'),title=document.createElement('summary');title.textContent='Initial allocation historical netSD comparison — '+context.label;box.append(title);const table=document.createElement('table');table.className='research-table';const head=table.createTHead().insertRow();['Portfolio','Policy','Historical netSD at initial allocation','Change vs Current','OUT','IN'].forEach(t=>{const c=document.createElement('th');c.textContent=t;head.append(c)});const body=table.createTBody();
   const baseline=body.insertRow();['Current','Existing holdings',context.current_netSD.toFixed(6),'0.000000','—','—'].forEach(v=>baseline.insertCell().textContent=v);
   for(const [model,policies] of Object.entries(regimeData.evaluations[historyKey()]))for(const [key,e] of Object.entries(policies)){const row=body.insertRow();[model,key,e.netSD.toFixed(6),(e.netSD-context.current_netSD).toFixed(6),e.OUT,e.IN].forEach(v=>row.insertCell().textContent=v);}
   box.append(table);comparison.append(box);
  }
  if(!cases)return;
  for(const [key,basket] of Object.entries(cases)){
   if(policy!=='ALL'&&policy!==key)continue;
   const box=document.createElement('details');box.open=false;
   const evaluated=evaluation(scope,key);
   const title=document.createElement('summary');title.textContent=scope+' · '+(key==='SALE'?'Sales allowed':'No sales')+' · '+(context?.label||'Full history')+' · invested EUR '+basket.total.toFixed(2)+' · cash EUR '+basket.cash.toFixed(2)+(evaluated?' · netSD '+evaluated.netSD.toFixed(6):'');box.append(title);
   const note=document.createElement('p');note.textContent=(scope!=='NETSD'&&historyKey()!=='FULL'?'Full-history allocation, evaluated in '+context.label+'. Its quantities were not reoptimised for this regime. ':'')+basket.status+' Profile quantities and execution decisions follow this portfolio; technical indicators describe the instrument.';box.append(note);
   if(basket.sector_exposure){const p=document.createElement('p'),top=basket.sector_exposure.reduce((a,b)=>a.maximum_weight>b.maximum_weight?a:b);p.className='sector-limit-note';p.textContent='Sector limit '+(100*basket.sector_limit).toFixed(0)+'% of total portfolio wealth including cash. Largest sector exposure upper bound: '+top.sector+' '+(100*top.maximum_weight).toFixed(2)+'%. Fund exposure uses the latest reported sector weights with conservative look-through; ambiguous or unreported allocations count toward every compatible sector. The limit applies to initial allocations and scenario recourse decisions; future price movements can change concentrations.';box.append(p);}
   const m=evaluated?.metrics??basket.metrics,stats=document.createElement('p');stats.textContent='Training fixed-allocation statistics ('+m.training_observations+' observations; cash at zero interest): mean/day '+m.mean_daily_percent.toFixed(4)+'%; '+(m.annualised_SD_percent==null?'conditional daily SD '+m.daily_SD_percent.toFixed(2)+'%':'annualised SD '+m.annualised_SD_percent.toFixed(2)+'%')+'; daily CVaR95 loss '+m.daily_CVaR95_loss_percent.toFixed(2)+'%; '+(m.maximum_drawdown_percent==null?'drawdown not computed from nonconsecutive regime days':'maximum drawdown '+m.maximum_drawdown_percent.toFixed(2)+'%')+'. Descriptive comparison, not a strategy backtest.';box.append(stats);
   const table=document.createElement('table');table.className='research-table';
   const head=table.createTHead().insertRow();['Instrument','Name','Current units','Target units','Change','Latest price (EUR)','Price date','Value (EUR)','Weight'].forEach(t=>{const c=document.createElement('th');c.textContent=t;head.append(c)});
   const body=table.createTBody();basket.rows.forEach(z=>{const row=body.insertRow();[z.asset,z.name,z.current_units,z.units,(z.change>0?'+':'')+z.change,z.price.toFixed(4),z.date,z.value.toFixed(2),(100*z.weight).toFixed(2)+'%'].forEach(v=>{row.insertCell().textContent=v})});box.append(table);host.append(box);
  }
 }
 document.querySelectorAll('input[name="portfolio-scope"],input[name="sale-policy"]').forEach(x=>x.addEventListener('change',drawBasket));drawBasket();
 if(historyFilter&&regimeData)historyFilter.addEventListener('change',()=>{
  data={...fullData,NETSD:regimeData.portfolios[historyKey()]};
  activeHistory=historyKey();
  document.querySelector('input[name="portfolio-scope"]:checked')?.dispatchEvent(new Event('change'));
 });
 document.querySelector('input[name="portfolio-scope"]:checked')?.dispatchEvent(new Event('change'));
}

(()=>{
 const panel=document.getElementById('purchase-cap-filter');if(!panel)return;
 const message=panel.querySelector('.purchase-cap-status'),inputs=[...panel.querySelectorAll('input')];
 const pairs={STOCHASTIC:['STOCHASTIC','stochA'],stochA:['STOCHASTIC','stochA'],STOCHASTIC2:['STOCHASTIC2','stoch2A'],stoch2A:['STOCHASTIC2','stoch2A']};
 const baskets=JSON.parse(document.getElementById('current-portfolio-baskets')?.textContent||'{}');
 function sync(){
  const scope=document.querySelector('input[name="portfolio-scope"]:checked')?.value,pair=pairs[scope];
  inputs.forEach(input=>{input.disabled=!pair;input.checked=!!pair&&(input.value==='A')===(scope===pair[1])});message.replaceChildren();
  if(!pair){message.textContent='Select Stochastic or Stochastic 2 to compare purchase-limit alternatives.';return}
  const uncapped=scope===pair[1];
  message.textContent=(uncapped?scope+' selected: both purchase-value caps removed.':'Standard '+scope+' selected: EUR 1,000 total and EUR 750 per asset per decision.')+' The 30% sector cap remains.';
  if(uncapped&&!baskets[scope]){
   message.textContent+=' This variant is not yet integrated into the main snapshot. No standard-model allocation is substituted. ';
   const a=document.createElement('a');a.href='current-sensitivity.html?model='+scope+'&policy=NO_SALE&asset=VLP1L';a.textContent='Open current variant results / calculation status';message.append(a);
  }
 }
 panel.addEventListener('change',e=>{
  if(e.target.name!=='purchase-cap-mode')return;
  const current=document.querySelector('input[name="portfolio-scope"]:checked')?.value,pair=pairs[current];if(!pair)return;
  const target=document.querySelector('input[name="portfolio-scope"][value="'+pair[e.target.value==='A'?1:0]+'"]');
  if(target){target.checked=true;target.dispatchEvent(new Event('change',{bubbles:true}))}sync();
 });
 document.addEventListener('change',e=>{if(e.target.name==='portfolio-scope')sync()});sync();
})();

(()=>{
 const host=document.querySelector('#selected-model-conditions .selected-model-contract'),settings=document.getElementById('selected-model-contracts');if(!host||!settings)return;
 const c=JSON.parse(settings.textContent),baskets=JSON.parse(document.getElementById('current-portfolio-baskets').textContent);
 const regimeElement=document.getElementById('regime-netsd-data'),regimes=regimeElement?JSON.parse(regimeElement.textContent):null;
 const euro=x=>'EUR '+Number(x).toLocaleString('en-US',{maximumFractionDigits:2});
 const names={STOCHASTIC:'Stochastic',STOCHASTIC2:'Stochastic 2',UPDATE2:'Update 2',UPDATE3:'Update 3',MARKOWITZ:'Markowitz',MINIMAX:'Minimax',ROBUST:'Robust',NETSD:'Historical netSD by regime',stochA:'stochA',stoch2A:'stoch2A'};
 const objectives={STOCHASTIC:'Penalised netSD of the complete probability-weighted four-week terminal-return distribution; heuristic joint-policy search.',STOCHASTIC2:'Penalised netSD of the complete probability-weighted four-week terminal-return distribution over all16000 C4 leaves; heuristic joint-policy search.',UPDATE2:'Penalised historical netSD; new purchases are limited to shares, while confirmed fund holdings may remain.',UPDATE3:'Penalised historical netSD; share and fund purchases are permitted.',MARKOWITZ:'Minimum historical portfolio variance, with a historical mean no lower than Current on equal account wealth.',MINIMAX:'Minimise the largest historical one-session portfolio loss, with the Current historical-mean floor.',ROBUST:'Minimise worst stressed CVaR95 minus 0.20 times stressed mean, with entropy and turnover penalties. Probability radius 0.12; nominal CVaR cap 4%; Current historical-mean floor.',NETSD:'Optimise the actual portfolio return distribution against the historical references for the selected history or regime, with candidate-dependent augmented-network normalisation.'};
 function paragraph(text){const p=document.createElement('p');p.textContent=text;host.append(p)}
 function render(){
  const scope=document.querySelector('input[name="portfolio-scope"]:checked')?.value||'STOCHASTIC2',policy=document.querySelector('input[name="sale-policy"]:checked')?.value||'NO_SALE';
  const history=document.querySelector('select[name="profile-history-regime"]'),label=history?.selectedOptions[0]?.textContent||'Full history';
  const summary=document.querySelector('#selected-model-conditions summary strong');
  summary.textContent='Model conditions: '+(names[scope]||scope)+' / '+(policy==='NO_SALE'?'No-sale':policy==='SALE'?'Sale':policy==='NO_INITIAL_SALES'?'No initial non-US sales':'Both policies')+' · '+(scope==='STOCHASTIC2'||scope==='stoch2A'?'4 decisions at weeks 0, 1, 2, 3; valuation week 4':scope==='STOCHASTIC'||scope==='stochA'?'2 decisions at weeks 0 and 2; valuation week 4':scope==='ALL'||scope==='ANY'?'multiple models':'one initial decision');
  host.replaceChildren();paragraph((names[scope]||scope)+' · '+(policy==='NO_SALE'?'No-sale':policy==='SALE'?'Sale':policy==='NO_INITIAL_SALES'?'No initial non-US sales':'Both sale policies')+' · '+label+'.');
  if(scope==='ALL'||scope==='ANY'){paragraph('This filter combines models; it does not define one joint investment policy. Select a single portfolio to see its schedule and conditions.');return}
  const weekly=scope==='STOCHASTIC2'||scope==='stoch2A',twoStage=scope==='STOCHASTIC'||scope==='stochA',uncapped=scope==='stochA'||scope==='stoch2A';
  paragraph(objectives[scope]||(weekly?objectives.STOCHASTIC2:objectives.STOCHASTIC));
  if(weekly||twoStage)paragraph('The objective uses only full-policy cumulative terminal returns and their exact scenario probabilities. Historical observations calibrate forecasts and the mean feasibility floor; they are not appended to terminal outcomes. The network denominator is recomputed for each portfolio, including every reference node incident edge. Penalties cover new-position count, effective position count, small new share positions, historical-dividend shortfalls and liquidity utilisation. The integer search has no global-optimality certificate.');
  if(weekly)paragraph('Four decision stages: '+c.weekly_steps.map(s=>'week '+(s/5)+' ('+s+' trading sessions)').join(', ')+'. Final valuation at week '+(c.valuation_step/5)+' ('+c.valuation_step+' sessions), with no trade at valuation. Decisions are one trading week apart; the final decision is one week before valuation. Only the observed market prefix is known at each decision. C4 branching:20 /20 /10 /4 continuations;1 /20 /400 /4,000 decision nodes and16,000 terminal outcomes. Four regime masses are preserved at every parent by weighted medoids.');
  else if(twoStage)paragraph('Two decision stages: week 0 and week '+(c.original_recourse_step/5)+' ('+c.original_recourse_step+' trading sessions after the initial decision). Final valuation at week '+(c.valuation_step/5)+' ('+c.valuation_step+' sessions), without a new trade. The original two-stage model assumes the complete representative scenario becomes known at its second decision; Stochastic 2 uses only observed prefixes.');
  else paragraph('One initial allocation decision; no optimised later-stage purchases or sales. Historical daily-return diagnostics are not a multi-stage forecast policy.');
  if(weekly||twoStage)paragraph('Week labels use five model business-date steps per week; a closed exchange retains its carried-forward price. '+(weekly?'Each decision':'Second-stage recourse')+' must satisfy the model historical-mean floor relative to holding Current plus cash on equal node wealth.');
  paragraph(uncapped?'Experimental alternative: neither the aggregate nor the per-asset purchase-value cap applies. Wealth, sector, cash and physical holding constraints remain.':'Purchase limits: at most '+euro(c.aggregate_cap_EUR)+' of aggregate GROSS purchases across all assets and '+euro(c.asset_cap_EUR)+' per asset at '+(weekly||twoStage?'EACH decision stage.':'the initial allocation.')+' Sales do not offset gross purchases or enlarge either limit.');
  paragraph('Total account wealth: '+euro(c.wealth_EUR)+', including cash. No borrowing or new cash contributions; unused cash is retained. Sector concentration: at most '+(100*c.sector_cap)+'% for new sector exposure at each decision. Passive price-driven excess may remain, but trades cannot increase its pre-trade EUR exposure; fund-sector look-through is retained. At most '+c.maximum_funds+' funds; quantities follow instrument-specific trading increments, including fractional US shares and confirmed fund precision. New share positions require at least 10 shares; new fund entries require at least EUR 300. Asset eligibility and physical liquidity bounds remain binding.');
  paragraph(policy==='NO_SALE'?'No-sale: non-US holdings cannot be sold. US shares may be sold at every decision, including the initial allocation; this applies to all variants.':policy==='SALE'?'Sale: sales are permitted at every model decision; neither technical SELL votes nor a negative price forecast is required.':'Sale and No-sale are separate alternatives, not one combined allocation.');
  paragraph('Purchases are selected by the optimisation objective; technical BUY votes and a positive conditional price forecast are not prerequisites.');
  paragraph(scope==='NETSD'?'The selected regime changes the historical sample used to optimise this netSD allocation. Diagnostic observations are excluded from fitting.':'The history/regime selector changes the historical evaluation context; it does not refit this model independently for each historical regime. Stochastic forecasts retain their fitted regime-conditioned scenario tree.');
  const description=(scope==='NETSD'?regimes?.portfolios[history?.value]?.[policy]:baskets[scope]?.[policy])?.status;if(description)paragraph('Implementation: '+description);
 }
 document.addEventListener('change',e=>{if(e.target.matches('input[name="portfolio-scope"],input[name="sale-policy"],select[name="profile-history-regime"]'))queueMicrotask(render)});render();
})();

document.addEventListener('toggle',event=>{if(event.target.tagName==='DETAILS'&&event.target.open)event.target.querySelectorAll('.dividend-explorer').forEach(initialiseDividendExplorer)},true);
