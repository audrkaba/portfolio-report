"""Keep the latest known technical watch and event calendar independently available."""
import re,json
def span(text,ident):
 m=re.search(r'<(?P<tag>details|section)\b[^>]*\bid="'+re.escape(ident)+r'"[^>]*>',text)
 if not m:return None
 tag=m['tag'];depth=1
 for token in re.finditer(r'<(/?)'+tag+r'\b[^>]*>',text[m.end():]):
  depth+=-1 if token[1] else 1
  if depth==0:return m.start(),m.end()+token.end()
 raise AssertionError('Unclosed '+ident)
def ensure_watch(text,complete,payload):
 bounds=span(text,'daily-market-watch');assert bounds,'Watch host is required'
 block=text[slice(*bounds)]
 if 'id="watch-buy"' not in block or 'id="watch-sell"' not in block:
  old=span(complete,'daily-market-watch');assert old,'Last complete technical watch is required';block=complete[slice(*old)]
 assert 'id="watch-buy"' in block and payload.get('rows'),'Watch must retain known signals'
 block=re.sub(r'(<details\b[^>]*?)\sdata-report-state="[^"]*"',r'\1',block,count=1)
 block=block.replace('<details','<details data-report-state="known-watch"',1)
 block=block.replace(' - Under update','')
 block=re.sub(r'<p>US reference and risk analysis now includes.*?</p>','<p>US instruments are monitored alongside Baltic shares and funds. Saved model support and confirmed holdings are labelled separately; reference observations are not new portfolio orders. <a href="extended-reference.html">US-inclusive risk analysis</a>.</p>',block,flags=re.S)
 block=re.sub(r'<p\b[^>]*id="watch-known-model-date"[^>]*>.*?</p>','',block,flags=re.S)
 end=block.index('</summary>')+len('</summary>');note='<p id="watch-known-model-date">Model allocation context: '+str(payload.get('model_support_date','last validated snapshot'))+'. Signal inputs and latest quote dates are shown separately below.</p>';block=block[:end]+note+block[end:]
 text=text[:bounds[0]]+block+text[bounds[1]:]
 # The inline boot snapshot is required even if model-dependent sections are absent.
 pattern=r'<script\b(?=[^>]*\bid="daily-market-watch-data")[^>]*>.*?</script>'
 node='<script id="daily-market-watch-data" type="application/json">'+json.dumps(payload,ensure_ascii=True,allow_nan=False,separators=(',',':')).replace('</','<\\/')+'</script>'
 if re.search(pattern,text,re.S):text=re.sub(pattern,lambda m:node,text,count=1,flags=re.S)
 else:text=text.replace('</body>',node+'</body>',1)
 assert span(text,'upcoming-events'),'The last known event calendar must remain available'
 return text
