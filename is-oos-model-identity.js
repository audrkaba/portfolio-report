(function () {
  'use strict';
  function parse(name) {
    const raw=String(name),prefix=raw.includes('[observed-prefix]');
    const parts=raw.replace(/\s*\[observed-prefix\]/g,'').split(' / ');
    const search=parts[2]||'',method=parts[3]||'';
    return {raw,model:parts.slice(0,2).join(' / '),
      evaluation:prefix?'Conditional policy using observed history':search?'Inner-selected research configuration':'Initial allocation',
      search:search==='archive'?'Saved candidate archive':search==='stochastic'?'New stochastic search':'Native policy',
      method:method==='EPS'?'Epsilon-constraint':method==='WS'?'Weighted sum':'Original objective'};
  }
  function configuration(name) {
    const x=parse(name);
    if(x.raw==='Current')return 'Frozen research inventory';
    return x.search==='Native policy'?x.evaluation:[x.search,x.method].join(' · ');
  }
  function expand(heads,rows) {
    const i=heads.findIndex(h=>h==='Portfolio'||h==='Causal nested strategy');
    if(i<0)return {heads,rows};
    const names=[...heads];names.splice(i,1,'Model / sale policy','Evaluation / search','Optimisation method');
    return {heads:names,rows:rows.map(row=>{const x=parse(row[i]),r=[...row];r.splice(i,1,x.model,x.raw==='Current'?'Frozen research inventory':x.search==='Native policy'?x.evaluation:x.search,x.method);return r;})};
  }
  const pickers={};
  function options(id,names) {
    if(!['portfolio','corrPortfolio'].includes(id))return;
    const select=document.getElementById(id),label=select.closest('label');
    const entries=names.map((name,i)=>({name,value:id==='portfolio'?String(i):name,model:parse(name).model}));
    if(id==='corrPortfolio')entries.unshift({name:'All named portfolios pooled',value:'ALL pooled',model:'All configurations pooled'});
    const model=document.createElement('select');model.id=id+'Model';model.setAttribute('aria-label',id==='portfolio'?'Model and sale policy':'Correlation model and sale policy');
    const wrapper=document.createElement('label');wrapper.append(document.createTextNode(id==='portfolio'?'Model / sale policy ':'Correlation model / sale policy '),model);label.before(wrapper);
    if(label.firstChild?.nodeType===Node.TEXT_NODE)label.firstChild.textContent=id==='portfolio'?'Research configuration ':'Correlation configuration ';
    for(const name of [...new Set(entries.map(x=>x.model))])model.add(new Option(name,name));
    function render(value){
      select.replaceChildren();
      for(const row of entries.filter(x=>x.model===model.value))select.add(new Option(row.value==='ALL pooled'?'All configurations pooled':configuration(row.name),row.value));
      if(value!==undefined&&[...select.options].some(o=>o.value===String(value)))select.value=String(value);
    }
    model.onchange=()=>{render();select.dispatchEvent(new Event('change'));};
    render();pickers[id]={model,render,entries};
  }
  function choose(id,value){const p=pickers[id],row=p?.entries.find(x=>x.value===String(value));if(!row)return;p.model.value=row.model;p.render(value);}
  window.OOSModelIdentity={parse,configuration,expand,options,choose};
})();
