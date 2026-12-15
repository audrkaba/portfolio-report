"""Independent public-artifact gate: every real US BUY/SELL > EUR1 or zero."""
from pathlib import Path
import argparse,hashlib,json
import numpy as np
from html.parser import HTMLParser
import re

def embedded_json_text(index):
 # Read the actual browser script text without a native DOM/XML parser. This
 # gate needs exactly three JSON scripts, not the surrounding large report.
 required={'current-portfolio-baskets','regime-netsd-data','selected-model-contracts'}
 class Scripts(HTMLParser):
  def __init__(self):super().__init__(convert_charrefs=False);self.active=None;self.parts={}
  def handle_starttag(self,tag,attrs):
   if tag!='script':return
   attrs=dict(attrs);key=attrs.get('id')
   if key not in required:return
   assert self.active is None and key not in self.parts,('Duplicate model payload',key)
   assert attrs.get('type')=='application/json',('Wrong model payload type',key)
   self.active=key;self.parts[key]=[]
  def handle_data(self,data):
   if self.active is not None:self.parts[self.active].append(data)
  def handle_endtag(self,tag):
   if tag=='script':self.active=None
  def handle_entityref(self,name):self.handle_data('&'+name+';')
  def handle_charref(self,name):self.handle_data('&#'+name+';')
 reader=Scripts()
 # Feed only small opening tags to the standard parser. Preserve script bodies
 # byte-for-byte; no large DOM or native XML reader is needed for JSON.
 for match in re.finditer(r'<script\b[^>]*>(.*?)</script\s*>',index,re.I|re.S):
  opening=match.group(0).split('>',1)[0]+'>'
  reader.feed(opening)
  if reader.active is not None:reader.handle_data(match.group(1))
  reader.feed('</script>')
 reader.close()
 assert set(reader.parts)==required and reader.active is None,'Missing or incomplete model payload'
 result={key:''.join(value) for key,value in reader.parts.items()}
 for value in result.values():json.loads(value)
 return result


def check(site):
 site=Path(site);manifest=site/'interactive/corrected-tree/manifest.json';meta=json.loads(manifest.read_text(encoding='utf8'));assets=meta['assets'];us=np.array([a.startswith(('US_','US:')) for a in assets]);cur=np.asarray(meta['current']);p0=np.asarray(meta['p0']);E=np.asarray(meta['sector_exposure_upper']);step=np.asarray(meta['unit']);upper=np.asarray(meta['upper']);fund=np.asarray(meta['fund'],bool);reference=np.asarray(meta['reference_only'],bool);hashes={'interactive/corrected-tree/manifest.json':hashlib.sha256(manifest.read_bytes()).hexdigest()};rows=[]
 modern='allocation_policy_sha256' in meta
 assert meta['execution_constraints']['no_sale_initial_purchase_cap_EUR']==(None if modern else 2000)
 assert meta['execution_constraints']['minimum_US_trade_EUR']==1 and meta['execution_constraints']['US_trade_comparison']=='strictly_greater'
 pools=meta['execution_constraints'].get('funding_pools')
 methodology=site/'portfolio-execution-methodology.json'
 if methodology.exists():
  declared=json.loads(methodology.read_bytes())
  assert pools and declared['model_input_hash']==meta['input_hash'],'Funding methodology is missing from this model revision'
  assert declared['constraint_policy']==meta['execution_constraints'],'Published methodology differs from actual model constraints'
 total=float(meta['execution_constraints'].get('total_initial_model_wealth_EUR',meta['wealth_EUR']))
 pool_minima=[]
 if pools:
  assert pools['cross_pool_transfers_allowed'] is False
  assert abs(float(pools['US']['opening_cash_EUR'])-(float(pools['US']['capital_contributed_EUR'])-float(pools['US']['acquisition_spend_to_date_EUR'])))<1e-8
  if not modern:assert float(pools['US']['opening_cash_EUR'])==264.98
  assert float(pools['BALTIC_ROBUR']['model_capital_EUR'])==15000
  us_cash=float(pools['US']['opening_cash_EUR']);nonus_cash=15000-float(cur[~us]@p0[~us])
  assert abs(total-(float(cur[us]@p0[us])+us_cash+15000))<1e-7
 def funding(q,before,price,prior_us,prior_nonus,cash):
  uc=prior_us-np.sum((q-before)[...,us]*price[...,us],axis=-1)
  bc=prior_nonus-np.sum((q-before)[...,~us]*price[...,~us],axis=-1)
  assert np.min(uc)>=-1e-7,'US purchase funded from another pool'
  assert np.min(bc)>=-1e-7,'Baltic/Robur purchase funded from another pool'
  assert np.allclose(uc+bc,cash,atol=1e-7,rtol=0),'Separate cash ledgers do not reconcile'
  if pools.get('sales_reinvestment_required'):
   assert np.all(uc<=np.asarray(prior_us)+1e-7),'US sale proceeds left uninvested'
   assert np.all(bc<=np.asarray(prior_nonus)+1e-7),'Baltic/Robur sale proceeds left uninvested'
  pool_minima.append((float(np.min(uc)),float(np.min(bc))))
  return uc,bc
 def read(path):
  p=site/path;raw=p.read_bytes();hashes[path]=hashlib.sha256(raw).hexdigest();return json.loads(raw)
 allocation=None
 if modern:
  from current_allocation_public_audit import prepare as prepare_allocation, node as audit_allocation_node
  allocation=prepare_allocation(site,meta,read)
  hashes['scripts/current_allocation_public_audit.py']=hashlib.sha256((Path(__file__).parent/'current_allocation_public_audit.py').read_bytes()).hexdigest()
 def node(q,before,price,cash,cap,assetcap,non_us_no_sale):
  q=np.asarray(q,float);before=np.asarray(before,float);price=np.asarray(price,float);cash=np.asarray(cash,float);value=q*price;invested=value.sum(axis=-1);delta=q-before;trade=np.abs(delta)*price
  assert np.isfinite(q).all() and np.isfinite(price).all() and (price>0).all() and (q>=-1e-8).all() and (cash>=-1e-7).all()
  assert (q<=upper+1e-7).all();assert np.allclose(q/step,np.rint(q/step),atol=1e-5,rtol=0)
  assert not np.any((trade[...,us]>0)&(trade[...,us]<=1.+1e-8)),'US trade not strictly above EUR1'
  if modern:audit_allocation_node(allocation,q,before,price,cash)
  else:assert (value@E.T<=.3*invested[...,None]+1e-7).all(),'Sector exceeds30% of invested securities'
  assert (value[...,us].sum(axis=-1)<=.3*invested+1e-7).all(),'US concentration exceeds30%'
  buy=np.maximum(delta,0)*price;assert (buy.sum(axis=-1)<=cap+1e-7).all() and (buy<=assetcap+1e-7).all()
  assert (delta[...,reference]<=1e-8).all();assert (np.count_nonzero(q[...,fund],axis=-1)<=4).all()
  if non_us_no_sale:assert (delta[...,~us]>=-1e-8).all()
  return trade[...,us][trade[...,us]>0]
 for family,cfg in meta['families'].items():
  prices=[read('interactive/corrected-tree/'+family+'/prices-'+str(i)+'.json') for i in range(cfg['branching'][0])]
  for model in cfg['models']:
   for policy in ['SALE','NO_SALE','NO_INITIAL_SALES']:
    prefix='interactive/corrected-tree/'+model+'/'+policy+'/';root=read(prefix+'root.json');summary=root['summary'];assert summary['input_hash']==meta['input_hash'] and summary['US_trade_minimum_policy']=='US_TRADE_STRICT_GT_EUR1_V2'
    q0=np.asarray(root['q0']);uncapped=modern or model.endswith('A');cap=np.inf if uncapped else (1000 if policy=='SALE' else 2000);assetcap=np.inf if uncapped else 750;futurecap=np.inf if uncapped else 1000
    assert summary['initial_stage_cap_EUR']==(None if uncapped else cap)
    trades=list(node(q0,cur,p0,summary['root_cash_EUR'],cap,assetcap,policy!='SALE'));assert abs(summary['root_cash_EUR']-(total-p0@q0))<1e-7;count=1
    if pools:root_us,root_nonus=funding(q0,cur,p0,us_cash,nonus_cash,summary['root_cash_EUR'])
    for branch,pr in enumerate(prices):
     dec=read(prefix+'branch-'+str(branch)+'.json');q=np.asarray(dec['q']);price=np.asarray(pr['prices']);parents=pr['parents'];lookup={global_id:i for i,global_id in enumerate(pr['indices'])};before=np.asarray([q0 if parent<0 else q[lookup[parent]] for parent in parents]);prior=np.asarray([summary['root_cash_EUR'] if parent<0 else dec['cash'][lookup[parent]] for parent in parents]);cash=np.asarray(dec['cash']);expected_cash=prior-np.sum((q-before)*price,axis=1);assert np.allclose(cash,expected_cash,atol=1e-7,rtol=0),'Self-financing cash mismatch'
     trades.extend(node(q,before,price,cash,futurecap,assetcap,policy=='NO_SALE'));count+=len(q)
     if pools:
      uc=np.empty(len(q));bc=np.empty(len(q))
      for i,parent in enumerate(parents):
       previous=lookup[parent] if parent>=0 else None
       assert previous is None or previous<i,'Funding replay requires topological node order'
       uc[i],bc[i]=funding(q[i],before[i],price[i],root_us if previous is None else uc[previous],root_nonus if previous is None else bc[previous],cash[i])
    rows.append(dict(model=model,policy=policy,decision_nodes=count,US_trades=len(trades),minimum_US_trade_EUR=float(min(trades)) if trades else None,passed=True))
 index=(site/'index.html').read_bytes().decode('utf8');embedded_text=embedded_json_text(index);baskets=json.loads(embedded_text['current-portfolio-baskets']);regimes=json.loads(embedded_text['regime-netsd-data'])
 def one(model,policy,basket):
  assert basket['US_trade_minimum_policy']=='US_TRADE_STRICT_GT_EUR1_V2'
  q=np.array([next((r['units'] for r in basket['rows'] if r['asset']==a),0.) for a in assets]);cap=np.inf if modern else 2000 if policy=='NO_SALE' else 1000;trades=node(q,cur,p0,total-q@p0,cap,np.inf if modern else 750,policy=='NO_SALE');rows.append(dict(model=model,policy=policy,decision_nodes=1,US_trades=len(trades),minimum_US_trade_EUR=float(min(trades)) if len(trades) else None,passed=True))
  if pools:funding(q,cur,p0,us_cash,nonus_cash,total-q@p0)
 for model,cases in baskets.items():
  if model in ['STOCHASTIC','STOCHASTIC2','stochA','stoch2A','NETSD']:continue
  for policy,basket in cases.items():one(model,policy,basket)
 for regime,cases in regimes['portfolios'].items():
  for policy,basket in cases.items():one('NETSD/'+regime,policy,basket)
 assert len(rows)==32,('Missing active model variants',len(rows));minimum=min(r['minimum_US_trade_EUR'] for r in rows if r['minimum_US_trade_EUR'] is not None)
 overview=read('current-overview.json');assert overview['model_input_hash']==meta['input_hash'];assert sum(p['status']=='available' and not p.get('analytical_benchmark') for p in overview['portfolio_comparison']['portfolios'])==32
 for p in overview['portfolio_comparison']['portfolios']:
  if p['status']!='available':continue
  if p.get('analytical_benchmark'):
   assert p['id'] in {'BASELINE:EW:ALL','BASELINE:EW:SELECTED'} and p['policy']=='BENCHMARK'
   assert p['model']=='EW_'+p['id'].split(':')[-1]
   q=np.array([p['units'].get(a,0.) for a in assets]);assert np.isfinite(q).all() and (q>=0).all() and not (q[reference]>0).any()
   values=q*p0;positive=values[values>0];assert len(positive)>0 and np.allclose(positive,15000/len(positive),rtol=1e-9,atol=1e-6),'Analytical benchmark must be actual equal EUR weights'
   continue
  q=np.array([p['units'].get(a,0.) for a in assets]);latest=p0.copy()
  for i,a in enumerate(assets):
   if a in overview['quotes']:latest[i]=overview['quotes'][a]['price_EUR']
  trade=np.abs(q-cur)*latest;assert not np.any((trade[us]>0)&(trade[us]<=1.+1e-8))
 # Bind non-tree active plan data semantically; presentation-only HTML edits remain allowed.
 embedded={k:hashlib.sha256(embedded_text[k].encode()).hexdigest() for k in ['current-portfolio-baskets','regime-netsd-data','selected-model-contracts']}
 proof=dict(passed=True,checker_source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),rule='Each nonzero US BUY and SELL is strictly above EUR1 at its own decision-node EUR price, including A variants',active_portfolio_variants=len(rows),decision_nodes_checked=sum(r['decision_nodes'] for r in rows),invalid_US_trades=0,minimum_US_trade_EUR=minimum,model_input_hash=meta['input_hash'],model_input_observation_dates=meta['market'],current_holding_positions=int((cur>0).sum()),no_sale_initial_cap_EUR=None if modern else 2000,later_standard_cap_EUR=None if modern else 1000,per_asset_standard_cap_EUR=None if modern else 750,sector_and_US_cap_fraction=.3,concentration_denominator='invested shares/funds excluding cash and fixed income',rows=rows,source_sha256=hashes,embedded_source_sha256=embedded)
 if modern:proof['sealed_allocation_rules']=dict(passed=True,version=allocation['contract']['version'],single_equity_cap=.3,base_sector_cap=.3,diversified_sector_cap=.4,funds_sector_exempt=True,minimum_position_fraction=.001,purchase_caps_removed=True)
 if pools and pools.get('sales_reinvestment_required'):proof['mandatory_sales_reinvestment']=dict(passed=True,scope='Every decision node and each separate funding pool; opening cash may remain unspent; node purchases cover node sale proceeds')
 if pools:proof['separate_funding_pools']=dict(passed=True,policy=pools,total_initial_model_wealth_EUR=total,minimum_US_cash_EUR=min(v[0] for v in pool_minima),minimum_BALTIC_ROBUR_cash_EUR=min(v[1] for v in pool_minima))
 return proof

def main():
 p=argparse.ArgumentParser();p.add_argument('--site',required=True);p.add_argument('--write',action='store_true');a=p.parse_args();data=check(a.site);out=Path(a.site)/'execution-validation.json'
 if a.write:out.write_text(json.dumps(data,indent=2),encoding='utf8')
 else:
  prior=json.loads(out.read_text(encoding='utf8'));assert prior==data,'Execution proof is stale; validate and review new model artifacts before publishing'
 print(json.dumps({k:v for k,v in data.items() if k not in ['rows','source_sha256','embedded_source_sha256']}))
if __name__=='__main__':main()
