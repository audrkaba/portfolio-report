"""Build a bounded Pages artifact; exact large payloads remain pinned in this Git repo."""
from pathlib import Path,PurePosixPath
from urllib.parse import urlsplit,unquote,quote
import argparse,json,os,re,hashlib,shutil,posixpath
BULK=['rolling-validation-folds/','rolling-trade-only-c4-folds/','rolling-full-tree-folds/','netsd-pareto-cases/','archive/','research/']
CRITICAL={'current-overview.json','execution-validation.json','daily-model-provenance.json','market-data-provenance.json','snapshot.json','report-versions.json'}
DATA={'.json','.csv','.npz','.gz'}
def smi_blocks(text):
 for opening in re.finditer(r'<details\b[^>]*class="smi-indicator"[^>]*>',text):
  depth=1
  for tag in re.finditer(r'</?details\b[^>]*>',text[opening.end():]):
   depth+=-1 if tag[0].startswith('</') else 1
   if depth==0:
    end=opening.end()+tag.end();yield opening.start(),end,text[opening.start():end];break
  else:raise AssertionError('Unclosed SMI details')

def digest(raw):return hashlib.sha256(raw).hexdigest()
def build(source,dest,commit,repo='audrkaba/portfolio-report',project='/portfolio-report/'):
 source=Path(source).resolve();dest=Path(dest).resolve();assert re.fullmatch('[a-f0-9]{40}',commit);assert repo=='audrkaba/portfolio-report';assert dest!=source and not source.is_relative_to(dest)
 files=[]
 for root,dirs,names in os.walk(source):
  dirs[:]=[d for d in dirs if d not in ['.git','.github','.githooks','scripts','_site'] and not (Path(root)/d).resolve()==dest]
  files.extend(Path(root)/n for n in names if n not in ['AGENTS.md','.gitignore','_config.yml','refresh-status.json','trading-strategy-status.html','trading-strategy-status.json'] and not n.endswith('.pyc'))
 snapshot=json.loads((source/'version-1d/snapshot.json').read_bytes()) if (source/'version-1d/snapshot.json').exists() else None
 prefixes=[*BULK];moved=[]
 for f in files:
  rel=f.relative_to(source).as_posix()
  if rel.startswith('version-1d/') or f.suffix not in DATA or rel in CRITICAL:continue
  if f.stat().st_size>20*1024**2 or any(rel.startswith(p) for p in prefixes) or (rel.startswith('interactive/') and not rel.startswith('interactive/corrected-tree/')):moved.append(rel)
 config=dict(repo=repo,projectBase=project,movedFiles=sorted(p for p in moved if not any(p.startswith(k) for k in [*BULK,'interactive/'])),movedPrefixes=[*BULK,'interactive/'])
 dest.mkdir(parents=True,exist_ok=True);kept=external=0;total=0;bindings=[]
 def raw_url(sha,path):return 'https://raw.githubusercontent.com/'+repo+'/'+sha+'/'+quote(path,safe='/')
 def inject(text,cfg):
  payload=json.dumps(cfg,separators=(',',':')).replace('<','\\u003c')
  script='<script>window.__reportDataTransport='+payload+';</script><script src="'+project+'report-data-transport.js"></script>'
  if re.search(r'<meta\b[^>]*charset[^>]*>',text,re.I):return re.sub(r'(<meta\b[^>]*charset[^>]*>)',lambda m:m[0]+script,text,count=1,flags=re.I)
  if re.search(r'<head\b[^>]*>',text,re.I):return re.sub(r'(<head\b[^>]*>)',lambda m:m[0]+script,text,count=1,flags=re.I)
  return script+text
 def attrs(text,rel,cfg):
  def replace(m):
   value=m['value'];u=urlsplit(value)
   if value.startswith(('#','data:','mailto:','javascript:')) or u.netloc and u.netloc!='audrkaba.github.io':return m[0]
   if cfg['previous'] and value=='../index.html' and rel=='version-1d/index.html':return m[0]
   p=unquote(u.path)
   if p.startswith(project):p=p[len(project):]
   elif p.startswith('/'):return m[0]
   else:p=posixpath.normpath(posixpath.join(posixpath.dirname(rel),p))
   target_previous=cfg['previous'] or p.startswith('version-1d/')
   if p.startswith('version-1d/'):p=p[11:]
   if not (source/('version-1d/'+p if target_previous else p)).is_file():return m[0]
   suffix=PurePosixPath(p).suffix.lower()
   if cfg['previous'] and suffix in ['.html','.htm','.js','.css']:
    return m['prefix']+m['quote']+project+'version-1d/'+quote(p,safe='/')+('?' +u.query if u.query else '')+('#'+u.fragment if u.fragment else '')+m['quote']
   if (target_previous and suffix not in ['.html','.htm','.js','.css','.woff','.woff2','.ttf','.otf'] and not p.startswith('vendor/')) or p in moved:
    return m['prefix']+m['quote']+raw_url(snapshot['source_commit'] if target_previous else cfg['commit'],p)+('#'+u.fragment if u.fragment else '')+m['quote']
   return m[0]
  return re.sub(r"""(?P<prefix>\b(?:src|href|data-src|poster)\s*=\s*)(?P<quote>["'])(?P<value>[^"'<>]*)(?P=quote)""",replace,text,flags=re.I)
 for f in files:
  rel=f.relative_to(source).as_posix();previous=rel.startswith('version-1d/');original=rel[11:] if previous else rel;sha=snapshot['source_commit'] if previous else commit
  cfg=dict(config,commit=sha,previousCommit=snapshot['source_commit'] if snapshot else None,previous=previous);out=dest/rel
  offload=rel in moved or (previous and f.suffix.lower() not in ['.html','.htm','.js','.css','.woff','.woff2','.ttf','.otf'] and not original.startswith('vendor/') and original not in CRITICAL)
  if offload:external+=1;bindings.append(dict(path=rel,git_path=original,commit=sha,bytes=f.stat().st_size));continue
  out.parent.mkdir(parents=True,exist_ok=True)
  if f.suffix.lower() in ['.html','.htm']:
   text=f.read_text(encoding='utf8')
   if original=='index.html':
    scientific=re.findall(r'<script\b[^>]*type=[\"\']application/json[\"\'][^>]*>(.*?)</script\s*>',text,re.S|re.I)
    for payload in scientific:json.loads(payload)
    for block_start,block_end,block in reversed(list(smi_blocks(text))):
     start=text.rfind('<details class="technical-indicators"',0,block_start);assert start>=0
     image=re.search(r'<img\b[^>]*>',text[start:block_start]);assert image
     pos=start+image.end();section=block.replace('<details','<section',1);section=section[:-len('</details>')]+'</section>';section=re.sub(r'<summary>.*?</summary>','<h4>Stochastic Momentum Index (10,3,3,10)</h4>',section,count=1,flags=re.S)
     text=text[:block_start]+text[block_end:];text=text[:pos]+section+text[pos:]
    for name in ['current-overview.js','profile-smi.js','report-ui.js']:
     text=re.sub(r'(?<=src=")'+re.escape(name)+r'[^\"]*',name+'?v='+digest((source/name).read_bytes())[:12],text)
    assert scientific==re.findall(r'<script\b[^>]*type=[\"\']application/json[\"\'][^>]*>(.*?)</script\s*>',text,re.S|re.I),'UI transforms changed scientific JSON'
   if f.stat().st_size>500*1024 and original!='index.html':
    url=raw_url(sha,original)
    loader="fetch("+json.dumps(url)+").then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.text()}).then(t=>{const code="+json.dumps(json.dumps(cfg,separators=(',',':')))+";const h='<script>window.__reportDataTransport='+code+';<'+ '/script><script src=\""+project+"report-data-transport.js\"><'+'/script>';t=t.replace(/(<head\\b[^>]*>)/i,'$1'+h);document.open();document.write(t);document.close()}).catch(e=>{document.body.textContent='This frozen report could not be loaded. '+e.message})"
    text='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Frozen report</title></head><body><p>Loading the frozen report...</p><script>'+loader+'</script></body></html>'
   else:text=inject(attrs(text,rel,cfg),cfg)
   out.write_text(text,encoding='utf8')
  else:shutil.copyfile(f,out)
  total+=out.stat().st_size;kept+=1
 manifest=dict(schema=1,commit=commit,previous_complete=snapshot,local_files=kept,pinned_external_payloads=external,Pages_bytes=total,bindings=bindings,scope='Only transport changes. Original scientific payload bytes remain available at immutable commits in the same repository; critical current validation JSON stays on Pages.')
 (dest/'report-data-transport-manifest.json').write_text(json.dumps(manifest,separators=(',',':')),encoding='utf8')
 assert total<900*1024**2,('Pages artifact must remain below900MiB',total)
 print(json.dumps({k:v for k,v in manifest.items() if k not in ['bindings','previous_complete']}),flush=True);return manifest
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--source',default='.');p.add_argument('--out',required=True);p.add_argument('--commit',default=os.environ.get('GITHUB_SHA'));a=p.parse_args();build(a.source,a.out,a.commit)
