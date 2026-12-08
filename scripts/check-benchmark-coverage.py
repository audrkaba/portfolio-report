"""Fast publication guard: actual Berkshire coverage, not text-only presence."""
import argparse,json,hashlib,math,statistics
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--site',required=True);a=p.parse_args();s=Path(a.site)
read=lambda name:json.loads((s/name).read_text(encoding='utf8'))
d=read('current-overview.json');n=read('chapter3-current-performance.json');m=read('dominance-matrices.json')
assert n['source_sha256']==hashlib.sha256((s/'current-overview.json').read_bytes()).hexdigest(),'Stale native Current metrics'
entities={'CURRENT','SP500_EUR','OMXBBGI','BERKSHIRE_EUR'}
assert entities<=set(n['entities'])
for baseline in ['BASELINE:EW:ALL','BASELINE:EW:SELECTED']:
 if any(x['id']==baseline for x in d['portfolio_comparison']['portfolios']):
  assert baseline in n['entities']
  for period in d['periods']:assert len([r for r in n['rows'] if r['entity']==baseline and r['period']==period])==72
for period,window in d['periods'].items():
 assert entities<=set(window['metrics']),'Benchmark missing from Current overview '+period
 rows=[r for r in n['rows'] if r['period']==period]
 for entity in entities:assert len([r for r in rows if r['entity']==entity])==72,(period,entity)
 levels=d['benchmarks']['BERKSHIRE_EUR'];rr=[levels[i]/levels[i-1]-1 for i in range(1,len(levels)) if window['first']<d['dates'][i]<=window['last'] and levels[i] is not None and levels[i-1] is not None]
 native={r['metric']:r for r in rows if r['entity']=='BERKSHIRE_EUR'}
 assert native['ArithmeticReturn']['observations']==len(rr)
 assert abs(native['ArithmeticReturn']['value']-statistics.mean(rr))<1e-12
 assert abs(native['CumulativeReturn']['value']-(math.prod(1+x for x in rr)-1))<1e-11
assert m['source_sha256']==n['source_sha256']
assert {'SP500_EUR','OMXBBGI','BERKSHIRE_EUR'}<={r.get('benchmark_id') for r in m['entities']}
js=(s/'chapter3-current-diagnostics.js').read_text(encoding='utf8');assert js.count('Berkshire EUR')==2 and js.count("'BERKSHIRE_EUR'")>=2
c=read('chapter3-correlations.json');p=read('profile-portfolio-analysis.json')
benchmark_series={'B:SP500_EUR','B:OMXBBGI','B:BERKSHIRE_EUR'}
assert benchmark_series<=set(c['scopes']['PORTFOLIOS']['assets'])
assert {'CURRENT'}|benchmark_series==set(c['scopes']['BENCHMARKS']['assets'])
assert c['source_sha256']==p['source_current_sha256']==n['source_sha256']
for key in benchmark_series:
 assert key in p['series'] and any(x.get('series')==key and x.get('external_benchmark') and x.get('analytical_benchmark') for x in p['portfolios'])
 assert len(p['series'][key]['returns'])==len(p['dates'])
 for scope in c['samples'].values():
  block=scope['BENCHMARKS']
  assert all(len(row)==4 for row in block['methods']['pearson']['matrix'])
print(json.dumps(dict(passed=True,periods=len(d['periods']),native_Berkshire_values=72*len(d['periods']),native_total_values=len(n['rows']),dominance_benchmarks=3)))

# All three user-facing tabs must belong to this exact published overview.
w=read('current-performance-windows.json')
assert w['source_current_sha256']==hashlib.sha256((s/'current-overview.json').read_bytes()).hexdigest(),'Stale IS/OOS performance windows'
assert w['model_input_hash']==d['model_input_hash'] and w['full_replay_passed']
assert set(w['windows'])=={'IS','OOS'}
assert w['windows']['OOS']['observations']==126
assert w['windows']['IS']['observations']+126==len(d['dates'])-1
assert w['windows']['IS']['last']<w['windows']['OOS']['return_first']
for key,window in w['windows'].items():
 assert entities<=set(window['metrics']),('Missing IS/OOS benchmarks',key)
 assert {r['id'] for r in d['portfolio_comparison']['portfolios']}==set(window['portfolio_metrics']),('Missing IS/OOS portfolio',key)
 assert window['metrics']['CURRENT']['observations']==window['observations']
print(json.dumps(dict(IS_OOS_passed=True,IS_returns=w['windows']['IS']['observations'],OOS_returns=126)))

dist=read('portfolio-allocation-distances.json')
assert dist['source_sha256']==w['source_current_sha256'],'Stale Current allocation distances'
assert dist['Current_holdings']==d['holdings'],'Allocation distances use different Current quantities'
meta=read('interactive/corrected-tree/manifest.json')
assert meta['input_hash']==d['model_input_hash'],'Allocation distances use another model revision'
model_capital=float(meta['execution_constraints'].get('total_initial_model_wealth_EUR',meta['wealth_EUR']))
assert dist['basis_EUR']==model_capital,'Unexpected allocation-distance basis'
print(json.dumps(dict(Current_allocation_distances_passed=True,basis_EUR=model_capital)))
