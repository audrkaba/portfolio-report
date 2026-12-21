"""Build the interpretation from the same origin as the displayed closing price."""
import json,statistics as st,datetime as dt
from pathlib import Path
def load(p):return json.loads(Path(p).read_bytes())
secondary={"US_AMAT":["2027-02-18","https://www.tipranks.com/stocks/amat/earnings"],"US_AMT":["2027-02-23","https://www.marketbeat.com/stocks/NYSE/AMT/earnings/"],"US_APP":["2027-02-10","https://www.marketbeat.com/stocks/NASDAQ/APP/earnings/"],"US_AVGO":["2027-03-03","https://moments.market/earnings/avgo"],"US_BRK_B":["2027-02-22","https://www.tipranks.com/stocks/brk.b/earnings"],"US_COST":["2027-03-04","https://finance.yahoo.com/calendar/earnings?symbol=COST"],"US_DE":["2027-02-18","https://www.marketbeat.com/stocks/NYSE/DE/Earnings/"],"US_EQIX":["2027-02-10","https://www.marketbeat.com/stocks/NASDAQ/EQIX/earnings/"],"US_HD":["2027-02-23","https://www.marketbeat.com/stocks/NYSE/HD/earnings/"],"US_HUM":["2027-02-10","https://www.marketbeat.com/stocks/NYSE/HUM/earnings/"],"US_KOF":["2027-02-23","https://www.marketbeat.com/stocks/NYSE/KOF/earnings/"],"US_MCO":["2027-02-17","https://www.marketbeat.com/stocks/NYSE/MCO/earnings/"],"US_MU":["2027-03-24","https://www.phoenix.trade/markets/MU/earnings"],"US_SO":["2027-02-18","https://www.tipranks.com/stocks/so/earnings"],"US_WCN":["2027-02-10","https://www.marketbeat.com/stocks/NYSE/WCN/earnings/"]}
def build():
 doc=load('seasonal-insights.json')
 financials=load('profile-fundamentals.json')
 coverage=load('insight-coverage.json')
 calendar=load('upcoming-events.json')['events']
 today=str(dt.date.today())
 for k,x in doc['assets'].items():
  v=coverage.get(k,{})
  j=load('../daily/today/runtime/data/forecast_comparison/'+k+'.json')['data']
  x.pop('outlook',None)
  if j['origin']==x['date'] and abs(j['last_price']-x['price'])<=.00005001:
   methods=[m for m in j['models'] if m.get('values') and m['status']=='OK']
   chosen=[[m['label'].replace(chr(183),'-'),m['values'][-1],m['test_MAE_pp']] for m in methods if m.get('selected')]
   regimes={a:b['Regime-weighted central'][-1] for a,b in j['scenarios'].items() if a!='FULL' and 'Regime-weighted central' in b}
   values=[m['values'][-1] for m in methods if 'No change' not in m['label']]
   if len(chosen)==2 and regimes.get('CURRENT') and values:
    x['outlook']=dict(end=j['dates'][-1],chosen=chosen,regimes=regimes,up=sum(y>j['last_price'] for y in values),total=len(values),median=st.median(values))
  f=financials[k];x['evidence']={n:f[n] for n in ('unit','url','watch','rows')}
  x['external']=v
  events={}
  def insert(date,title,url,status):
   if k=='TSM1T' and date=='2027-02-26' and title=='Audited annual report':return
   if date>=today and url.startswith('https://'):
    events.setdefault((date,title.lower()),[date,title,url,status])
  official={
   'CPA1T':('b30e62b7b55f23ca8306dcffd09fae310','02-18'),
   'LHV1T':('b70f4940cb222c178395206ac01351c24','02-09'),
   'ARC1T':('b536b7cbe2540e8c3c5007580c38516f2','02-25'),
   'PKG1T':('ba068c23818d3d6b9a1b5e59fa2ea1a6a','02-26'),
   'TEL1L':('ba2032c01208b18ac8f99d2dcc5207151','01-28')}
  if k in official:
   key,md=official[k]
   src='https://view.news.eu.nasdaq.com/view?id='+key+'&lang=en&src=listed'
   insert('2027-'+md,'Earnings',src,'Issuer calendar')
   if k=='LHV1T':insert('2027-02-16','Financial plan and January results',src,'Issuer calendar')
  if k=='US_JPM':insert('2027-01-14','Earnings','https://www.jpmorganchase.com/ir/news/2026/jpmc-to-host-fourth-quarter-and-full-year-2026-earnings-call','Issuer calendar')
  for e in calendar:
   if e['asset']==k and e.get('date_precision','day')=='day':insert(e['date'],e['type'],e.get('url') or '',e.get('status') or 'Calendar')
  for date,title,url in x['next']:insert(date,title,url,'Calendar')
  if k=='VLP1L':
   for date,title in [('2027-01-10','December sales'),('2027-02-10','January sales'),('2027-02-26','Earnings'),('2027-04-09','Audited results')]:
    insert(date,title,'https://view.news.eu.nasdaq.com/view?id=b3261edc0ca3d748c4855ef379651b278&lang=en&src=listed','Issuer calendar')
  if k=='ROE1L':
   insert('2027-04-01','Planned launch of housing renovation fund, subject to investor agreements','https://view.news.eu.nasdaq.com/view?id=bcf740c2d2b4b84163db1d44e0834c5a9&lang=lt&src=listed','Issuer plan')
  if k=='SAF1R':insert('2027-02-10','Earnings','https://view.news.eu.nasdaq.com/view?id=b2738d38d7ffa1319bfd8e2bd82c7b071&lang=en&src=listed','Issuer calendar')
  estimate=secondary.get(k,(v.get('estimate',''),v.get('url','')))
  if not any('earnings' in t or 'financial results' in t for d,t in events):
   insert(estimate[0],'Earnings',estimate[1],'Estimate only')
  x['calendar']=sorted(events.values())
 Path('seasonal-insights.json').write_bytes(json.dumps(doc,ensure_ascii=False,allow_nan=False).encode())
if __name__=='__main__':build()
