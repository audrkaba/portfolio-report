import numpy as np
from numba import njit
from scoring import check_node
@njit(cache=True, nogil=True)
def rule_node(previous, cash, price, signals, E, upper, unit, fund, current, mu, initialcash, stagecap, assetcap, us, spent, mode, fraction, sales):
    q = previous.copy()
    wealth = cash + price @ q
    if mode == 0:
        return q
    order = np.argsort(signals)
    if mode >= 3 and (sales or np.any(us)):
        for j in order:
            if (sales or us[j]) and signals[j] < 0 and (q[j] > 0) and (not us[j] or q[j] * price[j] > 1.0 + 1e-08):
                cash += q[j] * price[j]
                q[j] = 0.0
    gross = 0.0
    usnew = 0.0
    for k in range(len(order) - 1, -1, -1):
        j = order[k]
        if signals[j] <= 0 or upper[j] <= q[j] + 1e-09:
            continue
        if fund[j] and q[j] <= 0 and (np.sum((q > 0) & fund) >= 4):
            continue
        available = min(cash, stagecap * fraction - gross, assetcap, wealth * fraction)
        if not np.isfinite(available):
            available = cash
        if us[j]:
            available = min(available, (0.3 * (q @ price) - np.sum((q * price)[us])) / 0.7)
        sectorvalue = E @ (q * price)
        for s in range(len(E)):
            if E[s, j] > 0.3:
                available = min(available, (0.3 * (q @ price) - sectorvalue[s]) / (E[s, j] - 0.3))
        delta = min(upper[j] - q[j], np.floor(max(0.0, available) / (price[j] * unit[j]) + 1e-08) * unit[j])
        if delta <= 0:
            continue
        if us[j] and delta * price[j] <= 1.0 + 1e-08:
            continue
        if current[j] == 0 and q[j] == 0:
            if fund[j] and delta * price[j] < 300 - 1e-07:
                continue
            if not fund[j] and (not us[j]) and (delta < unit[j]):
                continue
        q[j] += delta
        cash -= delta * price[j]
        gross += delta * price[j]
        if us[j]:
            usnew += delta * price[j]
    if check_node(q, previous, price, cash, wealth, E, upper, unit, fund, current, mu, initialcash, stagecap, assetcap, us, spent):
        return q
    return previous.copy()

@njit(cache=True, nogil=True)
def construct(q0, current, p0, node_prices, parents, signals, E, upper, unit, fund, mu, us, stagecap, assetcap, sales, initial_sales, initial_stage_cap, mode, fraction):
    initialcash = 15000.0 - p0 @ current
    c0 = 15000.0 - p0 @ q0
    if not initial_sales and np.any((q0 < current - 1e-08) & ~us):
        return None
    if not check_node(q0, current, p0, c0, 15000.0, E, upper, unit, fund, current, mu, initialcash, initial_stage_cap, assetcap, us, 0.0):
        return None
    spent0 = np.maximum(q0 - current, 0.0)[us] @ p0[us]
    qs = np.empty_like(node_prices)
    cash = np.empty(len(parents))
    spent = np.empty(len(parents))
    wealth = np.empty(len(parents))
    for i in range(len(parents)):
        parent = parents[i]
        prev = q0 if parent < 0 else qs[parent]
        prior = c0 if parent < 0 else cash[parent]
        prior_spent = spent0 if parent < 0 else spent[parent]
        p = node_prices[i]
        q = rule_node(prev, prior, p, signals[i], E, upper, unit, fund, current, mu, initialcash, stagecap, assetcap, us, prior_spent, mode, fraction, sales)
        cc = prior + p @ (prev - q)
        ww = prior + p @ prev
        if not check_node(q, prev, p, cc, ww, E, upper, unit, fund, current, mu, initialcash, stagecap, assetcap, us, prior_spent):
            return None
        qs[i] = q
        cash[i] = cc
        wealth[i] = ww
        spent[i] = prior_spent + np.maximum(q - prev, 0.0)[us] @ p[us]
    return (qs, cash, wealth, spent)
