(()=>{'use strict';
 function revealFigure(chapter){
  if(!chapter.open)return;
  const heading=[...chapter.querySelectorAll('summary')].find(n=>/^Figure\s+2\.e\./i.test(n.textContent.trim()));
  if(!heading)return;
  for(let panel=heading.parentElement;panel&&panel!==chapter;panel=panel.parentElement)if(panel.tagName==='DETAILS')panel.open=true;
 }
 function init(){const chapter=document.getElementById('analytics-2');if(!chapter)return;chapter.addEventListener('toggle',()=>revealFigure(chapter));revealFigure(chapter);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
