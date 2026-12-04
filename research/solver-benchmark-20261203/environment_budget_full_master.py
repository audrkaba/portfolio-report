"""Full native-tree original-objective master with globally valid point cuts.

No scenario/asset reduction. The original scorer and complete penalty define f.
eta<=1-P_lower is a proved relaxation. At a sampled integer vector qbar,
eta<=f(qbar)+(1-f(qbar))*d(q,qbar), with d=0 iff q=qbar, d>=1 otherwise.
Original optimality bounds apply only after numerical and independent validation.
"""
import os,sys,time,json,hashlib,argparse,traceback
from pathlib import Path
from datetime import datetime,timezone
os.environ.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1',NUMEXPR_NUM_THREADS='1',CUDA_VISIBLE_DEVICES='',PORTFOLIO_GPU_ENABLED='0',GRB_LICENSE_FILE=r'C:\gurobi1400\gurobi.lic')
sys.path.insert(0,r'D:\codex_temp\portfolio\gurobi-research\gurobi13-site')
sys.path.insert(0,r'D:/codex_temp/portfolio/gurobi-research/stable-numeric-site')
import numpy as np,psutil
assert np.__version__=='1.26.4'
import gurobipy as gp
from gurobipy import GRB
from concurrent.futures import ThreadPoolExecutor
from scoring import TerminalScorer,sorted_distribution,penalties,check_node
from scoring_rules import construct
ROOT=Path(r'D:\codex_temp\portfolio\daily\20261202_us_robur_full_ffa953ec_h16fb5165\runtime');D=ROOT/'data/corrected_models'/ROOT.parent.name;BASE=Path(os.environ.get('GUROBI_FULL_HOME',str(Path(__file__).resolve().parent)))
os.environ['NUMBA_CACHE_DIR']=str(BASE/'numba-cache-stable126')
B=15000.
EPS=1e-7
THREADS=min(2,max(1,int(os.environ.get('PORTFOLIO_WORKERS','2'))))
def read(p):return json.loads(Path(p).read_text(encoding='utf8'))
def save(p,d):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);t=p.with_suffix('.tmp');t.write_text(json.dumps(d,indent=2,allow_nan=False),encoding='utf8');os.replace(t,p)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def status(out,phase,**kw):save(out/'status.json',dict(phase=phase,at_UTC=datetime.now(timezone.utc).isoformat(),**kw))
def scorer_for(I,kind):
 current=(I['terminal']@I['current']+B-I['p0']@I['current'])/B-1;refs=np.column_stack([I['terminal']/I['p0']-1,current]);prob=I['probabilities'];key=hashlib.sha256(refs.tobytes()+prob.tobytes()+Path(BASE/'scoring.py').read_bytes()).hexdigest();cache=BASE/('reference-'+kind+'.npz')
 if cache.exists():
  with np.load(cache) as z:
   if str(z['key'])==key:
    s=TerminalScorer.__new__(TerminalScorer);s.valid=prob>0;s.prob=prob[s.valid]/prob[s.valid].sum();s.references=refs[s.valid];s.pool=ThreadPoolExecutor(max_workers=THREADS);s.workers=THREADS;s.refs=[sorted_distribution(s.references[:,j],s.prob) for j in range(refs.shape[1])];s.by=z['by'].copy();s.matrix=z['matrix'].copy();s.reference_degree=z['degree'].copy();s.gpu=None;s.gpu_error=None;s.backend='CPU';s.timings={};return s
 s=TerminalScorer(refs,prob,workers=THREADS);np.savez_compressed(cache,key=key,by=s.by,matrix=s.matrix,degree=s.reference_degree);return s

def replay(I,q0,qs,policy,scorer):
 cur=I['current'];p0=I['p0'];pn=I['node_prices'];parents=I['parents'];unit=I['unit'];us=I['us'];E=I['sectors'];mu=I['H'].mean(0);initial=B-p0@cur;c0=B-p0@q0;N=len(parents)
 prev=np.vstack([q0,qs])[parents+1];cash=np.zeros(N);wealth=np.zeros(N)
 for j,k in enumerate(parents):prior=c0 if k<0 else cash[k];wealth[j]=prior+pn[j]@prev[j];cash[j]=prior+pn[j]@(prev[j]-qs[j])
 allq=np.vstack([q0,qs]);prices=np.vstack([p0,pn]);delta=np.vstack([q0-cur,qs-prev]);value=allq*prices;buy=np.maximum(delta,0)*prices;trade=np.abs(delta)*prices;meanroot=mu@(q0*p0/B);meanbase=mu@(cur*p0/B)
 tests=dict(physical_lattice=bool(np.allclose(allq/unit,np.rint(allq/unit),atol=1e-5,rtol=0)),bounds=bool((allq>=0).all() and (allq<=I['upper']+1e-7).all()),cash=bool(c0>=-1e-7 and (cash>=-1e-7).all()),strict_US=bool(not np.any((trade[:,us]>0)&(trade[:,us]<=1+1e-8))),purchase_caps=bool(buy[0].sum()<=(1000 if policy=='SALE' else 2000)+1e-7 and (buy[1:].sum(1)<=1000+1e-7).all() and (buy<=750+1e-7).all()),sectors=bool((value@E.T<=.3*value.sum(1)[:,None]+1e-7).all()),US_cap=bool((value[:,us].sum(1)<=.3*value.sum(1)+1e-7).all()),fund_count=bool((np.count_nonzero(allq[:,I['fund']],axis=1)<=4).all()),reference_only=bool((delta[:,I['reference_only']]<=1e-8).all()),mean_floor=bool(meanroot>=meanbase-1e-12 and (np.sum(mu*pn*qs/wealth[:,None],axis=1)>=np.sum(mu*pn*cur/(pn@cur+initial)[:,None],axis=1)-1e-12).all()))
 if policy!='SALE':tests['initial_non_US_sales']=bool((q0[~us]>=cur[~us]-1e-8).all())
 if policy=='NO_SALE':tests['later_non_US_sales']=bool((delta[1:,~us]>=-1e-8).all())
 nf=(cur==0)&I['fund'];ns=(cur==0)&~I['fund']&~us;tests['new_lots']=bool(not np.any((allq[:,nf]>0)&(value[:,nf]<300-1e-7)) and not np.any((allq[:,ns]>0)&(allq[:,ns]<1)))
 proof=dict(passed=all(tests.values()),checks=tests,nodes=N+1,outcomes=len(I['probabilities']),minimum_cash_EUR=float(min(c0,cash.min())))
 if not proof['passed']:return dict(validation=proof),cash,wealth
 returns=(np.sum(I['terminal']*qs[I['last_nodes']],axis=1)+cash[I['last_nodes']])/B-1;metric=scorer.score(returns);pen=float(I['probabilities']@penalties(qs,pn,cur,I['fund'],I['div'],I['volume'])[I['last_nodes']]);return dict(validation=proof,terminal=metric,expected_penalty=pen,objective=metric['netSD']-pen),cash,wealth

def add_original_point_cut(md,X,active,U,eta,bar,f,steps=None):
 if steps is None:steps=np.ones_like(U)
 zero=bar==0;positive=bar>0;distance=active[zero].sum()
 if positive.any():
  vals=bar[positive];upper=U[positive];x=X[positive];step=steps[positive];l=md.addMVar(len(vals),vtype=GRB.BINARY);r=md.addMVar(len(vals),vtype=GRB.BINARY);md.addConstr(l+r<=1);md.addConstr(x-vals<=np.maximum(0,upper-vals)*r-step*l);md.addConstr(x-vals>=step*r-vals*l);distance+=(l+r).sum()
 md.addConstr(eta<=f+1e-9+(1-f)*distance)

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--model',required=True);ap.add_argument('--policy',required=True);ap.add_argument('--seconds',type=int,default=int(os.environ.get('PORTFOLIO_SOLVER_TIME_LIMIT_SECONDS','3600')));ap.add_argument('--rounds',type=int,default=2);a=ap.parse_args();assert a.seconds>0,'Solver time limit must be positive seconds';out=Path(os.environ.get('GUROBI_FULL_OUTPUT',str(BASE)))/a.model/a.policy;out.mkdir(parents=True,exist_ok=True)
 proc=psutil.Process();proc.cpu_affinity(proc.cpu_affinity()[-THREADS:]);proc.nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
 kind='weekly' if a.model=='STOCHASTIC2' else 'original';cp=D/('context_'+kind+'.npz');I=dict(np.load(cp));meta=read(D/'inputs.json');I['assets']=meta['assets'];m=len(I['current']);N=len(I['parents']);T=N+1;pn=I['node_prices'];p0=I['p0'];P=np.vstack([p0,pn]);unit=I['unit'];cur=I['current'];us=I['us'];fund=I['fund'];reference=I['reference_only'];parent=I['parents']+1;mu=I['H'].mean(0);start=time.perf_counter();protected={str(p):sha(p) for p in [cp,D/'inputs.json',D/a.model/a.policy/'policy.npz',D/a.model/a.policy/'summary.json']}
 status(out,'reference_preparation',model=a.model,policy=a.policy,nodes=T,outcomes=len(I['probabilities']));scorer=scorer_for(I,kind)
 try:
  z=dict(np.load(D/a.model/a.policy/'policy.npz'));baseline,cash0,wealth0=replay(I,z['q0'],z['qs'],a.policy,scorer);assert baseline['validation']['passed'];assert abs(baseline['objective']-read(D/a.model/a.policy/'summary.json')['objective'])<1e-10
  best=baseline;bestq=np.vstack([z['q0'],z['qs']]);warm_sources=[]
  # Verified earlier Gurobi candidates are valid starting policies, not restrictions.
  if a.model=='STOCHASTIC':
   old=BASE.parent/'stochastic-20261203'/(a.policy+'_free_root.npz')
   if old.exists():
    zz=dict(np.load(old));val,_,_=replay(I,zz['q0'],zz['qs'],a.policy,scorer)
    if val['validation']['passed'] and val['objective']>best['objective']:best=val;bestq=np.vstack([zz['q0'],zz['qs']]);warm_sources.append('earlier verified full-node surrogate candidate')
  elif a.policy in ['SALE','NO_SALE']:
   old=BASE.parent/'stochastic-20261203'/(a.policy+'_free_root.npz')
   if old.exists():
    root=np.load(old)['q0'];sigma=np.maximum(I['H'].std(0),1e-6);signals=[I['conditional_returns'],np.broadcast_to(mu,pn.shape),I['conditional_returns']/sigma,.5*I['conditional_returns']+10*mu]
    for signal in signals:
     for mode in [0,1,3]:
      for fraction in [.5,1.]:
       trial=construct(root,cur,p0,pn,I['parents'],signal,I['sectors'],I['upper'],unit,fund,mu,us,1000.,750.,a.policy!='NO_SALE',a.policy=='SALE',1000. if a.policy=='SALE' else 2000.,mode,fraction)
       if trial is None:continue
       val,_,_=replay(I,root,trial[0],a.policy,scorer)
       if val['validation']['passed'] and val['objective']>best['objective']:best=val;bestq=np.vstack([root,trial[0]]);warm_sources.append('Gurobi root replayed on unchanged full weekly law and original recourse functions')
  # Resume preserved feasible incumbents and replay across compatible policy permissions.
  for home in [BASE,BASE/'v13',BASE/'presolve',BASE/'cli',Path(os.environ.get('GUROBI_FULL_OUTPUT',str(BASE/'env-budget')))]:
   for source_policy in ['SALE','NO_SALE','NO_INITIAL_SALES']:
    checkpoint=home/a.model/source_policy/'best-policy.npz'
    if not checkpoint.exists():continue
    try:zz=dict(np.load(checkpoint));val,_,_=replay(I,zz['q0'],zz['qs'],a.policy,scorer)
    except (OSError,ValueError):continue
    if val['validation']['passed'] and val['objective']>best['objective']+1e-12:best=val;bestq=np.vstack([zz['q0'],zz['qs']]);warm_sources.append('Preserved verified incumbent replayed under this target policy: '+source_policy)
  np.savez_compressed(out/'best-policy.npz',q0=bestq[0],qs=bestq[1:]);save(out/'best.json',best)
  import subprocess,gzip,re
  upper=1.  # Original objective <=1, also when reusing an existing export.
  source=BASE/'cli'/a.model/a.policy
  needed=['model.mps','seed.mst','matrix.npz','model-size.json']
  reusable=all((source/n).exists() for n in needed)
  if reusable:
   status(out,'reusing_preserved_full_model_export',nodes=T,outcomes=len(I['probabilities']))
   for name in needed:
    target=out/name
    if not target.exists():os.link(source/name,target)
   z=np.load(out/'matrix.npz');h=hashlib.sha256()
   for array in [np.asarray(z['shape'],dtype=np.int64),z['data'],z['indices'],z['indptr'],z['rhs'],z['sense'],z['c'],z['lower'],z['upper'],z['integ']]:h.update(array.tobytes())
   matrix_hash=h.hexdigest();z.close();save(out/'export-reuse.json',dict(source='completed sealed CLI export',matrix_sha256=matrix_hash,input_hash=meta['input_hash'],reused_without_rebuilding=True));warm_sources.append('Preserved full MPS and matched matrix export; no scenario or asset reduction')
  else:
   status(out,'full_master_build',nodes=T,assets=m,warm_objective=best['objective'])
   # Redundant, mathematically valid cash/quantity bounds from self financing and caps.
   wealthup=np.empty(T);wealthup[0]=B;up=np.empty((T,m));up[0]=np.minimum(I['upper']+EPS,cur+np.floor((750+1e-7)/(p0*unit))*unit);up[0]=np.minimum(up[0],(B+EPS)/p0);up[0,reference]=np.minimum(up[0,reference],cur[reference])
   for j,k in enumerate(parent,1):
    wealthup[j]=(wealthup[k]+EPS)*max(1.,np.max(P[j]/P[k]))+EPS;up[j]=np.minimum(I['upper']+EPS,up[k]+np.floor((750+1e-7)/(P[j]*unit))*unit);up[j]=np.minimum(up[j],(wealthup[j]+EPS)/P[j]);up[j,reference]=np.minimum(up[j,reference],up[k,reference])
   U=np.floor(up/unit+1e-7);K=np.rint(bestq/unit);assert (K<=U+1e-5).all()
   md=gp.Model(a.model+'_'+a.policy+'_original_objective');md.Params.Threads=THREADS;md.Params.TimeLimit=a.seconds;md.Params.NumericFocus=3;md.Params.Presolve=2;md.Params.FeasibilityTol=1e-9;md.Params.IntFeasTol=1e-9;md.Params.OptimalityTol=1e-9;md.Params.MIPGap=1e-6;md.Params.SoftMemLimit=64;md.Params.Method=1;md.Params.LogFile=str(out/'gurobi.log')
   Q=md.addMVar((T,m),lb=0,ub=U,vtype=GRB.INTEGER,name='physical_lots');Y=md.addMVar((T,m),lb=0,ub=U*unit*P,name='invested_EUR');md.addConstr(Y==Q*(unit*P));C=md.addMVar(T,lb=-EPS,ub=wealthup,name='cash');md.addConstr(C[0]+Y[0].sum()==B);md.addConstr(C[1:]+((Q[1:]-Q[parent])*(unit*pn)).sum(axis=1)==C[parent])
   active=md.addMVar((T,m),vtype=GRB.BINARY,name='held');md.addConstr(Y<=U*unit*P*active);minimum=unit*P;nf=fund&(cur==0);minimum[:,nf]=np.ceil((300-1e-7)/minimum[:,nf])*minimum[:,nf];md.addConstr(Y>=minimum*active);md.addConstr(active@fund.astype(float)<=4)
   buy=md.addMVar((T,m),lb=0,ub=750+EPS,name='gross_buys');md.addConstr(buy[0]>=Y[0]-cur*p0);md.addConstr(buy[1:]>=Y[1:]-Q[parent]*(unit*pn));md.addConstr(buy[0].sum()<=1000.+EPS if a.policy=='SALE' else buy[0].sum()<=2000.+EPS);md.addConstr(buy[1:].sum(axis=1)<=1000.+EPS)
   if a.policy!='SALE':md.addConstr(Q[0,~us]*unit[~us]>=cur[~us])
   if a.policy=='NO_SALE':md.addConstr(Q[1:,~us]>=Q[parent][:,~us])
   md.addConstr(Q[0,reference]*unit[reference]<=cur[reference]);md.addConstr(Q[1:,reference]<=Q[parent][:,reference]);md.addConstr(Y@(I['sectors']-.3).T<=1e-7);md.addConstr(Y@(us.astype(float)-.3)<=1e-7)
   initial=B-p0@cur;refmean=np.sum(P*(cur*mu),axis=1)/(P@cur+initial);assert (refmean>0).all();W=C[parent]+(Q[parent]*(unit*pn)).sum(axis=1);md.addConstr((1e6*mu)@Y[0]>=(refmean[0]-1e-12)*1e6*B);md.addConstr(Y[1:]@(1e6*mu)>=(refmean[1:]-1e-12)*1e6*W)
   ids=np.flatnonzero(us);Bflag=md.addMVar((T,len(ids)),vtype=GRB.BINARY,name='US_buy');Sflag=md.addMVar((T,len(ids)),vtype=GRB.BINARY,name='US_sell');md.addConstr(Bflag+Sflag<=1)
   threshold=(np.floor((1+1e-8)/(P[:,ids]*unit[ids]))+1)*P[:,ids]*unit[ids];delta0=Y[0,ids]-cur[ids]*p0[ids];delta=Y[1:,ids]-Q[parent][:,ids]*(unit[ids]*pn[:,ids]);maxsell=U[:,ids]*unit[ids]*P[:,ids];maxsell[0]=cur[ids]*p0[ids]
   md.addConstr(delta0<=(750+EPS)*Bflag[0]-threshold[0]*Sflag[0]);md.addConstr(delta0>=threshold[0]*Bflag[0]-maxsell[0]*Sflag[0]);md.addConstr(delta<=(750+EPS)*Bflag[1:]-threshold[1:]*Sflag[1:]);md.addConstr(delta>=threshold[1:]*Bflag[1:]-maxsell[1:]*Sflag[1:])
   # Proved lower bound on the ORIGINAL complete expected penalty.
   nodeprob=np.bincount(I['last_nodes']+1,weights=I['probabilities'],minlength=T);last=np.flatnonzero(nodeprob);prob=nodeprob[last];new=(cur==0)&~fund;count=md.addMVar(len(last),lb=0,ub=int(new.sum()),name='new_share_count');md.addConstr(count==active[last][:,new].sum(axis=1))
   shares=np.flatnonzero(~fund);dv=I['div'][shares];assert (dv>=0).all();shortfall=md.addMVar((len(last),len(shares)),lb=0,ub=10,name='dividend_shortfall');md.addConstr(shortfall>=10*active[last][:,shares]-Q[last][:,shares]*(unit[shares]*dv));md.addConstr(shortfall<=10*active[last][:,shares])
   square=md.addMVar(len(last),lb=0,ub=int(new.sum())**2,name='integer_count_squared')
   # The piecewise-linear epigraph is EXACT on every integer new-share count.
   for k in range(int(new.sum())):md.addConstr(square>=(2*k+1)*count-k*(k+1))
   eta=md.addVar(lb=best['objective']-1e-8,ub=1.,name='ORIGINAL_objective');lower=.001*float(prob.sum())+.00015*(prob@square)+.0006*(prob@shortfall.sum(axis=1));md.addConstr(1e6*eta+1e6*lower<=1e6,name='proved_penalty_relaxation');md.setObjective(1e6*eta,GRB.MAXIMIZE)
   def set_start(q,val):
    md.NumStart=0
    rv,cash,ww=replay(I,q[0],q[1:],a.policy,scorer);assert rv['validation']['passed'];qq=np.rint(q/unit);Q.Start=qq;Y.Start=q*P;C.Start=np.r_[B-p0@q[0],cash];active.Start=(q>0).astype(float);previous=np.vstack([cur,q[parent]]);changes=q-previous;buy.Start=np.maximum(changes,0)*P;Bflag.Start=(changes[:,ids]>0).astype(float);Sflag.Start=(changes[:,ids]<0).astype(float);count.Start=((q[last]>0)&new).sum(axis=1);square.Start=(((q[last]>0)&new).sum(axis=1))**2;shortfall.Start=np.maximum(10*(q[last][:,shares]>0)-q[last][:,shares]*dv,0);eta.Start=val['objective']
   set_start(bestq,best);md.update();build_seconds=time.perf_counter()-start;trace=[];cuts=0;upper=1.;seen=set()
   def point_cut(q,f):
    nonlocal cuts
    add_original_point_cut(md,Y,active,U*unit*P,eta,np.rint(q/unit)*unit*P,f,unit*P);cuts+=1
   # Seed point cut is valid on the entire original physical-unit domain.
   point_cut(bestq,best['objective']);md.update()
   save(out/'model-size.json',dict(nodes=T,outcomes=len(I['probabilities']),assets=m,variables=md.NumVars,integer_variables=md.NumIntVars,constraints=md.NumConstrs,quadratic_constraints=md.NumQConstrs,nonzeros=md.NumNZs,build_and_reference_seconds=build_seconds,no_scenario_or_asset_reduction=True))
   import subprocess,gzip,re
   md.write(str(out/'model.mps'));md.write(str(out/'seed.mst'));md.dispose();md=gp.read(str(out/'model.mps'));names=md.getAttr('VarName');assert names[:T*m]==['physical_lots['+str(i)+','+str(j)+']' for i in range(T) for j in range(m)]
   A=md.getA().tocsr();rhs=np.array(md.getAttr('RHS'));sense=np.array(md.getAttr('Sense'));c=-np.array(md.getAttr('Obj'));lower=np.array(md.getAttr('LB'));ub=np.array(md.getAttr('UB'));integ=np.array([0 if x=='C' else 1 for x in md.getAttr('VType')],dtype=np.int32);lower[lower< -1e50]=-np.inf;ub[ub>1e50]=np.inf;h=hashlib.sha256()
   for array in [np.asarray(A.shape,dtype=np.int64),A.data,A.indices,A.indptr,rhs,sense,c,lower,ub,integ]:h.update(array.tobytes())
   matrix_hash=h.hexdigest();np.savez_compressed(out/'matrix.npz',shape=A.shape,data=A.data,indices=A.indices,indptr=A.indptr,rhs=rhs,sense=sense,c=c,lower=lower,upper=ub,integ=integ)
   md.dispose();del md,A,rhs,sense,c,lower,ub,integ;import gc;gc.collect()
  controls=[];trace=[];successes=0
  for phase,warm in [('cold',False),('warm',True)]:
   status(out,'Gurobi_CLI_'+phase,nodes=T,outcomes=len(I['probabilities']));sol=out/(phase+'.sol');log=out/(phase+'.log');cmd=[r'C:/gurobi1400/win64/bin/gurobi_cl.exe','Threads=2','TimeLimit='+str(a.seconds),'SoftMemLimit=64','NumericFocus=3','Method=1','Presolve=2','FeasibilityTol=1e-9','IntFeasTol=1e-9','OptimalityTol=1e-9','MIPGap=1e-6','LogFile='+str(out/(phase+'-solver.log')),'ResultFile='+str(sol)]
   if warm:cmd.append('InputFile='+str(out/'seed.mst'))
   cmd.append(str(out/'model.mps'));then=time.perf_counter()
   with log.open('w') as stream:ret=subprocess.run(cmd,stdout=stream,stderr=subprocess.STDOUT).returncode
   text=log.read_text(errors='replace');matches=re.findall(r'Best objective ([^,]+), best bound ([^,]+), gap',text);value=bound=None
   if matches:
    try:value=float(matches[-1][0])/1e6
    except ValueError:pass
    try:bound=float(matches[-1][1])/1e6
    except ValueError:pass
   if bound is not None and np.isfinite(bound) and bound>=best['objective']-1e-7:upper=min(upper,bound)
   termination=17 if 'Memory limit reached' in text else 9 if 'Time limit reached' in text else 2 if 'Optimal solution found' in text else 11
   record=dict(solver='Gurobi14 CLI',status=termination,returncode=ret,seconds=time.perf_counter()-then,master_upper_bound=bound,master_incumbent=value,common_matrix_sha256=matrix_hash,original_scoring='returned policy only; no Python incumbent callback',presolve=2)
   if ret==0:successes+=1
   if sol.exists():
    q=np.zeros((T,m))
    with sol.open('r') as stream:
     for line in stream:
      if not line.startswith('physical_lots['):continue
      name,x=line.split();ij=name[len('physical_lots['):-1].split(',');q[int(ij[0]),int(ij[1])]=float(x)
    q=np.round(np.rint(q)*unit,6);val,_,_=replay(I,q[0],q[1:],a.policy,scorer);record['original_candidate']=val
    if val['validation']['passed'] and val['objective']>best['objective']+1e-12:best=val;bestq=q;np.savez_compressed(out/'best-policy.npz',q0=q[0],qs=q[1:]);save(out/'best.json',best)
   controls.append(record);save(out/'cli-controls.json',controls)
  assert successes,'Both standalone Gurobi process attempts failed; do not mark as completed'
  status(out,'HiGHS_separate_process',nodes=T,outcomes=len(I['probabilities']));subprocess.run([sys.executable,str(Path(__file__).resolve().parent/'highs_external.py'),str(out),str(a.seconds)],check=True)
  high=read(out/'highs.json');high['common_matrix_sha256']=matrix_hash
  if (out/'highs-q.npy').exists():
   q=np.round(np.rint(np.load(out/'highs-q.npy')[:T*m].reshape(T,m))*unit,6);val,_,_=replay(I,q[0],q[1:],a.policy,scorer);high['original_candidate']=val
   if val['validation']['passed'] and val['objective']>best['objective']+1e-12:best=val;bestq=q;np.savez_compressed(out/'best-policy.npz',q0=q[0],qs=q[1:]);save(out/'best.json',best)
  hb=high.get('master_upper_bound')
  if hb is not None and np.isfinite(hb) and hb>=best['objective']-1e-7:upper=min(upper,hb)
  save(out/'common-solver-control.json',dict(gurobi=controls[0],highs=high,identical_formulation=True,common_MPS_sha256=sha(out/'model.mps'),matrix_source='Re-read exact same MPS file consumed by standalone CLI',cold_starts=True,time_limit_per_solver=a.seconds,threads_per_solver=2,no_scenario_or_asset_reduction=True,Gurobi_interface='standalone CLI',Gurobi_presolve=2,HiGHS_presolve=True))
  assert upper>=best['objective']-1e-7
  result=dict(model=a.model,policy=a.policy,input_hash=meta['input_hash'],baseline=baseline,best=best,original_upper_bound=upper,original_gap_absolute=max(0.,upper-best['objective']),original_gap_percent=100*max(0.,upper-best['objective'])/abs(best['objective']),global_optimality_proved=upper-best['objective']<=1e-6,threads=2,asset_count=m,decision_nodes=T,terminal_outcomes=len(I['probabilities']),common_solver_control=read(out/'common-solver-control.json'),seconds_total=time.perf_counter()-start,warm_sources=warm_sources,iterations=controls,point_cuts=1,time_limit_seconds=a.seconds,time_limit_environment_variable='PORTFOLIO_SOLVER_TIME_LIMIT_SECONDS',code_sha256=sha(__file__),model_size=read(out/'model-size.json'),protected_inputs_unchanged=all(sha(p)==v for p,v in protected.items()))
  assert result['protected_inputs_unchanged'];save(out/'result.json',result);status(out,'completed',global_optimality_proved=result['global_optimality_proved']);print('FULL_NATIVE_CLI_COMPLETE',a.model,a.policy,result['original_gap_percent'],flush=True)
 finally:scorer.close()
if __name__=='__main__':main()
