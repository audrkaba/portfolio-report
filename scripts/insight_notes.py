"""Shared, dated interpretation for existing and additional instruments."""
from html import escape
from issuer_reading import explain,us
from pathlib import Path
import statistics as st, csv, json
scores={x['asset']:x for x in csv.DictReader(open('stock_attractiveness.csv',encoding='utf-8-sig'))}
def table(head,rows):
 def row(tag,values):
  return '<tr>'+''.join(f'<{tag} style="writing-mode:horizontal-tb;text-align:left;white-space:normal;padding:6px 9px">{escape(str(v))}</{tag}>' for v in values)+'</tr>'
 return '<div style="overflow:auto"><table style="width:100%;table-layout:auto"><thead>'+row('th',head)+'</thead><tbody>'+''.join(row('td',r) for r in rows)+'</tbody></table></div>'
def pct(x):return f'{100*x:+.1f}%'
def odds(k,n):return f'{k}/{n} ({(k+1)/(n+2):.1%})'
def note(k,d,v,season=None,events=None):
 x=scores.get(k,{})
 if len(v)<61:
  return '<p>Without a continuous closing series we cannot distinguish a stable price from a lack of transactions. Check the last trade, volume and bid–ask spread before interpreting any valuation score.</p>'
 a=v[-1];m=a/v[-21]-1;l=a/v[-61]-1
 lo=min(v[-60:]);hi=max(v[-60:]);mid=st.mean(v[-20:])
 text=[]
 def h(s):text.append('<h4>'+s+'</h4>')
 def p(s):text.append('<p>'+s+'</p>')
 if k in CASE and d[-1]=='2026-12-18':text.append(CASE[k])
 text.append(explain(k,d,v,table,pct,odds,season))
 h('Price trend and levels to watch')
 desc=('The latest decline interrupts a longer advance. A recovery would need to reverse the recent selling.' if l>0 and m<0 else 'The rebound has yet to offset the longer decline.' if m>0 and l<0 else 'Both horizons are positive. Buying after the advance leaves less room before the recent high.' if min(m,l)>0 else 'Both horizons are negative. A low price alone gives little evidence of a reversal.' if max(m,l)<0 else 'Little net movement can mask large swings within the period.')
 p(f'At EUR {a:.4f} on {d[-1]}, the change was {pct(m)} over 20 observations and {pct(l)} over 60. {desc}')
 p(f'The close is {pct(a/mid-1)} relative to the 20-observation mean of EUR {mid:.4f}. A move above EUR {hi:.4f} would exceed the highest of the last 60 closes. A fall below EUR {lo:.4f} would break the recent low. The distance to those levels is {pct(hi/a-1)} and {pct(lo/a-1)}, respectively.')
 if x.get('liquidity_status')!='Minimum met' and x and not k.startswith('US_'):
  p('Liquidity needs attention. The weekly turnover test is below its threshold or unverified. Sparse trades may make the displayed levels hard to execute.')
 if x:
  h('What supports or weakens the case')
  pairs=[(float(x[z]),z) for z in ('valuation','quality','technical') if x[z]]
  if len(pairs)>=2:
   high,low=max(pairs),min(pairs)
   p(f'Among the available screening components, {high[1]} ranks highest ({high[0]:.1f}/100) and {low[1]} lowest ({low[0]:.1f}/100). '+{'technical':'Check whether recent price weakness persists before relying on the fundamental score.','valuation':'Compare the earnings growth required by the price with the next reported figures.','quality':'Check whether reported profits translate into cash flow before treating a low valuation as an opportunity.'}[low[1]])
  if x['ROE_3y_pct'] and x['revenue_growth_3y_pct'] and not us.get(k,{}).get('consolidated_revenue_corrected'):
   p(f'The three-year screening figures through FY {escape(x["fiscal_year"])} show ROE of {float(x["ROE_3y_pct"]):.1f}% and revenue growth of {float(x["revenue_growth_3y_pct"]):+.1f}%. '+('A loss on equity weakens the case for sustainable payouts.' if float(x['ROE_3y_pct'])<0 else 'Declining sales put greater weight on margin recovery.' if float(x['revenue_growth_3y_pct'])<0 else 'Compare the next margin and cash-flow figures with sales growth.'))
  if x['netSD_1y'] and x['netSD_5y']:
   one,five=map(float,(x['netSD_1y'],x['netSD_5y']))
   p(f'Historical netSD is {one:.3f} in the one-year window versus {five:.3f} in the five-year window (difference {one-five:+.3f}). The shorter window shows '+('stronger' if one>five else 'weaker' if one<five else 'equal')+' relative performance on this measure. Short trading histories can limit coverage.')
  if k not in CASE and x['dividend_peer_median_pct'] and x['dividend_yield_pct']:
   y,b=map(float,(x['dividend_yield_pct'],x['dividend_peer_median_pct']))
   p(f'The historical yield in the dividend screen is {y:.2f}% against {b:.2f}% for the median of {x["dividend_peer_count"]} peers. '+('The premium depends on maintaining distributions. Check cash coverage and special payments.' if y>b else 'The income comparison gives little support for paying a premium. Capital appreciation matters more here.'))
 if season:
  z=[r[2] for r in season];med=st.median(z);mean=st.mean(z)
  h('How much weight to give the season')
  p(f'Across {len(z)} earlier seasons the 20-day change ranged from {min(z):+.2f}% to {max(z):+.2f}%. The median of {med:+.2f}% implies EUR {a*(1+med/100):.4f} at this starting price. '+('Fewer than three seasons are available. This is too little to establish a recurring pattern.' if len(z)<3 else f'The mean is {mean-med:+.2f} percentage points away from the median. '+('Large individual moves materially influence the average.' if abs(mean-med)>1 else 'The two central estimates are close, but the sample remains small.')))
 if events:
  kind,obs=max(events.items(),key=lambda z:len(z[1]));z=[r[2] for r in obs]
  p(f'The largest event sample is {escape(kind)}. Ten observations later the median change was {st.median(z):+.2f}% across {len(z)} events, with {sum(i<0 for i in z)} declines. '+('Cash dividends can offset part of an ex-date fall.' if 'dividend' in kind.lower() else 'Market moves and overlapping announcements can also explain these returns.'))
 if k in scores and k not in EXTRA:
  h('How often did an opportunity last?')
  z=[]
  for n in (5,10,20,60):
   paths=[v[i:i+n+1] for i in range(len(v)-1-n,-1,-n)]
   N=len(paths)
   z.append([n,odds(sum(t[-1]>t[0] for t in paths),N),odds(sum(max(t)>=1.05*t[0] for t in paths),N),odds(sum(t[-1]>=1.05*t[0] for t in paths),N),odds(sum(min(t)<=.95*t[0] for t in paths),N)])
  text.append(table(['Steps','End higher','Reach +5%','End ≥ +5%','Reach −5%'],z))
  p(f'From EUR {a:.4f}, +5% is EUR {a*1.05:.4f} and −5% is EUR {a*.95:.4f}. The gap between reaching and ending above +5% counts temporary gains. Counts use non-overlapping windows of recorded EUR prices back from {d[-1]} to {d[0]}. Parentheses give Beta(1,1) estimates. These do not condition on earnings or seasonality. Cash dividends are excluded.')
 return '<section class="investment-reading">'+''.join(text)+'</section>'
EXTRA=set(scores)-set(json.loads(Path('asset-event-timeline.json').read_bytes())['assets'])
CASE={}

CASE['TKM1T']="""<h3>TKM Grupp · Can the winter rally survive weak supermarket earnings?</h3>
<p><b>21 December 2026 · EUR 8.86 close on 18 December.</b> The winter record favours a rebound. For the recovery to last, look for improvement in Selver’s profits. Car sales alone have not protected group margins.</p>
<h4>What drove the decline</h4>
<p>The last pre-dividend close was EUR 9.90 on 27 March. The 30 March ex-date close was EUR 9.25. Adding the EUR 0.60 gross payment to EUR 8.86 leaves a return of −4.44% from 27 March versus a price decline of 10.51%. No subsequent month through November closed above the preceding month after April. A holder who bought after the ex-date did not receive that payment.</p>
<p>Q3 sales grew 8.2% to EUR 251.7m while pre-tax profit fell 11.7% to EUR 7.1m. Car trade sales rose 39.2%. Nine-month supermarket sales fell 3.8% and pre-tax profit fell from EUR 8.7m to EUR 5.6m. The next report should help distinguish temporary disruption from persistent margin pressure.</p>
<h4>Winter paths · 21 December to 28 February</h4>
<p>Rescaling each winter to EUR 8.86 gives a median February close of EUR 9.47 over 16 winters and EUR 9.29 in the five recent cases of declining nine-month profit. The shorter sample gives less comfort about holding gains. Each cell shows hits/trials and the smoothed Beta(1,1) estimate.</p>"""+table(['EUR level','Reach · 16 winters','End · 16 winters','Reach · profit down','End · profit down'],[[k,odds(a,16),odds(b,16),odds(c,5),odds(d,5)] for k,a,b,c,d in [('9.15',15,11,5,3),('9.30',13,10,5,2),('9.32077',13,9,5,2),('9.50',10,8,3,1)]])+"""
<p>At EUR 9.32077, four of thirteen recoveries faded below that level by the end of February. Even in the five weaker-profit winters, the price reached this level five times but finished there or higher only twice. The cohorts overlap. See section 4.2 for the selection rules.</p>
<h4>What would change the view?</h4>
<p><b>Recovery.</b> Regaining EUR 8.91 and then EUR 9.15 would clear the recent 50- and 200-close averages. Look for an improvement in supermarket profit alongside any move into EUR 9.30–9.50.</p>
<p><b>Downside.</b> A close below EUR 8.85 alongside another margin decline would weaken the seasonal case. At EUR 8.86, gross dividends of EUR 0.45, 0.50 and 0.60 would yield 5.08%, 5.64% and 6.77%. The prior payout is a reference only. A lower distribution would reduce the income cushion.</p>
<p><a href="https://www.tkmgrupp.ee/en/tkm-groups-third-quarter-sales-revenue-increased-by-8-2-to-e251-7-million/">TKM results</a> · <a href="https://view.news.eu.nasdaq.com/view?id=b69e5ffb656e8ca2593ae9b5f7d224119&amp;lang=en&amp;src=listed">Dividend</a> · <a href="https://nasdaqbaltic.com/statistics/en/instrument/EE0000001105/historical">Price history</a></p>"""
CASE['AKO1L']="""<h3>Akola · Can a January rebound survive the February report?</h3>
<p><b>21 December 2026 · EUR 1.66 close on 18 December.</b> The stock fell 11.47% from EUR 1.875 on 30 October. Including the EUR 0.12 gross dividend for eligible holders reduces the decline to 5.07%. The second drop came with earnings on 18 November, when the price fell 4.24% in one session.</p>
<p>Volume rose 11.3% and revenue rose 6.7%, but EBITDA fell 18% and net profit fell 40.1%. EBITDA margin narrowed from 9.19% to 7.06%. Grain quality, storage constraints, trading margins and milk prices weakened results. Poultry cushioned the decline. A larger harvest alone may not restore earnings.</p>
<h4>January strength and February risk</h4>
<p>Four of five January endpoints gained. The median January gain of 2.95% implies EUR 1.71. The unusually strong 2022–23 winter lifts the average. Without it, the average gain through January falls to 1.54%. The following dates isolate half-year reports from other earnings announcements.</p>"""+table(['Half-year report','5 sessions','10 sessions'],[['2023-02-28','−0.29%','−6.18%'],['2024-02-21','−4.04%','−11.21%'],['2025-02-19','+1.57%','−4.31%'],['2026-02-18','−3.24%','−5.41%']])+"""
<p>All four ten-session results were negative, averaging −6.78%. A repeat from EUR 1.73 would leave about EUR 1.61. This is a stress scenario with four observations. The broader market may have contributed.</p>
<p><b>Watch 17–18 February 2027.</b> A move above EUR 1.68 and EUR 1.70 would support a rebound toward the 200-close mean of EUR 1.73. Improving margins in the half-year report would strengthen the case for holding that gain. A break below EUR 1.65 alongside further margin erosion would weaken it.</p>
<p>At EUR 1.66 a repeat EUR 0.12 dividend would yield 7.23%. An EUR 0.08 payout would yield 4.82%. Lower profit makes cash coverage important.</p>
<p><a href="https://rss.globenewswire.com/news-release/2026/11/18/3405390/0/en/akola-group-generated-eur-30-million-ebitda-in-3-months-of-fy-2026-2027.html">Quarterly results</a> · <a href="https://www.globenewswire.com/news-release/2026/10/28/3390205/0/en/dividend-payment-procedure-for-shareholders-of-ab-akola-group.html">Dividend</a> · <a href="https://view.news.eu.nasdaq.com/view?id=b014cd1b72e88045a5a1ac682bf5ea72e&amp;lang=en&amp;src=listed">Calendar</a></p>"""
CASE['TAL1T']="""<h3>Tallink · A January traffic test and a February earnings test</h3>
<p><b>21 December 2026 · EUR 0.595 close on 18 December.</b> From EUR 0.654 on 11 November the price fell 9.02%. The next day was the EUR 0.03 ex-date. Including that payment leaves a 4.43% gross loss for eligible holders. Almost half the decline reflects the cash distribution.</p>
<p>Q3 revenue grew 5.8%, yet EBITDA declined from EUR 68.9m to EUR 67.9m as fuel costs rose EUR 9.2m. Lower depreciation helped reported profit. Net debt fell to EUR 398.6m. November passenger traffic declined 1.3% while cargo rose 10.7%. A recovery in passengers alongside sustained freight demand would improve the outlook.</p>
<h4>Dates and reversal signals</h4>
<p><b>5 January 2027.</b> The December traffic release is the first test. Ten-session returns following the last four January releases were all positive, averaging +1.62%. Look for a close above EUR 0.602–0.610 and an SMI crossover. RSI near 28 alone did not confirm a reversal. Below EUR 0.58, reassess the rebound case.</p>
<p><b>18–19 February.</b> Check the full-year figures, charter renewals and payout capacity. Ten-session returns around the last four annual results averaged +3.33%. The EUR 0.06 paid in 2026 would yield 10.08% at this close. Repeating it would cost roughly EUR 44.9m versus about EUR 31.6m trailing net profit to September. A reduction is a material risk.</p>
<h4>2027 valuation sensitivity</h4>
<p>Hold enterprise value at 6.4 times EBITDA, subtract net debt and divide by 748.8m shares. These illustrative operating assumptions give price levels, not analyst targets or a forecast of the annual average.</p>"""+table(['Scenario','EBITDA, EUR m','Net debt, EUR m','EUR per share'],[['Fuel pressure',118,410,'0.46'],['Gradual recovery',135,390,'0.63'],['Stronger demand',150,375,'0.78']])+"""
<p><a href="https://view.news.eu.nasdaq.com/view?id=b9704ec5e7ba49944fcc817f443244708&amp;lang=en&amp;src=listed">Tallink results</a> · <a href="https://image.tallink.com/image/upload/grupp/documents/traffic-volumes/2026/2026-11-traffic-volumes-en.pdf">Traffic</a> · <a href="https://company.tallink.com/for-investors/reports-and-financial-key-figures">Calendar</a> · <a href="https://view.news.eu.nasdaq.com/view?id=b0b065666577ac894fd49a8469ed922cc&amp;lang=en&amp;src=listed">Dividend decision</a></p>"""
