"""Fresh public watch quotes before publication. No portfolio/signal inputs changed."""
from pathlib import Path
from datetime import datetime,timedelta,timezone
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor,as_completed
import argparse,hashlib,json,math,time,urllib.error,urllib.request,urllib.parse,re,xml.etree.ElementTree as ET,subprocess,sys

def get(url,headers=None):
    req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 PortfolioResearch',**(headers or {})})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req,timeout=60) as r:return r.read()
        except urllib.error.HTTPError as error:
            if error.code not in [408,429,500,502,503,504] or attempt==2:raise
        except (TimeoutError,urllib.error.URLError,OSError):
            if attempt==2:raise
        time.sleep(1+attempt)

def load(p):
    try:return json.loads(p.read_text(encoding='utf-8-sig'))
    except (OSError,ValueError):return {}

def select_us_quote(j,now):
    m=j['meta'];assert m['currency']=='USD'
    values=[(float(m['regularMarketTime']),float(m['regularMarketPrice']),'regular')]
    for key,session in [('preMarket','pre-market'),('postMarket','after-hours')]:
        if m.get(key+'Time') and m.get(key+'Price'):values.append((float(m[key+'Time']),float(m[key+'Price']),session))
    quotes=j.get('indicators',{}).get('quote',[{}])[0].get('close',[])
    for stamp,price in zip(j.get('timestamp',[]),quotes):
        if price is not None and float(price)>0 and float(stamp)<=now.timestamp():
            dt=datetime.fromtimestamp(stamp,timezone.utc).astimezone(ZoneInfo(m.get('exchangeTimezoneName','America/New_York')))
            clock=(dt.hour,dt.minute);session='pre-market' if clock<(9,30) else 'after-hours' if clock>=(16,0) else 'regular'
            values.append((float(stamp),float(price),session))
    valid=[r for r in values if r[0]<=now.timestamp() and r[1]>0]
    stamp,price,session=max(valid,key=lambda r:r[0]);return price,datetime.fromtimestamp(stamp,timezone.utc),session

def select_baltic_quote(intraday,history,today,now):
    def valid(rows):return [r for r in rows if len(r)>=3 and r[1] is not None and float(r[1])>0]
    current=[r for r in valid(intraday) if r[0]/1000<=now.timestamp() and datetime.fromtimestamp(r[0]/1000,timezone.utc).astimezone(ZoneInfo('Europe/Vilnius')).date()==today]
    if current:
        v=max(current,key=lambda r:r[0]);stamp=datetime.fromtimestamp(v[0]/1000,timezone.utc)
        return dict(price_EUR=float(v[1]),date=str(today),timestamp_UTC=stamp.isoformat(),kind='exchange_intraday',session='intraday')
    rows=[r for r in valid(history) if datetime.fromtimestamp(r[0]/1000,timezone.utc).astimezone(ZoneInfo('Europe/Vilnius')).date()<=today]
    traded=[r for r in rows if r[2] is not None and float(r[2])>0]
    if not rows:raise ValueError('No valid Baltic quote')
    v=max(traded or rows,key=lambda r:r[0]);day=datetime.fromtimestamp(v[0]/1000,timezone.utc).astimezone(ZoneInfo('Europe/Vilnius')).date().isoformat()
    return dict(price_EUR=float(v[1]),date=day,kind='last_traded_close' if traded else 'carried_price',session='no trades today',provider_daily_date=datetime.fromtimestamp(max(rows,key=lambda r:r[0])[0]/1000,timezone.utc).astimezone(ZoneInfo('Europe/Vilnius')).date().isoformat())

def committed_quotes_match(site):
    try:
        raw=subprocess.check_output(['git','show','HEAD:watch-latest-quotes.json'],cwd=site,stderr=subprocess.DEVNULL)
        return json.loads(raw)==load(site/'watch-latest-quotes.json')
    except (subprocess.CalledProcessError,ValueError):return False

def refresh(site,check=False):
    watch=load(site/'daily-market-watch.json');assert watch.get('rows'),'Missing watch universe'
    target=site/'watch-latest-quotes.json';old=load(target);candidate_path=site/'approved-us-candidates.json';candidate_hash=hashlib.sha256(candidate_path.read_bytes()).hexdigest() if candidate_path.exists() else None;instruments={r['asset']:r for r in watch['rows']}
    for r in load(candidate_path).get('rows',[]):
        a=r.get('asset') or 'US_'+r['ticker'].replace('-','_');instruments.setdefault(a,{**r,'asset':a,'type':'Share'})
    now=datetime.now(timezone.utc);today=now.astimezone(ZoneInfo('Europe/Vilnius')).date()
    receipt_path=Path('D:/codex_temp/portfolio/local-compute/watch-quote-check.json')
    recent=load(receipt_path)
    if check and target.exists() and recent.get('site')==str(site.resolve()) and recent.get('candidate_sha256')==candidate_hash and recent.get('quote_sha256')==hashlib.sha256(target.read_bytes()).hexdigest() and recent.get('watch_sha256')==hashlib.sha256((site/'daily-market-watch.json').read_bytes()).hexdigest():
        if (now-datetime.fromisoformat(recent['checked_at_UTC'])).total_seconds()<90:
            print('Quote source check is less than 90 seconds old',flush=True)
            if not committed_quotes_match(site):
                print('The verified quote snapshot must be committed before pushing.',file=sys.stderr);return 1
            return 0
    fx={};fundkey=None;pre_errors={}
    try:
        root=ET.fromstring(get('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml'))
        for e in root.iter():
            if 'time' in e.attrib:
                for c in e:
                    if c.get('currency')=='USD':fx[e.get('time')]=float(c.get('rate'))
    except Exception as e:pre_errors['USD_FX']=str(e)
    try:
        page=get('https://swedbankrobur.fondlista.se/en/nav').decode('utf8','replace')
        for name in re.findall(r'src="([^\"]+\.js[^\"]*)"',page):
            script=get(urllib.parse.urljoin('https://swedbankrobur.fondlista.se',name)).decode('utf8','replace')
            if 'timeseriesPrice' in script:
                fundkey=next((s for s in re.findall(r'"([A-Za-z0-9.!_]{25,})"',script) if s.startswith('dgng')),None)
                if fundkey:break
        if not fundkey:raise ValueError('Official NAV browser data key unavailable')
    except Exception as e:pre_errors['NAV']=str(e)
    def one(r):
        asset=r['asset'];quote={'currency':'EUR'}
        if asset.startswith('US_'):
            ticker=r.get('ticker') or asset[3:].replace('_','-')
            url='https://query1.finance.yahoo.com/v8/finance/chart/'+urllib.parse.quote(ticker,safe='')+'?range=5d&interval=1m&includePrePost=true'
            raw=get(url);j=json.loads(raw)['chart']['result'][0];m=j['meta'];assert m['currency']=='USD' and m['symbol']==ticker and m['instrumentType']=='EQUITY'
            price,stamp,session=select_us_quote(j,datetime.now(timezone.utc))
            day=stamp.astimezone(ZoneInfo(m.get('exchangeTimezoneName','America/New_York'))).date().isoformat()
            dates=[d for d in fx if d<=day]
            if not dates:raise ValueError('No dated ECB USD conversion')
            fd=max(dates);quote.update(price_EUR=price/fx[fd],native_price=price,native_currency='USD',FX_date=fd,USD_per_EUR=fx[fd],date=day,timestamp_UTC=stamp.isoformat(),kind='exchange_quote',session=session,quote_basis='Latest available provider intraday/extended-session observation',provider_delay_minutes=m.get('exchangeDataDelayedBy'))
        elif r['type']=='Fund':
            if not fundkey:raise ValueError(pre_errors.get('NAV','NAV service unavailable'))
            query=urllib.parse.urlencode(dict(isin=r['isin'],currencyId='EUR',startDate=str(today-timedelta(days=45)),endDate=str(today+timedelta(days=1))))
            url='https://tmsapi.auxality.systems/dataaccess/RoburMorningstarConnection/timeseriesPrice?'+query
            raw=get(url,{'X-Api-Key':fundkey});j=json.loads(raw);rows=j.get('data',j) if isinstance(j,dict) else j
            valid=[x for x in rows if x.get('value') is not None and float(x['value'])>0 and str(x['x'])[:10]<=str(today)]
            v=max(valid,key=lambda x:str(x['x']));quote.update(price_EUR=float(v['value']),date=str(v['x'])[:10],kind='NAV')
        else:
            base='https://nasdaqbaltic.com/statistics/en/instrument/'+r['isin']+'/trading/chart_price_json?'
            url=base+urllib.parse.urlencode(dict(start=str(today),end=str(today),historical=0))
            raw=get(url);data=json.loads(raw);assert data.get('status')=='OK';intraday=data['data']['data']
            history=[];history_raw=b'';history_url=None
            if not intraday:
                history_url=base+urllib.parse.urlencode(dict(start=str(today-timedelta(days=45)),end=str(today),historical=1));history_raw=get(history_url);data=json.loads(history_raw);assert data.get('status')=='OK';history=data['data']['data']
            quote.update(select_baltic_quote(intraday,history,today,datetime.now(timezone.utc)))
            if history_url:
                quote.update(intraday_source_url=url,intraday_raw_sha256=hashlib.sha256(raw).hexdigest());url=history_url;raw=history_raw
        assert math.isfinite(quote['price_EUR']) and quote['price_EUR']>0
        quote.update(source_url=url,raw_sha256=hashlib.sha256(raw).hexdigest(),checked_at_UTC=datetime.now(timezone.utc).isoformat(),refresh_ok=True)
        return asset,quote
    prices={};errors={}
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures={pool.submit(one,r):r for r in instruments.values()}
        for f in as_completed(futures):
            r=futures[f]
            try:
                asset,q=f.result();prior=old.get('prices',{}).get(asset)
                if prior and q['date']<prior['date'] and not (q['kind']=='last_traded_close' and prior.get('kind')=='exchange_quote' and q.get('provider_daily_date',q['date'])>=prior['date']):raise ValueError('Provider response older than retained quote')
                prices[asset]=q
            except Exception as e:
                asset=r['asset'];errors[asset]=str(e)
                prior=old.get('prices',{}).get(asset)
                if prior:prices[asset]={**prior,'refresh_ok':False,'refresh_error':str(e)}
    completed=datetime.now(timezone.utc).isoformat()
    payload=dict(checked_at_UTC=completed,check_started_at_UTC=now.isoformat(),scope='Latest provider quotes/NAV; separate from historical signal close and frozen model inputs',prices=prices,errors=errors)
    def semantic(d):
        return {a:{k:v for k,v in q.items() if k not in ['checked_at_UTC','raw_sha256']} for a,q in d.get('prices',{}).items()}
    changed=semantic(old)!=semantic(payload) or old.get('errors',{})!=errors
    # Every explicit refresh publishes its actual provider-check timestamp, even with unchanged prices.
    target.write_text(json.dumps(payload,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf8')
    receipt=dict(site=str(site.resolve()),quote_sha256=hashlib.sha256(target.read_bytes()).hexdigest(),watch_sha256=hashlib.sha256((site/'daily-market-watch.json').read_bytes()).hexdigest(),candidate_sha256=candidate_hash,checked_at_UTC=completed,verified=len(prices)-sum(not q.get('refresh_ok',False) for q in prices.values()),requested=len(instruments),failures=len(errors),quote_content_changed=changed)
    receipt_path=Path('D:/codex_temp/portfolio/local-compute/watch-quote-check.json')
    if receipt_path.parent.exists():receipt_path.write_text(json.dumps(receipt,indent=2),encoding='utf8')
    print(json.dumps(receipt),flush=True)
    if not prices:raise RuntimeError('All quote providers unavailable')
    if check and (changed or not committed_quotes_match(site)):
        print('Quote snapshot was checked again. Include watch-latest-quotes.json in the reviewed commit, then push again.',file=sys.stderr)
        return 1
    return 0

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--site',type=Path,default=Path.cwd());p.add_argument('--check',action='store_true');a=p.parse_args();raise SystemExit(refresh(a.site,a.check))