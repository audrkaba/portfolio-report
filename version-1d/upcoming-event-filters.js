(()=>{'use strict';
function vilniusToday(){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const get=type=>parts.find(p=>p.type===type).value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
function start(host){
 if(host.dataset.filtersReady)return;
 host.dataset.filtersReady='true';
 const boxes=[...host.querySelectorAll('input[data-event-filter]')],note=host.querySelector('[data-event-filter-count]'),empty=host.querySelector('[data-event-filter-empty]');
 function endDate(row){
  if(row.dataset.eventEnd)return row.dataset.eventEnd;
  const dates=row.cells[0]?.textContent.match(/\d{4}-\d{2}-\d{2}/g)||[];
  return dates.at(-1)||row.dataset.eventDate||'';
 }
 function apply(){
  const today=vilniusToday(),chosen=new Set(boxes.filter(b=>b.checked).map(b=>b.value));
  const upcoming=[...host.querySelectorAll(':scope > table > tbody > tr')],main=new Set(upcoming);
  for(const row of host.querySelectorAll('[data-event-asset]')){
   const matches=chosen.has('all')||(chosen.has('current')&&row.dataset.inCurrent==='true')||(chosen.has('future')&&row.dataset.inFutureBuy==='true');
   const datedFuture=!main.has(row)||(endDate(row)!==''&&endDate(row)>=today);
   row.hidden=!(matches&&datedFuture);
  }
  const future=upcoming.filter(row=>endDate(row)!==''&&endDate(row)>=today),shown=future.filter(row=>!row.hidden).length;
  note.textContent=shown+' of '+future.length+' upcoming events';
  empty.hidden=shown>0;host.dataset.calendarDate=today;
 }
 for(const box of boxes)box.addEventListener('change',()=>{
  if(box.value==='all'&&box.checked){for(const other of boxes)if(other!==box)other.checked=false;}
  else if(box.value!=='all'&&box.checked){const all=boxes.find(b=>b.value==='all');if(all)all.checked=false;}
  apply();
 });
 host.addEventListener('toggle',()=>{if(host.open)apply()});
 window.addEventListener('focus',apply);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)apply()});
 setInterval(()=>{if(!document.hidden&&host.open)apply()},300000);
 apply();
}
document.querySelectorAll('#upcoming-events').forEach(start);
})();
