(()=>{'use strict';
const number=/^[+\-\u2212]?(?:\d[\d ,]*(?:\.\d+)?|\.\d+)(?:e[+\-]?\d+)?(?:%| pp| EUR| USD)?$/i;
const pending=new Set();let timer;
function colour(c){if(c.querySelector('table,svg,mjx-container'))return;const text=c.textContent.trim();if(!number.test(text))return;const value=Number(text.replace(/\u2212/g,'-').replace(/[, ]/g,'').replace(/(?:%|pp|EUR|USD)$/i,''));if(!Number.isFinite(value))return;const marked=c.dataset.numericSign||/better|worse/.test(c.className)||/^[+\-\u2212]/.test(text);const sign=value<0?'negative':marked?(value>0?'positive':'zero'):null;if(sign&&c.dataset.numericSign!==sign)c.dataset.numericSign=sign;}
function flush(){timer=null;for(const t of pending)if(t.isConnected)for(const c of t.querySelectorAll('td'))colour(c);pending.clear();}
function queue(t){if(t){pending.add(t);timer??=setTimeout(flush,150);}}
function initial(){for(const t of document.querySelectorAll('table'))pending.add(t);flush();}
new MutationObserver(records=>{for(const r of records){const e=r.target.nodeType===1?r.target:r.target.parentElement;if(!e||e.closest('svg,mjx-container,.js-plotly-plot,script,style'))continue;const table=e.closest('table');if(table)queue(table);for(const n of r.addedNodes)if(n.nodeType===1){if(n.matches('table'))queue(n);else if(!n.matches('svg,mjx-container,.js-plotly-plot'))for(const t of n.querySelectorAll('table'))queue(t);}}}).observe(document.documentElement,{subtree:true,childList:true,characterData:true});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initial);else initial();})();
