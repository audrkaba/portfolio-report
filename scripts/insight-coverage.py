from pathlib import Path
import subprocess,re,html,json,time,datetime as dt
from concurrent.futures import ThreadPoolExecutor
today=dt.date.today()
p=Path('insight-coverage.json')
old=json.loads(p.read_bytes()) if p.exists() else {}
def get(a):
 us=a.startswith('US_')
 path='stocks/'+a[3:].lower().replace('_','.') if us else 'quote/'+dict(L='vse',T='tal',R='ris')[a[-1]]+'/'+a
 url='https://stockanalysis.com/'+path+'/statistics/'
 try:
  time.sleep(.65)
  raw=subprocess.check_output(['curl.exe','-fsSL','--max-time','14',url]).decode()
  t=' '.join(html.unescape(re.sub('<[^>]+>',' ',raw)).split())
  m=re.search(r'Earnings Date ([A-Z][a-z]{2} \d{1,2}, \d{4})',t)
  date=dt.datetime.strptime(m[1],'%b %d, %Y').date() if m else None
  z=re.search(r'Price Target \$?([\d,.]+) Price Target Difference .*? Analyst Consensus (.{1,24}?) Analyst Count (\d+)',t)
  if 'Earnings Date' not in t and not z:raise ValueError('missing statistics')
  item=dict(url=url,checked=str(today))
  if date and date>=today:item['estimate']=str(date)
  if z and int(z[3])>0:item.update(target=float(z[1].replace(',','')),rating=z[2],count=int(z[3]))
  return a,item
 except Exception as exc:
  print(a,str(exc)[:65],flush=True)
  return a,old.get(a,dict(url=url))
if __name__=='__main__':
 keys=sorted(json.loads(Path('seasonal-insights.json').read_bytes())['assets'])
 with ThreadPoolExecutor(2) as pool:out=dict(pool.map(get,keys))
 print(len(out),sum('target' in x for x in out.values()),sum('estimate' in x for x in out.values()))
 if any('checked' in x for x in out.values()):p.write_text(json.dumps(out,indent=1),'utf8')