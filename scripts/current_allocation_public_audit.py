"""Independent numerical checks of sealed Dec14 concentration and execution rules."""
import numpy as np
import hashlib
from pathlib import Path

VERSION='SECTOR40_EQUITY30_FUNDS_EXEMPT_NO_PURCHASE_CAPS_V2'

def prepare(site,meta,read):
    assert hashlib.sha256((Path(site)/'portfolio-allocation-policy.json').read_bytes()).hexdigest()==meta['allocation_policy_sha256']
    assert hashlib.sha256((Path(site)/'investment-eligibility.json').read_bytes()).hexdigest()==meta['investment_execution_policy_sha256']
    c=read('portfolio-allocation-policy.json')
    e=read('investment-eligibility.json')
    assert c['active'] and c['version']==VERSION
    assert c['aggregate_purchase_cap_per_stage_EUR'] is None
    assert c['initial_no_sale_purchase_cap_EUR'] is None
    assert c['purchase_cap_per_asset_per_stage_EUR'] is None
    assert c['base_sector_cap']==.3 and c['diversified_sector_cap']==.4
    assert c['maximum_direct_equity_weight']==.3 and c['separate_US_geographical_cap']==.3
    assert c['minimum_distinct_issuers']==2 and c['minimum_position_fraction']==.001
    assert e['active'] and e['minimum_position_fraction']==.001
    assert e['minimum_position_basis']=='total_portfolio_wealth'
    assert e['excluded_existing_position_mode']=='no_new_buys'
    assets=meta['assets'];fund=np.asarray([c['asset_classes'][a]=='Fund' for a in assets])
    assert fund.tolist()==meta['fund']
    exposure=np.asarray([c['sector_exposure_by_asset'][a] for a in assets],float).T
    assert np.all(exposure[:,fund]==0)
    assert np.array_equal(exposure,np.asarray(meta['sector_exposure_upper']))
    issuers=np.asarray([c['issuer_ids'][a] for a in assets])
    rows={r['asset']:r for r in e['assets']}
    assert set(assets)<=set(rows)
    blocked=np.asarray([bool(rows[a]['reference_only']) for a in assets])
    return dict(contract=c,eligibility=e,fund=fund,E=exposure,issuers=issuers,blocked=blocked)

def node(policy,q,before,price,cash):
    y=np.atleast_2d(q*price);prior=np.broadcast_to(before,np.shape(q))
    total=y.sum(1);cash=np.broadcast_to(cash,total.shape);wealth=total+cash
    assert (wealth>0).all()
    assert np.all((y<=1e-7)|(y>=.001*wealth[:,None]-1e-7)), 'Position below0.1% combined wealth'
    fund=policy['fund'];issuers=policy['issuers'];E=policy['E']
    if policy['contract'].get('maximum_single_asset_weight') is not None:
        assert policy['contract']['maximum_single_asset_weight']==.30
        assert np.all(y<=.30*total[:,None]+1e-7), 'Single share or fund exceeds 30%'
    assert np.all(y[:,~fund]<=.3*total[:,None]+1e-7), 'Single equity exceeds30%'
    for issuer in set(issuers[~fund]):
        mask=(issuers==issuer)&~fund
        assert np.all(y[:,mask].sum(1)<=.3*total+1e-7), 'Combined issuer exceeds30%'
    for sector in E:
        relevant=(sector>0)&~fund
        count=np.zeros(len(y),int)
        for issuer in set(issuers[relevant]):
            count+=np.any(y[:,relevant&(issuers==issuer)]>1e-7,axis=1)
        cap=np.where(count>=2,.4,.3)
        assert np.all(y@sector<=cap*total+1e-7), 'Conditional sector concentration exceeded'
    bad=policy['blocked']
    assert np.all(np.atleast_2d(q-prior)[:,bad]<=1e-8), 'Purchase of ineligible instrument'
