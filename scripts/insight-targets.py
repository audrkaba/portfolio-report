"""Refresh public dated USD analyst targets. Run from the site root."""
from pathlib import Path
import subprocess,re,html,json,time,datetime as dt
from concurrent.futures import ThreadPoolExecutor
today=dt.date.today()
cache=Path('insight-targets.json')
previous=json.loads(cache.read_bytes()) if cache.exists() else {}
def get(a):
    url='https://stockanalysis.com/stocks/'+a[3:].lower().replace('_','.')+'/forecast/'
    rows=[]
    try:
        time.sleep(.6)
        s=subprocess.check_output(['curl.exe','-fsSL','--max-time','12',url]).decode()
        for tr in re.findall('<tr.*?</tr>',s,re.S):
            c=[' '.join(html.unescape(re.sub('<[^>]+>',' ',v)).split()) for v in re.findall('<td.*?</td>',tr,re.S)]
            if len(c)!=8 or '$' not in c[5] or not c[0].endswith(c[1]):continue
            date=dt.datetime.strptime(c[7],'%b %d, %Y').date()
            name=c[0][:-len(c[1])].strip()
            if name and date<=today and not any(r[1]==c[1] for r in rows):
                rows.append([name,c[1],c[3],c[5],str(date)])
            if len(rows)==3:break
    except Exception as exc:print(a,type(exc).__name__)
    return a,dict(url=url,rows=rows or previous.get(a,{}).get("rows",[]))
assets=json.loads(Path('asset-event-timeline.json').read_text('utf8'))['assets'].keys() | {'US_GEV','US_SUNB'}
with ThreadPoolExecutor(2) as pool:
    out=dict(pool.map(get,sorted(a for a in assets if a.startswith('US_'))))
print(len(out),sum(bool(v['rows']) for v in out.values()))
if any(v['rows'] for v in out.values()):
    Path('insight-targets.json').write_text(json.dumps(out,ensure_ascii=False,indent=1),'utf8')
