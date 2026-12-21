from issuer_reading import eligible,valid,us
from insight_notes import note
"""Run from report root after market history and calendar refresh."""
import csv,json,statistics as st,datetime as dt,bisect
from pathlib import Path
read=lambda p:json.loads(Path(p).read_text('utf8'))
rows=list(csv.DictReader(open('../daily/today/runtime/data/full_universe/share_prices.csv',encoding='utf-8-sig')))
today=dt.date.today()
out={}
for a,v in read('asset-event-timeline.json')['assets'].items():
    if a not in eligible:continue
    prices={r['date']:float(r[a]) for r in rows if r.get(a) and float(r[a])>0}
    if not prices:continue
    dates=sorted(d for d in prices if prices[d] and d<=str(today))
    if not valid(a,dates,[prices[t] for t in dates]):continue
    ix=lambda date:bisect.bisect_right(dates,str(date))-1
    ret=lambda i,j:round(100*(prices[dates[j]]/prices[dates[i]]-1),2)
    season=[]
    for y in range(today.year-5,today.year):
        anchor=today.replace(year=y,day=28 if today.month==2 and today.day==29 else today.day)
        i=ix(anchor)
        if i<0 or (anchor-dt.date.fromisoformat(dates[i])).days>5:continue
        js=[ix(anchor+dt.timedelta(days=n)) for n in (10,20,41,69)]
        if any(j<=i for j in js):continue
        season.append([dates[i],*[ret(i,j) for j in js],min(dates[i:js[2]+1],key=prices.get)])
    ev={}
    future=[]
    for e in v['events']:
        d=e['date']
        if e.get('date_precision','day')!='day':continue
        if d>=str(today):
            future.append([d,e['type'],e.get('url','')]);continue
        if e['type'] in ['Earnings','Operating results','Ex-dividend','Dividend declaration']:
            ev[d]=e['type']
    if a=='TAL1T':
        ev.update(dict.fromkeys(['2023-01-03','2024-01-03','2025-01-03','2026-01-05'],'December traffic'))
        ev.update(dict.fromkeys(['2023-02-22','2024-02-22','2025-02-20','2026-02-19'],'Full-year results'))
    if a=='AKO1L':ev.update({'2024-02-21':'Earnings','2026-11-18':'Earnings','2026-11-11':'Ex-dividend'})
    if a=='TAL1T':ev['2026-11-12']='Ex-dividend'
    if a in us:
        for period in us[a]['provenance']['annual_periods']:
            filing=period['facts']['income']
            if filing['form'] in ('10-K','20-F','40-F'):
                ev.setdefault(filing['filed'],'SEC annual filing')
    if a=='NCN1T': ev['2026-11-05']='Nine-month report'
    if a=='PKG1T': ev['2026-11-20']='Report signature date'
    reactions={}
    for d,k in sorted(ev.items()):
        i=bisect.bisect_left(dates,d)
        if i and i+9<len(dates) and (dt.date.fromisoformat(dates[i])-dt.date.fromisoformat(d)).days<=5:
            reactions.setdefault(k,[]).append([d,ret(i-1,i+4),ret(i-1,i+9)])
    out[a]=dict(reading=note(a,dates,[prices[t] for t in dates],season,reactions),date=dates[-1],price=round(prices[dates[-1]],4),season=season,events=reactions,next=sorted(future)[:3])
print(len(out),sorted(eligible-out.keys()))
Path('seasonal-insights.json').write_text(json.dumps(dict(asof=str(today),assets=out),allow_nan=False),'utf8')
import runpy
runpy.run_path('scripts/extra-insights.py',run_name='__main__')

from profile_fundamentals import build as build_financials
build_financials(out)

from portfolio_problems import install as install_objectives
install_objectives()

runpy.run_path('scripts/insight-targets.py',run_name='__main__')
runpy.run_path('scripts/insight-coverage.py',run_name='__main__')
from insight_outlook import build as build_outlook
build_outlook()
