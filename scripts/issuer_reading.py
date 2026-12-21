from pathlib import Path
from html import escape
import json,csv,statistics as st,math,bisect,datetime as dt
read=lambda p:json.loads(Path(p).read_bytes())
D=Path('../daily/today/runtime/data')
criteria=read('investment-eligibility.json')
flags={x['asset']:x for x in criteria['assets']}
screen={x['asset']:x for x in csv.DictReader(open('stock_attractiveness.csv',encoding='utf-8-sig'))}
us={x['asset']:x for x in read('us-fundamentals.json')['rows']}
def consolidated_revenues():
    # Match the issuer, accession and both period boundaries before replacing a component.
    for k,item in us.items():
        prov=item['provenance']
        day=prov['retrieved_at'][:10].replace('-','')
        file=D/'us_fundamentals'/day/'raw'/(k+'.json')
        if not file.exists():continue
        facts=read(file)['facts'].get('us-gaap',{}).get('Revenues',{}).get('units',{})
        for period in prov['annual_periods']:
            orig=period['facts'].get('revenue') or {}
            if not orig.get('accn') or orig.get('tag')=='Revenues':continue
            same=[t for t in facts.get(orig['unit'],[]) if all(t.get(a)==orig.get(a) for a in ('accn','start','end'))]
            if len(same)==1 and same[0]['val']!=orig['val']:
                period['facts']['revenue']={**orig,**same[0],'tag':'Revenues'}
                item['consolidated_revenue_corrected']=True
consolidated_revenues()
financial={x['asset']:x['financials'] for x in read(D/'stock_attractiveness/scores.json')['rows']}
links={x['asset']:x['sources'].get('nasdaq') for x in read(D/'stock_attractiveness/scores.json')['rows']}
targets=read('insight-targets.json')
drivers={k:t for k,*t in [l.split('|') for l in Path('scripts/issuer-drivers.txt').read_text('utf8').splitlines() if l]}
def permitted(k):
 x=screen[k];e=flags.get(k,{})
 if not criteria['active'] or not e.get('additional_purchase_eligible') or e.get('reference_only') or e.get('missing_session_dates') or e.get('zero_volume_session_dates'):return False
 if x['excluded_from_portfolio']!='False' or x['price_date']!=criteria['volume_asof']:return False
 fields='price valuation quality technical ROE_3y_pct revenue_growth_3y_pct netSD_1y netSD_5y dividend_yield_pct dividend_peer_median_pct'
 if not all(x.get(f) and math.isfinite(float(x[f])) for f in fields.split()):return False
 f=Path('interactive/profile-smi/'+k+'.json')
 if not f.exists() or not financial.get(k,{}).get('net_income_m'):return False
 q=read(f)
 if q['dates'][-1]!=x['price_date'] or q['SMI'][-1] is None or q['signal'][-1] is None:return False
 if k.startswith('US_'):
  if k not in us or q['currency']!='USD':return False
  fx=us['US_AAPL']['provenance']['fx']
  if fx['date']!=x['price_date']:return False
  rate=float(fx['native_per_EUR'])
  if len(q['volume'])<5 or min(q['volume'][-5:])<=0 or sum(a*b for a,b in zip(q['low'][-5:],q['volume'][-5:]))/rate<1000:return False
 else:
  if x['liquidity_status']!='Minimum met' or float(x['last_week_turnover_EUR'])<1000:return False
  rate=1
 return abs(q['close'][-1]/rate/float(x['price'])-1)<.005
eligible={k for k in screen if permitted(k)}
assert not eligible-set(drivers),eligible-set(drivers)
def valid(k,d,v):
 return k in eligible and len(d)>=1000 and d[-1]==screen[k]['price_date'] and abs(v[-1]-float(screen[k]['price']))<.001 and all(math.isfinite(x) and x>0 for x in v)
def quant(v,p):
 z=sorted(v);i=(len(z)-1)*p;t=i-int(i)
 return z[int(i)]*(1-t)+z[math.ceil(i)]*t
def explain(k,d,v,table,pct,odds,season):
 x=screen[k];a=v[-1];topic,up,down,watch=drivers[k]
 q=read('interactive/profile-smi/'+k+'.json')
 parts=[]
 def h(t):parts.append('<h4>'+t+'</h4>')
 def p(t):parts.append('<p>'+t+'</p>')
 parts.append('<h3>'+escape(x['name'])+' · '+escape(topic)+'</h3>')
 fast=st.mean(v[-20:]);slow=st.mean(v[-200:]);mid=st.mean(v[-50:])
 smi=q['SMI'][-1];signal=q['signal'][-1]
 trend=('above both averages' if a>max(fast,slow) else 'below both averages' if a<min(fast,slow) else 'between or at the averages')
 p(f'<b>EUR {a:.4f} on {d[-1]}.</b> The close is {trend} (20 and 200 observations). '+('Momentum supports the recent move up.' if smi>signal and a>fast else 'Momentum is improving relative to its signal, but a recovery above the short average still needs confirmation.' if smi>signal else 'Momentum is lagging despite a close above the short average.' if a>fast else 'Momentum gives no confirmation of a rebound.'))
 p('<b>What to check in the next report.</b> '+escape(watch)+'.')
 p('<b>Case for a rise.</b> '+escape(up))
 p('<b>What could go wrong.</b> '+escape(down))
 h('Financial evidence')
 f=us[k]['financials'] if k in us else financial[k]
 source=us[k]['provenance']['source'] if k in us else links.get(k)
 if source and source.startswith('https://'):p(f'<a href="{escape(source)}">Financial source</a> · FY {escape(str(f["fiscal_year"]))} · Latest annual figures available in this screen.')
 if k in us:
  annual=us[k]['provenance']['annual_periods']
  z=[]
  for t in annual[:3]:
   income=t['facts']['income'];rev=t['facts'].get('revenue',{})
   z.append([t['end'],income['unit'],f"{rev['val']/1e6:,.1f}" if rev.get('unit')==income['unit'] else '—',f"{income['val']/1e6:,.1f}"])
  parts.append(table(['Year ended','Currency','Revenue (m)','Net income (m)'],z))
  last,prev=[t['facts']['income'] for t in annual[:2]]
  if prev['val']>0 and last['unit']==prev['unit']:
   p('Net income changed by '+pct(last['val']/prev['val']-1)+' year on year. '+('Look for a second year of improvement before extrapolating the gain.' if last['val']>prev['val'] else 'A recovery in the share price would need to anticipate stronger future earnings.'))
  p('SEC annual filing windows use the document filing date. Earnings may already have been known. Comparative annual figures can come from the same filing.')
  series=targets.get(k,{}).get('rows',[])
  z=[]
  for name,firm,rating,target,date in series:
   import re
   nums=re.findall(r'\$([0-9,.]+)',target)
   if not nums or not 0<=(dt.date.today()-dt.date.fromisoformat(date)).days<=120:continue
   n=float(nums[-1].replace(',',''))
   z.append([firm,date,target,pct(n/q['close'][-1]-1)])
  if z:
   h('How far are the published targets?')
   p(f"Comparison with the USD {q['close'][-1]:.2f} close, before currency changes or dividends. The targets below are a selection of opinions. Different horizons can make the targets hard to compare.")
   parts.append(table(['Firm','Date','Target in USD','Distance'],z))
   p('<a href="'+escape(targets[k]['url'])+'">Analyst sources</a>')
 else:
  p(f"Annual net income in the screen was EUR {f['net_income_m']:,.2f}m. "+('For a lender, loan losses and capital adequacy matter more than conventional industrial cash-flow multiples.' if k in ['LHV1T','CPA1T','ROE1L'] else ''))
 if k=='PKG1T':p('<a href="https://nasdaqbaltic.com/market/upload/reports/pkg/2026_q3_en_eur_con.pdf">Nine-month report</a> ? The price window starts on the report signature date. It does not establish when the market first learned the figures.')
 if k=='NCN1T':p('<a href="https://www.nasdaqbaltic.com/market/upload/reports/ncn/2026_q3_en.pdf">Nine-month report</a> ? Gross profit edged up to EUR 10.14m from EUR 9.92m, while gross margin fell to 4.7% from 6.7%. Higher revenue has not produced a comparable increase in gross profit.')
 if k not in ('LHV1T','CPA1T','ROE1L','US_JPM','US_AXP','US_BAC','US_SCHW','US_CB','US_BRK_B') and f.get('operating_cash_flow_m') is not None and f['net_income_m']>0:
  ratio=f['operating_cash_flow_m']/f['net_income_m']
  p(f'Operating cash flow was {ratio:.2f} times reported profit. '+('Cash from operations covered reported profit. Investment and debt service still compete with distributions.' if ratio>=1 else 'Cash from operations fell short of reported profit. Check working capital and one-off gains before assuming a repeat payout.'))
 h('When would the price evidence change?')
 p(f'20 / 50 / 200 close averages: EUR {fast:.4f}, {mid:.4f} and {slow:.4f}. The Stochastic Momentum Index is {smi:.1f} versus a signal of {signal:.1f} in the native quote series. '+('A close back below the 20-close average with SMI below its signal would weaken the near-term case.' if a>fast else 'A close above the 20-close average together with SMI above its signal would be an early recovery test.'))
 h('What happened after a similar trend?')
 p('Each row groups earlier starting points by whether the preceding 60-observation price change had the same sign as today. The range shows where the middle half of endpoints would fall from this close. No future financial report enters the selection.')
 z=[]
 for n in (20,60,126):
  idx=[i for i in range(len(v)-1-n,59,-n) if (v[i]>=v[i-60])==(v[-1]>=v[-61])]
  returns=[v[i+n]/v[i]-1 for i in idx];N=len(idx)
  if N<3:continue
  q1,med,q3=[a*(1+quant(returns,t)) for t in (.25,.5,.75)]
  hit=sum(max(v[i+1:i+n+1])>=1.05*v[i] for i in idx)
  end=sum(v[i+n]>=1.05*v[i] for i in idx)
  z.append([n,N,f'{q1:.3f}–{q3:.3f}',f'{med:.3f}',odds(hit,N),odds(end,N),odds(sum(t<=-.05 for t in returns),N)])
  if n==60:
   p(f'Over 60 observations, {hit} of {N} paths reached +5%. Of these, {hit-end} ended below that threshold. The worst endpoint in the sample was EUR {a*(1+min(returns)):.3f}. Losses beyond that remain possible.')
 if z:parts.append(table(['Steps','Windows','25–75% (EUR)','Median EUR','Hit +5%','End ≥ +5%','End ≤ −5%'],z))
 p('Parentheses show smoothed estimates, not guaranteed odds. Fewer than three matching windows are omitted. These are historical comparisons with no out-of-sample calibration.')
 if season:
  h('Timing and the risk of a temporary rebound')
  z=[]
  for j,n in enumerate([10,20,41,69],1):
   t=[row[j] for row in season]
   z.append([n,odds(sum(i>0 for i in t),len(t)),f'{a*(1+min(t)/100):.3f}',f'{a*(1+st.median(t)/100):.3f}',f'{a*(1+max(t)/100):.3f}'])
  parts.append(table(['Calendar days','Positive','Lowest EUR','Median EUR','Highest EUR'],z))
  m=sum(row[2]>0 and row[4]<=0 for row in season)
  p(f'In {m} of {len(season)} seasons an early gain on day 20 was gone by day 69. The table uses past calendar returns applied to the latest close. It cannot identify a precise turning date.')
 return ''.join(parts)
