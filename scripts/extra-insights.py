"""Build the additional Trading strategy panels from verified local observations."""
from insight_notes import note
from pathlib import Path
import csv,json,statistics as st,datetime as dt,bisect,re
from html import escape as esc
from lxml import html
D=Path('../daily/today/runtime/data')
def read(f):return json.loads(Path(f).read_bytes())
def csvrows(f):return list(csv.DictReader(open(f,encoding='utf-8-sig')))
universe=read('asset-event-timeline.json')['assets']
stocks={x['asset']:x for x in csvrows('stock_attractiveness.csv') if x['asset'] not in universe}
prices=csvrows(D/'full_universe/share_prices.csv')
reg={x['asset']:x for x in csvrows(D/'full_universe/registry.csv')}
events={k:{} for k in stocks}
today=dt.date.today()
for row in csvrows(D/'dividend_yield_events.csv'):
 if row['asset'] in events:events[row['asset']][row['date']]=('Ex-dividend','')
for row in csvrows(D/'stock_company_events.csv'):
 if row['asset'] in events:events[row['asset']][row['effective_date']]=(row['event_type'],row['url'])
for f in (D/'asset_event_calendar').glob('baltic-calendar*.html'):
 for row in html.fromstring(f.read_bytes()).xpath('//tr'):
  cells=[' '.join(t.text_content().split()) for t in row.xpath('./td')]
  if len(cells)<3 or not cells[1]:continue
  k=cells[1].split()[-1]
  if k not in stocks or not re.fullmatch(r'\d\d\.\d\d\.\d{4}',cells[0]):continue
  date=dt.datetime.strptime(cells[0],'%d.%m.%Y').date().isoformat()
  events[k][date]=(cells[2],next(iter(row.xpath('.//a/@href')),''))
if 'US_GEV' in events:events['US_GEV']['2026-10-28']=('Q3 earnings','https://www.gevernova.com/news/press-releases/ge-vernova-announce-third-quarter-2026-financial-results-october-28')
if 'US_SUNB' in events:events['US_SUNB']['2026-12-18']=('Dividend record date','https://ir.sunbeltrentals.com/news-events/press-releases/detail/172/sunbelt-rentals-reports-record-second-quarter-results-and-raises-full-year-fiscal-2027-guidance')
targets=read('insight-targets.json')
def table(head,rows):
 return '<div style="overflow:auto"><table style="width:100%;table-layout:auto"><thead><tr>'+''.join('<th style="writing-mode:horizontal-tb;white-space:normal">'+esc(x)+'</th>' for x in head)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+str(c)+'</td>' for c in r)+'</tr>' for r in rows)+'</tbody></table></div>'
def pct(x):return f'{100*x:+.1f}%'
def link(u,t):return f'<a href="{esc(u)}">{esc(t)}</a>' if u.startswith('https://') else esc(t)
def panel(k,x):
 p={r['date']:float(r[k]) for r in prices if r.get(k) and float(r[k])>0}
 d=sorted(p);v=[p[t] for t in d]
 src='https://nasdaqbaltic.com/statistics/en/instrument/'+reg[k]['isin']+'/historical' if not k.startswith('US_') else ''
 out='<p>'+link(src,k)+' Â· '+esc(x['name'])+' Â· Weekly liquidity: '+esc(x['liquidity_status'])+'.</p>'
 if x['excluded_from_portfolio']=='True':out+='<p>Comparison only. Excluded from purchases in the screening snapshot.</p>'
 if len(v)>60:
  a=v[-1];m=a/v[-21]-1;l=a/v[-61]-1
  desc=('Both periods show gains.' if min(m,l)>0 else 'Both periods show losses.' if max(m,l)<0 else 'The recent move runs against the longer trend.' if m*l<0 else 'At least one comparison is flat.')
  out+=f'<p><b>EUR {a:.4f} Â· {d[-1]}</b> &nbsp; {pct(m)} over 20 observations and {pct(l)} over 60. {desc} The last 60 closes ranged from EUR {min(v[-60:]):.4f} to {max(v[-60:]):.4f}.</p>'
  z=[]
  for n in (5,10,20,60):
   paths=[v[i:i+n+1] for i in range(len(v)-1-n,-1,-n)]
   ret=[t[-1]/t[0]-1 for t in paths];N=len(ret)
   prob=lambda b:f'{b}/{N} ({(b+1)/(N+2):.0%})'
   z.append([n,pct(st.median(ret)),prob(sum(t>0 for t in ret)),prob(sum(max(t)>=1.05*t[0] for t in paths)),prob(sum(t>=.05-1e-12 for t in ret)),prob(sum(min(t)<=.95*t[0] for t in paths))])
  out+='<h4>Historical price paths</h4>'+table(['Steps','Median return','End higher','Reach +5%','End â‰¥ +5%','Reach âˆ’5%'],z)
  out+=f'<p>{d[0]} to {d[-1]}. Counts use non-overlapping return windows of consecutive recorded EUR prices, working backwards from the last close. Parentheses show the Beta(1,1) estimate (hits + 1)/(windows + 2). The thresholds for this close are EUR {a*1.05:.4f} and EUR {a*.95:.4f}. Small samples and infrequent trades limit reliability. No dividend adjustment or financial conditioning.</p>'
  z=[]
  for year in range(today.year-5,today.year):
   t=today.replace(year=year,day=28 if today.month==2 and today.day==29 else today.day)
   i=bisect.bisect_right(d,str(t))-1
   if i<0 or (t-dt.date.fromisoformat(d[i])).days>5:continue
   z.append([d[i]]+[pct(v[bisect.bisect_right(d,str(t+dt.timedelta(days=n)))-1]/v[i]-1) for n in [10,20,41,69]])
  out+='<h4>Same season in earlier years</h4>'+(table(['Anchor','+10 days','+20 days','+41 days','+69 days'],z) if z else '<p>No earlier matching season in the price series.</p>')
 else:out+='<p>No usable closing history in the exchange data. Price changes and probabilities are unavailable.</p>'
 scores={s:float(x[s]) for s in ['quality','valuation','technical'] if x[s]}
 if scores:out+='<p>Screening scores out of 100, strongest first: '+', '.join(f'{s} {scores[s]:.1f}' for s in sorted(scores,key=scores.get,reverse=True))+'. These scores are not price probabilities.</p>'
 z=[]
 for t,(event,url) in sorted(events[k].items()):
  i=bisect.bisect_left(d,t)
  z.append([t,link(url,event)]+[pct(v[i+n-1]/v[i-1]-1) if i and i+n<=len(v) and (dt.date.fromisoformat(d[i])-dt.date.fromisoformat(t)).days<=5 else 'â€”' for n in [5,10]])
 out+='<h4>Selected events and price changes from the preceding close</h4>'+(table(['Date','Event','5 observations','10 observations'],z) if z else '<p>No verified event in this snapshot.</p>')
 calls=targets.get(k,{}).get('rows',[])
 out+='<h4>Analyst targets</h4>'+(table(['Analyst','Firm','Rating','Target (USD)','Date'],[[esc(c) for c in row] for row in calls])+link(targets[k]['url'],'Source and revisions') if calls else '<p>No verified analyst target in this snapshot.</p>')
 return note(k,d,v)+out
cards={k:panel(k,x) for k,x in sorted(stocks.items())}
print(len(cards),sum('Historical price paths' in v for v in cards.values()),sum('No earlier' in v for v in cards.values()))
block='<details id="extra-stock-insights"><summary>Trading strategy Â· Insights for additional shares</summary>'+''.join(f'<details id="insight-{k}"><summary>{k} Â· {esc(stocks[k]["name"])}</summary>{body}<p><a href="stock_attractiveness.html#{k}">Attractiveness breakdown</a> Â· <a href="#insights-methodology">4.2 Methodology</a></p></details>' for k,body in cards.items())+'</details><!-- end extra-stock-insights -->'
Path('scripts/extra-insights.html').write_bytes(block.encode())
f=Path('stock_attractiveness.html');s=f.read_bytes().decode()
for k in cards:
 marker=f'<section id="{k}">'
 assert s.count(marker)==1,k
 if f'href="index.html#insight-{k}"' not in s:
  i=s.index('</h2>',s.index(marker))+5
  s=s[:i]+f'<p><a href="index.html#insight-{k}">Trading strategy Â· Insights</a></p>'+s[i:]
f.write_bytes(s.encode())
