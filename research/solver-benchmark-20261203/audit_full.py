"""Independent native-law replay: prefix-CDF dominance, NumPy penalty and node contracts."""
import os,json,hashlib,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
os.environ.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1')
import numpy as np,psutil
BASE=Path(__file__).resolve().parent;ROOT=Path(r'D:/codex_temp/portfolio/daily/20261202_us_robur_full_ffa953ec_h16fb5165/runtime');D=ROOT/'data/corrected_models'/ROOT.parent.name
p=psutil.Process();p.cpu_affinity(p.cpu_affinity()[-2:]);TOL=1e-10
class Distribution:
 def __init__(self,x,p):
  order=np.argsort(x);self.x=x[order];w=p[order];self.mass=np.r_[0.,np.cumsum(w)];self.first=np.r_[0.,np.cumsum(w*self.x)];self.second=np.r_[0.,np.cumsum(w*self.x*self.x)]
def orders(a,b):
 t=np.unique(np.r_[a.x,b.x]);ia=np.searchsorted(a.x,t,side='right');ib=np.searchsorted(b.x,t,side='right');g1=a.mass[ia]-b.mass[ib];s=a.first[ia]-b.first[ib];g2=t*g1-s;g3=.5*(t*t*g1-2*t*s+a.second[ia]-b.second[ib]);mask=np.abs(g1[:-1])>1e-20;dx=np.zeros(len(t)-1);np.divide(-g2[:-1],g1[:-1],out=dx,where=mask);inside=mask&(dx>0)&(dx<np.diff(t));ext=g3[:-1][inside]+g2[:-1][inside]*dx[inside]+.5*g1[:-1][inside]*dx[inside]**2;third=np.r_[g3,ext]
 forward=[np.all(g1<=TOL)&np.any(g1< -TOL),np.all(g2<=TOL)&np.any(g2< -TOL),np.all(third<=TOL)&np.any(third< -TOL)&(a.first[-1]>=b.first[-1]-TOL)]
 reverse=[np.all(g1>=-TOL)&np.any(g1>TOL),np.all(g2>=-TOL)&np.any(g2>TOL),np.all(third>=-TOL)&np.any(third>TOL)&(b.first[-1]>=a.first[-1]-TOL)]
 return np.asarray(forward+reverse,dtype=np.int64)
def graph(I,kind):
 raw=I['probabilities'];valid=raw>0;prob=raw[valid]/raw[valid].sum();cur=(I['terminal']@I['current']+15000-I['p0']@I['current'])/15000-1;R=np.column_stack([I['terminal']/I['p0']-1,cur])[valid];refs=[Distribution(R[:,j],prob) for j in range(R.shape[1])];key=hashlib.sha256(R.tobytes()+prob.tobytes()+Path(__file__).read_bytes()).hexdigest();path=BASE/('independent-graph-'+kind+'.npz')
 if path.exists():
  z=np.load(path)
  if str(z['key'])==key:return refs,prob,z['matrix'].copy(),valid
 pairs=[(i,j) for i in range(len(refs)) for j in range(i)];M=np.zeros((len(refs),len(refs)),dtype=np.int64)
 def compare(x):
  i,j=x;return i,j,orders(refs[i],refs[j])
 with ThreadPoolExecutor(max_workers=2) as pool:
  for i,j,c in pool.map(compare,pairs):M[i,j]=sum(c[:3]);M[j,i]=sum(c[3:])
 np.savez_compressed(path,key=key,matrix=M);return refs,prob,M,valid

def verify(I,policy,q0,q,refs,prob,M,valid):
 p0=I['p0'];pn=I['node_prices'];cur=I['current'];unit=I['unit'];us=I['us'];fund=I['fund'];parents=I['parents'];allq=np.vstack([q0,q]);prev=allq[parents+1];delta=np.vstack([q0-cur,q-prev]);prices=np.vstack([p0,pn]);v=allq*prices;c0=15000-p0@q0;cash=np.zeros(len(q));wealth=np.zeros(len(q))
 for j,k in enumerate(parents):prior=c0 if k<0 else cash[k];wealth[j]=prior+pn[j]@prev[j];cash[j]=prior-pn[j]@(q[j]-prev[j])
 buy=np.maximum(delta,0)*prices;trade=np.abs(delta)*prices;mu=I['H'].mean(0);initial=15000-p0@cur
 checks=dict(physical_lattice=bool(np.allclose(allq/unit,np.rint(allq/unit),atol=1e-5,rtol=0)),bounds=bool((allq>=0).all() and (allq<=I['upper']+1e-7).all()),cash=bool(c0>=-1e-7 and (cash>=-1e-7).all()),strict_US=bool(not np.any((trade[:,us]>0)&(trade[:,us]<=1+1e-8))),purchase_caps=bool(buy[0].sum()<=(1000 if policy=='SALE' else 2000)+1e-7 and (buy[1:].sum(1)<=1000+1e-7).all() and (buy<=750+1e-7).all()),sectors=bool((v@I['sectors'].T<=.3*v.sum(1)[:,None]+1e-7).all()),US_cap=bool((v[:,us].sum(1)<=.3*v.sum(1)+1e-7).all()),fund_count=bool((np.count_nonzero(allq[:,fund],axis=1)<=4).all()),reference_only=bool((delta[:,I['reference_only']]<=1e-8).all()),mean_floor=bool(mu@(p0*q0/15000)>=mu@(p0*cur/15000)-1e-12 and (np.sum(mu*pn*q/wealth[:,None],axis=1)>=np.sum(mu*pn*cur/(pn@cur+initial)[:,None],axis=1)-1e-12).all()))
 if policy!='SALE':checks['initial_no_nonUS_sales']=bool((q0[~us]>=cur[~us]-1e-8).all())
 if policy=='NO_SALE':checks['later_no_nonUS_sales']=bool((delta[1:,~us]>=-1e-8).all())
 nf=(cur==0)&fund;ns=(cur==0)&~fund&~us;checks['new_lots']=bool(not np.any((allq[:,nf]>0)&(v[:,nf]<300-1e-7)) and not np.any((allq[:,ns]>0)&(allq[:,ns]<1)))
 values=(np.sum(I['terminal']*q[I['last_nodes']],axis=1)+cash[I['last_nodes']])/15000-1;A=Distribution(values[valid],prob);c=np.array([orders(A,b) for b in refs]);out=c[:,:3].sum(1);inc=c[:,3:].sum(1);degrees=M.sum(axis=0)+M.sum(axis=1);den=max(int(max(degrees+out+inc)),int(out.sum()+inc.sum()));net=float((out.sum()-inc.sum())/den) if den else 0.
 total=np.sum(q*pn,axis=1);weights=np.divide(q*pn,total[:,None],out=np.zeros_like(q),where=total[:,None]>0);new=(q>0)&(cur==0)&~fund;held=(q>0)&~fund;effective=np.divide(.001,np.sum(weights*weights,axis=1),out=np.zeros(len(q)),where=total>0);count=.00015*new.sum(1)**2;small=np.sum(.006*(np.maximum(.01-weights,0)/.01)**2*new,axis=1);dividend=np.sum(.0006*np.maximum(10-q*I['div'],0)*held,axis=1);liquid=(~fund)&(I['volume']>0);liquidity=np.sum(.002*(5*q[:,liquid]/I['volume'][liquid])**2,axis=1);cost=effective+count+small+dividend+liquidity;lb=.001*(total>0)+count+dividend;checks['proved_penalty_lower_bound']=bool((lb<=cost+1e-12).all());nodeweights=np.bincount(I['last_nodes'],weights=I['probabilities'],minlength=len(q));pen=float(nodeweights@cost)
 return dict(passed=all(checks.values()),checks=checks,terminal=dict(netSD=net,OUT=int(out.sum()),IN=int(inc.sum()),D=den,expected_return=float(prob@values[valid])),expected_penalty=pen,objective=net-pen,expected_penalty_lower_bound=float(nodeweights@lb),penalty_components={k:float(nodeweights@x) for k,x in [('effective_positions',effective),('new_share_count',count),('small_new_positions',small),('dividend',dividend),('liquidity',liquidity)]},nodes=len(q)+1,outcomes=len(values),minimum_cash_EUR=float(min(c0,cash.min())))

if __name__=='__main__':
 proofs=[];pooled=[]
 for model,kind in [('STOCHASTIC','original'),('STOCHASTIC2','weekly')]:
  I=dict(np.load(D/('context_'+kind+'.npz')));refs,prob,M,valid=graph(I,kind)
  parent=I['parents']+1;P=np.vstack([I['p0'],I['node_prices']]);lower=np.full(len(parent)+1,15000.)
  for n,k in enumerate(parent,1):lower[n]=lower[k]*min(1.,np.min(P[n]/P[k]))-1e-7
  mu=I['H'].mean(0);initial=15000-I['p0']@I['current'];minmean=float(np.min(np.sum(P*(I['current']*mu),axis=1)/(P@I['current']+initial)));assert lower.min()>0 and minmean>0
  configs=json.loads((BASE/'release-configurations.json').read_text())
  for policy in sorted({x['policy'] for x in configs if x['model']==model}):
   original=dict(np.load(D/model/policy/'policy.npz'));baseline=verify(I,policy,original['q0'],original['qs'],refs,prob,M,valid)
   for cfg in [x for x in configs if x['model']==model and x['policy']==policy]:
    config=cfg['name'];home=Path(cfg['home']);folder=home/model/policy;r=json.loads((folder/'result.json').read_text());q=dict(np.load(folder/'best-policy.npz'));v=verify(I,policy,q['q0'],q['qs'],refs,prob,M,valid);v['checks']['canonical_score_match']=all(v['terminal'][k]==r['best']['terminal'][k] for k in ['netSD','OUT','IN','D']);v['checks']['canonical_mean_match']=abs(v['terminal']['expected_return']-r['best']['terminal']['expected_return'])<1e-12;v['checks']['canonical_penalty_match']=abs(v['expected_penalty']-r['best']['expected_penalty'])<1e-10;v['checks']['global_bound_consistency']=r['original_upper_bound']>=v['objective']-1e-7;v['checks']['baseline_independently_verified']=baseline['passed'] and abs(baseline['objective']-r['baseline']['objective'])<1e-10;v['passed']=all(v['checks'].values());v.update(model=model,policy=policy,configuration=config,baseline=baseline,global_positive_wealth_lower_bound_EUR=float(lower.min()),positive_Current_mean_floor_min=minmean,method='independent prefix-CDF/TSD extrema, full reference graph, vectorised node/cash replay and NumPy penalty decomposition');(folder/'independent-validation.json').write_text(json.dumps(v,indent=2));proofs.append(v);print(config,model,policy,v['passed'],v['objective'],flush=True)
  candidates=[x for x in configs if x['model']==model]
  for target in sorted({x['policy'] for x in candidates}):
   options=[]
   for cfg in candidates:
    q=dict(np.load(Path(cfg['home'])/model/cfg['policy']/'best-policy.npz'));v=verify(I,target,q['q0'],q['qs'],refs,prob,M,valid)
    if v['passed']:options.append((v,q,cfg))
   assert options
   v,q,cfg=max(options,key=lambda x:x[0]['objective']);folder=BASE/'pooled'/model/target;folder.mkdir(parents=True,exist_ok=True);np.savez_compressed(folder/'best-policy.npz',q0=q['q0'],qs=q['qs']);record=dict(model=model,policy=target,origin=dict(configuration=cfg['name'],policy=cfg['policy']),validation=v);(folder/'independent-validation.json').write_text(json.dumps(record,indent=2));pooled.append(record)
   print('Pooled',model,target,v['passed'],v['objective'],cfg['name'],cfg['policy'],flush=True)
 (BASE/'pooled-validation.json').write_text(json.dumps(dict(passed=len(pooled)==len({(x['model'],x['policy']) for x in configs}) and all(v['validation']['passed'] for v in pooled),cases=pooled),indent=2))
 (BASE/'independent-validation.json').write_text(json.dumps(dict(passed=all(v['passed'] for v in proofs),cases=proofs),indent=2));assert len(proofs)==len(configs) and all(v['passed'] for v in proofs),'Independent full-law validation failed; do not publish'
