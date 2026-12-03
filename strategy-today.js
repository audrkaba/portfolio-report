(()=>{
'use strict';
const NS='http://www.w3.org/2000/svg';
function today(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`;}
function update(date=today()){const [year,month,day]=date.split('-').map(Number);
 document.querySelectorAll('.strategy-today-chart').forEach(box=>{const data=JSON.parse(box.dataset.axes);const svg=box.querySelector('svg');svg.replaceChildren();
 for(const a of data.axes){let value,label=date;
 if(a.kind==='month'){const days=new Date(Date.UTC(year,month,0)).getUTCDate();value=month-.5+(day-.5)/days;label=date.slice(5);}
 else{const y=a.year||year;const max=new Date(Date.UTC(y,month,0)).getUTCDate();value=Date.UTC(y,month-1,Math.min(day,max))/86400000;if(a.year)label=date.slice(5)+' (calendar)';}
 const fraction=(value-a.limits[0])/(a.limits[1]-a.limits[0]);if(fraction<0||fraction>1)continue;
 const x=a.box[0]+fraction*a.box[2],y=a.box[1],h=a.box[3];const line=document.createElementNS(NS,'line');for(const [k,v] of Object.entries({x1:x,x2:x,y1:y,y2:y+h,stroke:'#a600bd','stroke-width':1.6,'stroke-dasharray':'5 3','vector-effect':'non-scaling-stroke'}))line.setAttribute(k,v);svg.append(line);
 const text=document.createElementNS(NS,'text');text.setAttribute('x',x+(fraction>.82?-4:4));text.setAttribute('y',y+h-7);text.setAttribute('text-anchor',fraction>.82?'end':'start');text.setAttribute('font-size','12');text.setAttribute('fill','#87009b');text.setAttribute('paint-order','stroke');text.setAttribute('stroke','white');text.setAttribute('stroke-width','3');text.textContent=label;svg.append(text);
 }box.dataset.markerDate=date;const note=box.querySelector('.strategy-today-note');note.textContent='Calendar marker: '+date+' (Europe/Vilnius). Historical panels mark the same month/day; monthly points represent whole months. The marker does not add price observations or refresh this archived study.';
 });return date;}
window.strategyToday={update,today};update();setInterval(()=>update(),60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
})();
