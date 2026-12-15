from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
import json,threading,functools,os,mimetypes
from urllib.parse import urlparse,unquote
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
if os.environ.get('REPORT_UI_SITE'):root=Path(os.environ['REPORT_UI_SITE']).resolve().parent
else:
 root=Path('_ui-preview');root.mkdir(exist_ok=True)
 if not (root/'portfolio-report').exists():(root/'portfolio-report').symlink_to(Path('_site').resolve(),target_is_directory=True)
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start();base=os.environ.get('REPORT_UI_BASE',f'http://127.0.0.1:{server.server_port}/portfolio-report/');errors=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('REPORT_BROWSER','/usr/bin/google-chrome'),headless=True,args=['--no-sandbox','--disable-gpu'])
 page=browser.new_page(viewport=dict(width=1440,height=1000));page.on('pageerror',lambda e:errors.append(e.stack))
 def route(request):
  url=urlparse(request.request.url)
  if url.hostname=='127.0.0.1' and request.request.resource_type!='document':
   path=(root/'portfolio-report'/unquote(url.path).removeprefix('/portfolio-report/')).resolve()
   if path.is_file() and path.is_relative_to((root/'portfolio-report').resolve()):return request.fulfill(path=str(path),content_type=mimetypes.guess_type(str(path))[0] or 'application/octet-stream')
  if url.hostname in ['127.0.0.1','raw.githubusercontent.com','audrkaba.github.io']:return request.continue_()
  return request.abort()
 page.route('**/*',route)
 page.goto(base,wait_until='domcontentloaded',timeout=120000)
 print('Main progressive report loaded',flush=True)
 assert page.locator('#research-results').count()==1
 current=page.locator('#current-portfolio-overview')
 assert current.get_attribute('data-report-state')!='under-update'
 assert current.locator('#co-holdings').count()==1
 assert 'Under update' not in current.locator('summary').first.inner_text()
 current.evaluate('e=>e.open=true')
 page.wait_for_function("document.querySelector('#current-portfolio-overview')?.dataset.ready==='true'",timeout=120000)
 basis=page.evaluate("async()=>{const r=await fetch('current-cost-basis.json');const d=await r.json();return d.positions}")
 quotes=page.evaluate("async()=>{const r=await fetch('watch-latest-quotes.json');const d=await r.json();return d.prices}")
 composition=page.evaluate("async()=>{const r=await fetch('current-cost-basis.json');return (await r.json()).composition}")
 rows=page.locator('#co-holdings tbody tr').evaluate_all("rows=>Object.fromEntries(rows.filter(r=>r.querySelector('.co-asset-link')).map(r=>[r.querySelector('.co-asset-link').textContent.split(' ')[0],{units:Number(r.cells[1].textContent),price:Number(r.cells[2].textContent),date:r.querySelector('time')?.dateTime}]))")
 for asset,position in basis.items():
  if not position['units']>0:continue
  assert asset in rows and abs(rows[asset]['units']-position['units'])<1e-8,(asset,rows.get(asset))
  mark=next(r for r in composition if r['asset']==asset);quote=quotes.get(asset)
  if quote and quote.get('price_EUR',0)>0 and quote['date']>=mark['date']:mark=dict(price_EUR=quote['price_EUR'],date=quote['date'])
  assert abs(rows[asset]['price']-mark['price_EUR'])<0.00006 and rows[asset]['date']==mark['date'],(asset,rows[asset],mark)
 # Model completion is not a prerequisite for the actual holdings panel.
 assert len(rows)>0
 assert current.locator('#co-known-snapshot-note').count()==1
 assert page.evaluate("document.getElementById('current-overview-price').data.some(t=>t.name==='SMI (close-range)')")
 print('Main Current remains available with confirmed quantities, latest quotes and interactive charts',flush=True)
 watch=page.locator('#daily-market-watch');assert watch.get_attribute('data-report-state')!='under-update'
 assert 'Under update' not in watch.locator(':scope > summary').inner_text();watch.evaluate('e=>e.open=true')
 page.wait_for_function("document.getElementById('daily-market-watch')?.dataset.ready==='true' && document.getElementById('daily-market-watch')?.dataset.latestQuotes==='ready'",timeout=120000)
 assert watch.locator('#watch-buy .watch-side-title').count()==1 and watch.locator('#watch-sell .watch-side-title').count()==1
 assert 'BUY' in watch.locator('#watch-status').inner_text() and 'Signal calculations use closes through' in watch.locator('#watch-dates').inner_text()
 calendar=page.locator('#upcoming-events');assert calendar.get_attribute('data-report-state')!='under-update';calendar.evaluate('e=>e.open=true')
 assert calendar.locator('input[data-event-filter][value="current"]').is_checked()
 assert calendar.locator(':scope > table > tbody > tr:not([hidden])').count()>0
 calendar.locator('input[data-event-filter][value="all"]').check()
 today=datetime.now(ZoneInfo("Europe/Vilnius")).date().isoformat()
 assert calendar.get_attribute("data-calendar-date")==today
 events=page.evaluate("async today=>{const r=await fetch('upcoming-events.json');return (await r.json()).events.filter(e=>(e.end_date||e.date)>=today).length}",today)
 assert calendar.locator(':scope > table > tbody > tr:not([hidden])').count()==events
 calendar.evaluate('e=>e.open=false');watch.evaluate('e=>e.open=false')
 print('Main technical watch and event filters stay available without model completion',flush=True)

 versions=page.evaluate("async()=>{const r=await fetch('report-versions.json');return await r.json()}")
 assert versions.get('sections',{}).get('current-portfolio-overview')!='under-update'
 assert page.locator('[data-report-state="under-update"]').count()==0,"Published report must contain complete dated sections, never empty update placeholders"
 assert page.locator('#report-version-navigation a').count()>0
 page.goto(base+'version-1d/index.html',wait_until='domcontentloaded',timeout=120000)
 print('Previous complete report loaded',flush=True)
 page.wait_for_function('typeof window.updateSelectedPortfolioProfile==="function"')
 page.evaluate("document.querySelectorAll('#analytics-1,#analytics-1-1').forEach(e=>e.open=true)")
 assert page.locator('input[name="portfolio-scope"]:checked').input_value()=='CURRENT'
 assert page.locator('select[name="profile-history-regime"]').input_value()=='FULL'
 assert 'no purchase cap' not in page.locator('.portfolio-scope-filters').inner_text().lower()
 page.locator('input[name="portfolio-scope"][value="STOCHASTIC2"]').check(force=True);page.locator('input[name="sale-policy"][value="ALL"]').check(force=True)
 page.wait_for_function("document.querySelectorAll('#profile-selection-performance tbody tr').length>3")
 assert page.locator('#profile-selection-performance thead th').count()==9 and page.locator('#profile-selection-performance th[colspan]').count()==0
 print('Current Full defaults and policy rows verified',flush=True)
 assert page.locator('details.smi-indicator').count()==0 and page.locator('section.smi-indicator').count()>100
 profile=page.locator('details.stock-profile').filter(has=page.locator('[data-smi-src]')).first;profile.evaluate('e=>e.open=true');profile.locator('details.technical-indicators').evaluate('e=>e.open=true')
 page.wait_for_function("document.querySelector('.technical-indicators[open] .smi-plot')?.dataset.ready==='true'",timeout=120000)
 print('Inline SMI rendered',flush=True)
 page.locator('#current-portfolio-overview').evaluate('e=>e.open=true')
 page.wait_for_function("document.getElementById('current-overview-price')?.data?.some(t=>t.name==='SMI (close-range)')",timeout=120000)
 assert page.evaluate("document.getElementById('current-overview-price').layout.title.text===''")
 for width in [1440,1920]:
  page.set_viewport_size(dict(width=width,height=1000))
  try:page.wait_for_function('document.documentElement.scrollWidth<=innerWidth+2',timeout=15000)
  except Exception:
   print(page.evaluate("()=>({width:innerWidth,body:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+3).slice(0,15).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className),width:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right}))})"),flush=True);raise
 assert not errors,errors
 browser.close()
print(json.dumps(dict(passed=True,two_versions=True,main_target=versions['target_date'],previous=versions['previous_complete']['date'],Current_FULL=True,All_policy_rows=True,SMI_inline_and_current=True,page_errors=errors)),flush=True);server.shutdown()
