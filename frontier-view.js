(()=>{
'use strict';
let active=null;
const height=(plot,normal)=>plot.closest('dialog.frontier-expanded')?Math.max(260,innerHeight-130):normal;
function attach(panel,resize,title='Expanded interactive chart'){
 if(panel.dataset.frontierExpand)return;panel.dataset.frontierExpand='yes';
 const button=document.createElement('button');button.type='button';button.className='frontier-expand';button.textContent='Expand chart';button.setAttribute('aria-haspopup','dialog');panel.prepend(button);
 button.addEventListener('click',()=>{
  if(active)active.close();
  const placeholder=document.createComment('Frontier chart position');panel.before(placeholder);
  const dialog=document.createElement('dialog');dialog.className='frontier-expanded';dialog.setAttribute('aria-label',title);
  const close=document.createElement('button');close.type='button';close.className='frontier-close';close.textContent='Close expanded chart (Esc)';
  const content=document.createElement('div');content.className='frontier-expanded-content';dialog.append(close,content);document.body.append(dialog);content.append(panel);button.hidden=true;
  const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
  const update=()=>requestAnimationFrame(()=>resize());
  const finish=()=>{placeholder.replaceWith(panel);button.hidden=false;dialog.remove();document.body.style.overflow=oldOverflow;removeEventListener('resize',update);active=null;resize();button.focus({preventScroll:true})};
  dialog.addEventListener('close',finish,{once:true});close.addEventListener('click',()=>dialog.close());active={panel,close:()=>dialog.close()};dialog.showModal();close.focus();addEventListener('resize',update);update();
 });
}
function keepView(plot,layout){
 if(plot.layout?.uirevision===layout.uirevision)for(const axis of ['xaxis','yaxis']){const old=plot.layout[axis];if(old?.range)layout[axis]={...layout[axis],range:[...old.range],autorange:old.autorange??false}}
 return layout;
}
window.FrontierView={attach,height,keepView,closeWithin(host){if(active&&host.contains(active.panel))active.close()}};
})();
