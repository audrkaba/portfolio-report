"""Three-year statements for shares that passed the Insights screen."""
from issuer_reading import read,D,us,screen,drivers,eligible
from pathlib import Path
import json,math
def parse(x):
    try:
        n=float(str(x).replace(',',''))
        return n if math.isfinite(n) else None
    except ValueError:return None

def build(keys):
    out={}
    for k in sorted(set(keys)&eligible):
        financial=k in {'CPA1T','ROE1L','LHV1T','US_BAC','US_JPM','US_SCHW','US_AXP','US_BRK_B','US_CB'}
        series=[]
        if k in us:
            prov=us[k]['provenance']
            unit=prov['native_currency']
            url=prov['source']
            source='SEC / issuer financial statements'
            for period in reversed(prov['annual_periods'][:3]):
                facts=period['facts']
                row={'year':period['end']}
                for key in ['income','revenue','equity','assets','ocf','capex']:
                    f=facts.get(key) or {}
                    row[key]=f['val']/1e6 if f.get('unit')==unit and f.get('val') is not None else None
                if row['capex'] is not None and row['ocf'] is not None:
                    row['fcf']=row['ocf']-abs(row['capex'])
                series.append(row)
        else:
            src=read(D/'stock_attractiveness'/'fundamentals'/(k+'.json'))
            tab=src['tabs']['Overview']
            data=tab['tables']['OverviewFinancials']
            url=tab['url'];unit='EUR';source='Morningstar annual statements'
            for i,y in enumerate(data['years']):
                row={'year':y}
                for key,name in [('income','Income Statement / Net Income'),('revenue','Income Statement / Revenue'),('equity','Balance Sheet / Total Equity'),('assets','Balance Sheet / Total Assets'),('ocf','Cash Flow / Operating Cash Flow'),('fcf','Cash Flow / Free Cash Flow')]:
                    row[key]=parse(data['rows'][name][i])
                series.append(row)
        assert len(series)==3 and all(z['assets'] and z['income'] is not None and z['equity'] is not None for z in series),k
        for z in series:
            if financial:
                for key in ('ocf','capex','fcf'):z.pop(key,None)
            elif z['revenue'] and z['revenue']>0:
                z['margin']=100*z['income']/z['revenue']
            z['capital']=100*z['equity']/z['assets']
            z['roa']=100*z['income']/z['assets']
            if z['equity']>0:z['roe']=100*z['income']/z['equity']
        out[k]=dict(rows=series,unit=unit,financial=financial,source=source,url=url,watch=drivers[k][-1],asof=screen[k]['price_date'])
    Path('profile-fundamentals.json').write_bytes(json.dumps(out,ensure_ascii=False,allow_nan=False).encode())
    print('Fundamental analysis',len(out))
if __name__=='__main__':build(read('seasonal-insights.json')['assets'])
