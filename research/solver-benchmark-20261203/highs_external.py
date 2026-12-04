import sys,os,time,json,warnings
from pathlib import Path
os.environ.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1')
import numpy as np
from scipy.sparse import csr_matrix
from scipy.optimize import milp,Bounds,LinearConstraint
out=Path(sys.argv[1]);z=np.load(out/'matrix.npz');A=csr_matrix((z['data'],z['indices'],z['indptr']),shape=tuple(z['shape']));sense=z['sense'];rhs=z['rhs'];lo=np.where((sense=='>')|(sense=='='),rhs,-np.inf);hi=np.where((sense=='<')|(sense=='='),rhs,np.inf);start=time.perf_counter()
with warnings.catch_warnings(record=True) as caught:fit=milp(z['c'],integrality=z['integ'],bounds=Bounds(z['lower'],z['upper']),constraints=LinearConstraint(A,lo,hi),options=dict(time_limit=float(sys.argv[2]),threads=2,presolve=True,mip_rel_gap=1e-6,mip_feasibility_tolerance=1e-9,primal_feasibility_tolerance=1e-9))
r=dict(solver='SciPy-HiGHS separate process',status=int(fit.status),message=fit.message,seconds=time.perf_counter()-start,threads=2,presolve=True,master_upper_bound=-float(fit.mip_dual_bound)/1e6 if getattr(fit,'mip_dual_bound',None) is not None else None,master_incumbent=-float(fit.fun)/1e6 if fit.fun is not None else None,option_warnings=[str(w.message) for w in caught]);
for key in ['master_upper_bound','master_incumbent']:
 if r[key] is not None and not np.isfinite(r[key]):r[key]=None
(out/'highs.json').write_text(json.dumps(r,indent=2,allow_nan=False))
if fit.x is not None:np.save(out/'highs-q.npy',fit.x)
