(()=>{'use strict';
 const version='POSITION_MIN_001_AND_REFERENCE_ONLY_ELIGIBILITY_V1',section=document.getElementById('analytics-1-1');if(!section)return;
 let certified=false;
 function show(){
  const scope=document.querySelector('input[name="portfolio-scope"]:checked')?.value||'CURRENT';let note=document.getElementById('investment-policy-scope');
  if(!note){note=document.createElement('p');note.id='investment-policy-scope';note.className='scientific-scope-note';const footer=document.getElementById('report-supporting-links');if(!footer)return;footer.append(note)}
  note.hidden=certified||scope==='CURRENT';note.replaceChildren();note.append(document.createTextNode('Saved allocations use the rules before 11 December 2026 and are not certified under the new 0.1% minimum-position and trading-eligibility policy. '));const a=document.createElement('a');a.href='investment-rules.html';a.textContent='Current rules and excluded purchase candidates';note.append(a);
 }
 document.addEventListener('change',e=>{if(e.target.matches('input[name="portfolio-scope"]'))show()});show();
 Promise.all([fetch('current-policy-validation.json',{cache:'no-store'}).then(r=>r.ok?r.json():null),fetch('interactive/corrected-tree/manifest.json',{cache:'no-store'}).then(r=>r.json())]).then(([p,m])=>{certified=!!(p?.passed&&p.policy_version===version&&p.model_input_hash===m.input_hash);show()}).catch(()=>show());
})();
