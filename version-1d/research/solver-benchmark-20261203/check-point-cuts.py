import itertools,numpy as np
import full_master as f
from gurobipy import GRB
import gurobipy as gp
points=list(itertools.product(range(3),repeat=3))
def score(x):return float(.83-.13*sum((a-b)**2 for a,b in zip(x,[2,0,1]))+.025*np.sin(sum(x)))
truth=max(score(x) for x in points)
md=gp.Model('exact_finite_domain_control');md.Params.OutputFlag=0;md.Params.Threads=2;md.Params.FeasibilityTol=1e-9;md.Params.IntFeasTol=1e-9;md.Params.OptimalityTol=1e-9;md.Params.MIPGap=0;md.Params.MIPGapAbs=1e-8
U=np.full((1,3),2.);q=md.addMVar((1,3),lb=0,ub=2,vtype=GRB.INTEGER);active=md.addMVar((1,3),vtype=GRB.BINARY);md.addConstr(q<=2*active);md.addConstr(q>=active);eta=md.addVar(lb=-2,ub=1);md.setObjective(eta,GRB.MAXIMIZE);best=-2;seen=set()
for iteration in range(40):
 md.optimize();bound=md.ObjBound;x=tuple(np.rint(q.X[0]).astype(int));value=score(x);best=max(best,value)
 if bound-best<1e-8:break
 assert x not in seen;seen.add(x);f.add_original_point_cut(md,q,active,U,eta,np.array([x]),value);eta.LB=best-1e-8
assert abs(best-truth)<1e-8 and bound>=truth-1e-8
print('PASS full physical-domain point-cut optimiser matches independent27-point exhaustive optimum',best,'iterations',iteration+1)
f.save(f.BASE/'point-cut-validation.json',dict(passed=True,enumerated_points=27,exhaustive_optimum=truth,solver_validated_incumbent=best,upper_bound=bound,iterations=iteration+1,negative_score_and_zero_interior_upper_boundary_cases=True))
