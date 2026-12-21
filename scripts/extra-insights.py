"""Keep the Insights menu, profile links and methodology in sync with generated readings."""
import json,re
from pathlib import Path
def sync():
 assets=json.loads(Path('seasonal-insights.json').read_bytes())['assets']
 keys=sorted(assets)
 page=Path('index.html')
 text=page.read_bytes().decode()
 for k in keys:
  assert 'data-asset="'+k+'"' in text,k
 js=Path('strategy-today.js')
 s=js.read_bytes().decode()
 s=re.sub(r'const eligibleInsights=new Set\(.*?\);\n','',s)
 marker="for(const t of document.querySelectorAll('.asset-event-timeline[data-asset]')){"
 assert s.count(marker)==1
 s=s.replace(marker,'const eligibleInsights=new Set('+json.dumps(keys)+');\n'+marker)
 if 'if(!eligibleInsights.has(t.dataset.asset))continue;' not in s:
  s=s.replace(marker,marker+'\n if(!eligibleInsights.has(t.dataset.asset))continue;')
 js.write_bytes(s.encode())
 # Replace the former comparison-only panels with a compact directory of eligible readings.
 from html import escape
 import csv
 names={x['asset']:x['name'] for x in csv.DictReader(open('stock_attractiveness.csv',encoding='utf-8-sig'))}
 block='<details id="extra-stock-insights"><summary>Trading strategy · Insights by company</summary>'
 for us,title in [(False,'Baltic shares'),(True,'US-listed shares')]:
  block+='<h4>'+title+'</h4><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">'
  block+=''.join(f'<a href="#insight-{k}">{k} · {escape(names[k])}</a>' for k in keys if k.startswith('US_')==us)+'</div>'
 block+='</details><!-- end extra-stock-insights -->'
 Path('scripts/extra-insights.html').write_bytes(block.encode())
 text,n=re.subn('<details id="extra-stock-insights">.*?<!-- end extra-stock-insights -->',lambda _:block,text,flags=re.S)
 assert n==1
 page.write_bytes(text.encode())
 f=Path('stock_attractiveness.html')
 s=f.read_bytes().decode()
 s=re.sub(r'<p><a href="index.html#insight-[^"]+">.*?</a></p>','',s)
 for k in keys:
  i=s.index('</h2>',s.index(f'<section id="{k}">'))+5
  s=s[:i]+f'<p><a href="index.html#insight-{k}">Trading strategy · Insights</a></p>'+s[i:]
 assert s.count('index.html#insight-')==len(keys)
 f.write_bytes(s.encode())
if __name__=='__main__':sync()
