"""Keep the1.1 heading immediately followed by its actual filters, without prose."""
from pathlib import Path
import re
INTRO=re.compile(r'(<details\b[^>]*\bid=["\x27]analytics-1-1["\x27][^>]*>\s*<summary\b[^>]*>.*?</summary>)(.*?)(<div\b[^>]*\bclass=["\x27][^"\x27]*\bprofile-filters\b[^"\x27]*["\x27][^>]*>)',re.S|re.I)
FOOTER='''<details id="report-supporting-links"><summary>Supporting information</summary><ul><li><a href="investment-rules.html">Investment eligibility rules</a></li><li><a href="#portfolio-execution-methodology">Portfolio methodology</a></li><li><a href="chart-styles.html">Chart colours and line styles</a></li><li><a href="allocation-candidates.html">Prior-rule allocation candidates</a></li></ul></details>'''

def clean(text):
 match=INTRO.search(text)
 if not match:return text
 middle=match[2]
 if re.search(r'<(?:script|table|canvas)\b',middle,re.I):raise ValueError('Refuse to remove scientific data while cleaning the1.1 introduction')
 text=text[:match.end(1)]+text[match.start(3):]
 text=re.sub(r'<details\b[^>]*\bid=["\x27]report-supporting-links["\x27][^>]*>.*?</details>','',text,flags=re.S|re.I)
 return text.replace('</body>',FOOTER+'</body>',1)

def install(site):
 path=Path(site)/'index.html';before=path.read_text(encoding='utf8');after=clean(before)
 if after!=before:
  temp=path.with_name('.profile-intro-clean.html');temp.write_text(after,encoding='utf8');temp.replace(path)
 return after!=before

def check(text):
 match=INTRO.search(text)
 if match and match[2].strip():raise ValueError('No explanatory text or supporting blocks are allowed before1.1 filters')
