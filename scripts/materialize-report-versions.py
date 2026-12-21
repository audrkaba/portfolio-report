from profile_intro_policy import clean as clean_profile_intro
"""CI-only version assembly. Never parse/reserialise financial JSON payloads."""
from pathlib import Path
from html.parser import HTMLParser
import os,shutil,re,json,argparse,hashlib
from datetime import datetime
from zoneinfo import ZoneInfo
from always_available_watch import ensure_watch
from always_available_sections import install as keep_complete_sections
PARTS={'current-portfolio-overview':'Current portfolio','analytics-1-1':'1.1. Assets and portfolio comparison','long-history-summary-2':'1.2. Current versus models','long-history-summary-3':'1.3. No-sale allocations','stochastic-update3':'1.4. Four-week stochastic policies','analytics-1-3':'1.5. Earnings outcomes','asset-trades-dividends':'1.6. Asset trades and dividends','analytics-2':'2. Market analysis','portfolio-results':'3. Portfolio results','extended-us-reference':'Extended reference and systemic risk','daily-market-watch':"Today's technical signals and upcoming events"}
class Sections(HTMLParser):
 def __init__(self,text):
  super().__init__(convert_charrefs=False);self.text=text;self.lines=[0]+[m.end() for m in re.finditer('\n',text)];self.active=[];self.spans={};self.feed(text)
 def pos(self):
  line,col=self.getpos();return self.lines[line-1]+col
 def handle_starttag(self,tag,attrs):
  for item in self.active:
   if tag==item[1]:item[2]+=1
  ident=dict(attrs).get('id')
  if ident in PARTS or ident in ['portfolio-report-header','analytics-4','report-version-navigation']:self.active.append([ident,tag,1,self.pos()])
 def handle_endtag(self,tag):
  for item in list(self.active):
   if tag==item[1]:
    item[2]-=1
    if item[2]==0:self.spans[item[0]]=(item[3],self.pos()+len(tag)+3);self.active.remove(item)
def scientific(text):
 payloads=re.findall(r'<script\b[^>]*type=["\']application/json["\'][^>]*>(.*?)</script\s*>',text,re.I|re.S)
 for p in payloads:json.loads(p)
 return payloads
def ensure_current(text,complete,asof):
 # Asset profiles and their Current selector must also remain available.
 ident='analytics-1-1';spans=Sections(text).spans
 if ident in spans:
  a,b=spans[ident];section=text[a:b]
  if 'data-report-state="under-update"' in section[:section.index('>')+1]:
   old=Sections(complete).spans;assert ident in old,'Missing last known asset profiles'
   section=complete[slice(*old[ident])]
   section=re.sub(r'(<details\b[^>]*?)\sdata-report-state="[^"]*"',r'\1',section,count=1)
   section=section.replace('<details','<details data-report-state="known-profiles"',1)
   text=text[:a]+section+text[b:]
 spans=Sections(text).spans;ident='current-portfolio-overview'
 current=text[slice(*spans[ident])] if ident in spans else ''
 if 'id="co-holdings"' not in current:
  old=Sections(complete).spans;assert ident in old,'Missing last known Current section'
  current=complete[slice(*old[ident])]
 assert 'id="co-holdings"' in current,'Current must contain its composition'
 current=re.sub(r'(<details\b[^>]*?)\sdata-report-state="[^"]*"',r'\1',current,count=1)
 current=current.replace('<details','<details data-report-state="current-known"',1)
 current=re.sub(r'<summary>.*?</summary>','<summary>Current portfolio</summary>',current,count=1,flags=re.S)
 if not re.search(r'\bopen(?:=|\s|>)',current[:current.index('>')+1]):current=current.replace('data-report-state="current-known"','data-report-state="current-known" open',1)
 current=re.sub(r'<p\b[^>]*id="co-known-snapshot-note"[^>]*>.*?</p>','',current,flags=re.S)
 note='<p id="co-known-snapshot-note">Holdings and valuation use the latest confirmed positions and available verified quotes, dated per row. Historical charts and performance: through '+asof+'. Saved model allocations retain their own dates.</p>'
 end=current.index('</summary>')+len('</summary>');current=current[:end]+note+current[end:]
 if ident in spans:
  a,b=spans[ident];return clean_profile_intro(text[:a]+current+text[b:])
 raise AssertionError('Current section position is missing')

def add_extra_insights(text):
 marker='<hr id="profile-analysis-separator">'
 block=Path(__file__).with_name('extra-insights.html').read_text(encoding='utf8')
 start='<details id="extra-stock-insights">'
 end='<!-- end extra-stock-insights -->'
 if start in text and end in text:
  i=text.index(start)
  return text[:i]+block+text[text.index(end,i)+len(end):]
 return text.replace(marker,block+marker,1)

def with_insights(text):
 text=add_extra_insights(text)
 marker='<details id="portfolio-execution-methodology">'
 if 'id="insights-methodology"' in text or marker not in text:
  return text
 fragment=Path(__file__).with_name('insights-method.html').read_text(encoding='utf8')
 return text.replace(marker,fragment+marker,1)

def main(source,out,commit,target):
 source=Path(source).resolve();out=Path(out).resolve();assert out.parent==source and out.name=='_version_source' and not out.exists()
 ignore=shutil.ignore_patterns('.git','.github','.githooks','scripts','_site','_version_source','version-1d','__pycache__')
 shutil.copytree(source,out,ignore=ignore,copy_function=os.link)
 statefile=source/'report-versions.json';state=json.loads(statefile.read_text()) if statefile.exists() else {}
 if state.get('mode')=='progressive':
  assert (source/'version-1d/snapshot.json').is_file(),'Progressive source must retain its complete snapshot'
  shutil.copytree(source/'version-1d',out/'version-1d',copy_function=os.link)
  original=(source/'index.html').read_text(encoding='utf8');complete=(source/'version-1d/index.html').read_text(encoding='utf8');asof=json.loads((source/'current-overview.json').read_text())['asof']
  restored=ensure_watch(ensure_current(original,complete,asof),complete,json.loads((source/'daily-market-watch.json').read_text()));(out/'index.html').unlink();(out/'index.html').write_text(with_insights(restored),encoding='utf8')
  state.setdefault('sections',{})['current-portfolio-overview']='current-known';state['sections']['daily-market-watch']='known-watch';(out/'report-versions.json').unlink();(out/'report-versions.json').write_text(json.dumps(state),encoding='utf8')
  keep_complete_sections(out)
  print('Preserved complete dated sections and immutable previous version',flush=True);return
 original=(source/'index.html').read_text(encoding='utf8');scientific(original)
 old=json.loads((source/'daily-model-provenance.json').read_text());date=old.get('share_date') or old.get('asof')
 # The saved model proof carries the actual completed share date.
 if not date:
  date=re.search(r'Baltic closes (\d{4}-\d{2}-\d{2})',original)[1]
 if target<=date:
  current=ensure_watch(ensure_current(original,original,json.loads((source/'current-overview.json').read_text())['asof']),original,json.loads((source/'daily-market-watch.json').read_text()));(out/'index.html').unlink();(out/'index.html').write_text(with_insights(current),encoding='utf8')
  if (source/'version-1d').exists():shutil.copytree(source/'version-1d',out/'version-1d',copy_function=os.link)
  keep_complete_sections(out)
  return
 previous=out/'version-1d';shutil.copytree(source,previous,ignore=ignore,copy_function=os.link)
 ptext=original;s=Sections(ptext).spans
 if 'report-version-navigation' in s:
  a,b=s['report-version-navigation'];ptext=ptext[:a]+'<nav id="report-version-navigation"><a href="../index.html">Latest report</a></nav>'+ptext[b:]
 # Unlink before writing: scientific source files and previous hardlinks stay immutable.
 (previous/'index.html').unlink();(previous/'index.html').write_text(ptext,encoding='utf8')
 snapshot=dict(date=date,source_commit=commit,model_input_hash=json.loads((source/'execution-validation.json').read_text())['model_input_hash'],scope='Last complete report with frozen scientific dependencies')
 (previous/'snapshot.json').write_text(json.dumps(snapshot),encoding='utf8')
 spans=Sections(original).spans;edits=[]
 if 'report-version-navigation' in spans:
  a,b=spans['report-version-navigation'];edits.append((a,b,f'<nav id="report-version-navigation"><a href="version-1d/index.html">Previous complete report ({date})</a></nav>'))
 for ident,title in PARTS.items():
  if ident in ['current-portfolio-overview','daily-market-watch','analytics-1-1'] or ident not in spans:continue
  a,b=spans[ident];edits.append((a,b,f'<details id="{ident}" data-report-state="under-update"><summary>{title} - Under update</summary><p>Under update. <a href="version-1d/index.html#{ident}">Previous complete report ({date})</a></p></details>'))
 if 'portfolio-report-header' in spans:
  a,b=spans['portfolio-report-header'];edits.append((a,b,'<header id="portfolio-report-header"><h1>Baltic investment plan</h1><p>(updated '+datetime.now(ZoneInfo('Europe/Vilnius')).strftime('%Y-%m-%d %H:%M')+')</p><p>Updating to '+target+' closes. Completed research retains its stated observation dates.</p></header>'))
 for a,b,new in sorted(edits,reverse=True):original=original[:a]+new+original[b:]
 original=ensure_watch(ensure_current(original,ptext,json.loads((source/'current-overview.json').read_text())['asof']),ptext,json.loads((source/'daily-market-watch.json').read_text()))
 scientific(original)
 (out/'index.html').unlink();(out/'index.html').write_text(with_insights(original),encoding='utf8')
 state=dict(version=1,mode='progressive',target_date=target,previous_complete=snapshot,sections={k:('current-known' if k=='current-portfolio-overview' else 'known-watch' if k=='daily-market-watch' else 'known-profiles' if k=='analytics-1-1' else 'under-update') for k in PARTS})
 statefile=out/'report-versions.json'
 if statefile.exists():statefile.unlink()
 statefile.write_text(json.dumps(state),encoding='utf8')
 keep_complete_sections(out)
 print(json.dumps(dict(mode='progressive',target=target,previous=date,placeholders=len(edits)-1,previous_scientific_JSON_unchanged=True)),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--source',default='.');p.add_argument('--out',default='_version_source');p.add_argument('--commit',required=True);p.add_argument('--target',required=True);a=p.parse_args();main(a.source,a.out,a.commit,a.target)
