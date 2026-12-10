"""Keep complete, explicitly dated sections visible while newer results finish.

Frozen sections run in their original document so chart/data dependencies cannot
accidentally mix with the newer main model cohort. No financial JSON is rewritten.
"""
from html.parser import HTMLParser
from html import escape,unescape
from pathlib import Path
import re,json,hashlib

class Sections(HTMLParser):
 def __init__(self,text):
  super().__init__(convert_charrefs=False);self.text=text;self.offsets=[0]
  for line in text.splitlines(keepends=True):self.offsets.append(self.offsets[-1]+len(line))
  self.stack=[];self.spans={};self.pending=[];self.feed(text)
 def pos(self):line,column=self.getpos();return self.offsets[line-1]+column
 def handle_starttag(self,tag,attrs):
  if tag not in ['details','section','article','header']:return
  a=dict(attrs);self.stack.append(dict(tag=tag,start=self.pos(),attrs=a,ancestors=[r['attrs'].get('id') for r in self.stack if r['attrs'].get('id')]))
 def handle_endtag(self,tag):
  if tag not in ['details','section','article','header']:return
  for i in range(len(self.stack)-1,-1,-1):
   if self.stack[i]['tag']!=tag:continue
   item=self.stack.pop(i);end=self.text.find('>',self.pos())+1;item['end']=end
   if item['attrs'].get('id'):self.spans[item['attrs']['id']]=(item['start'],end)
   if item['attrs'].get('data-report-state')=='under-update':self.pending.append(item)
   break

def scientific_payloads(text):
 return [hashlib.sha256(m.group(0).encode()).hexdigest() for m in re.finditer(r'<script\b(?=[^>]*\btype=["\']application/json["\'])[^>]*>.*?</script\s*>',text,re.I|re.S)]

def ensure_complete_sections(text,previous,previous_date,script_version='1'):
 current=Sections(text);old=Sections(previous);edits=[];covered=-1
 for item in sorted(current.pending,key=lambda r:r['start']):
  if item['start']<covered:continue
  identifier=item['attrs'].get('id');anchor=identifier if identifier in old.spans else next((a for a in reversed(item['ancestors']) if a in old.spans),None)
  assert anchor,('No genuine saved section for placeholder',identifier)
  snippet=text[item['start']:item['end']];match=re.search(r'<summary\b[^>]*>(.*?)</summary>',snippet,re.I|re.S);assert match
  title=unescape(re.sub('<[^>]+>','',match[1]));title=re.sub(r'\s*[-–—]\s*Under update\s*$','',title,flags=re.I).strip()
  section_id=identifier or 'saved-section-'+str(len(edits));heading='' if identifier else title
  attrs=' id="'+escape(section_id,quote=True)+'" data-report-state="saved-complete"'
  if re.search(r'\bopen(?:\s|=|>)',snippet[:snippet.index('>')+1]):attrs+=' open'
  href='version-1d/index.html#'+anchor
  scope=' Saved comparisons are not current orders.' if identifier in ['long-history-summary-2','long-history-summary-3','stochastic-update3'] else ''
  replacement='<details'+attrs+'><summary>'+escape(title)+'</summary><p class="saved-section-date">Saved complete report: '+escape(previous_date)+'.'+scope+' <a href="'+escape(href,quote=True)+'">Open this section</a></p>'
  replacement+='<iframe class="saved-complete-section" data-saved-section="'+escape(anchor,quote=True)+'" data-saved-heading="'+escape(heading,quote=True)+'" data-saved-src="'+escape(href,quote=True)+'" title="'+escape(title+' — '+previous_date,quote=True)+'" loading="lazy" scrolling="no" allowfullscreen style="display:block;width:100%;border:0;min-height:180px"></iframe></details>'
  edits.append((item['start'],item['end'],replacement));covered=item['end']
 original_payloads=scientific_payloads(text)
 for start,end,replacement in reversed(edits):text=text[:start]+replacement+text[end:]
 if edits and 'id="saved-complete-sections-loader"' not in text:
  tag='<script id="saved-complete-sections-loader" defer src="report-complete-sections.js?v='+script_version+'"></script>'
  text=text.replace('</body>',tag+'</body>')
 assert scientific_payloads(text)==original_payloads,'Financial payload changed while restoring availability'
 assert not Sections(text).pending
 return text,dict(restored=len(edits),date=previous_date,financial_payloads_unchanged=True)

def install(site):
 site=Path(site);path=site/'index.html';before=path.read_bytes().decode('utf8')
 if not Sections(before).pending:return dict(restored=0,financial_payloads_unchanged=True)
 state=json.loads((site/'report-versions.json').read_bytes());previous=(site/'version-1d/index.html').read_bytes().decode('utf8');day=state['previous_complete']['date']
 version=hashlib.sha256((site/'report-complete-sections.js').read_bytes()).hexdigest()[:12]
 text,proof=ensure_complete_sections(before,previous,day,version)
 spans=Sections(text).spans;metadata=site/'daily-model-provenance.json'
 if 'portfolio-report-header' in spans and metadata.exists():
  from datetime import datetime
  from zoneinfo import ZoneInfo
  model=json.loads(metadata.read_bytes());market=model.get('market',{});date=market.get('share_last')
  if date:
   header='<header id="portfolio-report-header"><h1>Baltic investment plan</h1><p style="font-size:.9em;margin:.2em 0">(updated '+datetime.now(ZoneInfo('Europe/Vilnius')).strftime('%Y-%m-%d %H:%M')+')</p><p style="font-size:.85em;margin:.2em 0">Baltic closes '+escape(date)+'; US closes '+escape(date)+'; fund NAV dates retained individually</p></header>'
   start,end=spans['portfolio-report-header'];text=text[:start]+header+text[end:]
 assert scientific_payloads(before)==scientific_payloads(text)
 if text!=before:
  # Durable caller may install this returned text; ordinary CI output has no
  # mutable hardlinks after this replacement.
  import os
  temp=path.with_name(path.name+'.availability.tmp');temp.write_bytes(text.encode('utf8'));os.replace(temp,path)
  for key,value in list(state.get('sections',{}).items()):
   if value=='under-update':state['sections'][key]='saved-complete'
  state['availability']='Complete dated content remains visible; newer sections replace it only after validation'
  temp=(site/'report-versions.json').with_suffix('.availability.tmp');temp.write_bytes(json.dumps(state,indent=2).encode());os.replace(temp,site/'report-versions.json')
 return proof
