(()=>{'use strict';
const loaded=new WeakSet();
function show(frame){
 if(loaded.has(frame))return;loaded.add(frame);
 const section=frame.dataset.savedSection;
 frame.addEventListener('load',()=>{
  try{
   const doc=frame.contentDocument,win=frame.contentWindow;
   let target=doc.getElementById(section);if(!target)throw Error('Saved section missing');
   const heading=frame.dataset.savedHeading;
   if(heading){const match=[...target.querySelectorAll('details')].find(e=>e.querySelector(':scope > summary')?.textContent.trim()===heading);if(match)target=match;}
   const style=doc.createElement('style');style.textContent='[data-saved-outside]{display:none!important}[data-saved-container]{display:block!important;width:100%!important;max-width:none!important;min-height:0!important;height:auto!important;margin:0!important;padding:0!important}html,body{margin:0!important;padding:0!important;min-height:0!important}';doc.head.append(style);
   for(let node=target;node&&node!==doc.body;node=node.parentElement){
    const parent=node.parentElement;if(!parent)break;
    for(const sibling of parent.children)if(sibling!==node&&!['SCRIPT','STYLE','LINK'].includes(sibling.tagName))sibling.setAttribute('data-saved-outside','');
    parent.setAttribute('data-saved-container','');if(parent.tagName==='DETAILS')parent.open=true;
   }
   if(target.tagName==='DETAILS'){target.open=true;target.querySelector(':scope > summary')?.setAttribute('data-saved-outside','');}win.scrollTo(0,0);
   let queued=false;
   const resize=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;const height=Math.ceil(Math.max(target.getBoundingClientRect().bottom+win.scrollY,doc.body.scrollHeight));if(height>0&&Math.abs(parseFloat(frame.style.height||'0')-height)>2)frame.style.height=(height+12)+'px';});};
   new win.ResizeObserver(resize).observe(target);doc.addEventListener('toggle',resize,true);doc.addEventListener('load',resize,true);win.addEventListener('resize',resize);resize();setTimeout(resize,500);setTimeout(resize,1800);
   win.dispatchEvent(new win.Event('resize'));frame.dataset.savedReady='true';
  }catch(error){frame.dataset.savedReady='failed';const p=document.createElement('p');p.textContent='The saved section could not be displayed. ';const a=document.createElement('a');a.href=frame.dataset.savedSrc;a.textContent='Open the complete report';p.append(a);frame.replaceWith(p);}
 },{once:true});
 frame.loading='eager';frame.src=frame.dataset.savedSrc;
}
function scan(root=document){for(const frame of root.querySelectorAll('iframe.saved-complete-section')){const host=frame.closest('details');if(!host||host.open)show(frame);}}
document.addEventListener('toggle',event=>{if(event.target.tagName==='DETAILS'&&event.target.open)scan(event.target)},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>scan());else scan();
})();
