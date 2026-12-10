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
 assert page.locator('[data-report-state="under-update"]').count()>=10
 for item in page.locator('[data-report-state="under-update"]').all():assert item.locator('a[href^="version-1d/index.html#"]').count()==1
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
 for width in [390,768,1440]:
  page.set_viewport_size(dict(width=width,height=1000))
  try:page.wait_for_function('document.documentElement.scrollWidth<=innerWidth+2',timeout=15000)
  except Exception:
   print(page.evaluate("()=>({width:innerWidth,body:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+3).slice(0,15).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className),width:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right}))})"),flush=True);raise
 assert not errors,errors
 browser.close()
print(json.dumps(dict(passed=True,two_versions=True,main_target='2026-12-09',previous='2026-12-08',Current_FULL=True,All_policy_rows=True,SMI_inline_and_current=True,page_errors=errors)),flush=True);server.shutdown()
