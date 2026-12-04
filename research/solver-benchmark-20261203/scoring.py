import os,time,numpy as np
from numba import njit
from concurrent.futures import ThreadPoolExecutor
@njit(nogil=True, cache=True)
def weighted_orders(a, wa, b, wb, tolerance=1e-10):
    """Six directional orders for sorted atomic probability distributions."""
    ia = ib = 0
    pa = pb = sa = sb = sqa = sqb = 0.0
    previous = 0.0
    g1 = g2 = g3 = 0.0
    has = False
    ok = np.ones(6, np.bool_)
    strict = np.zeros(6, np.bool_)
    while ia < len(a) or ib < len(b):
        x = min(a[ia] if ia < len(a) else np.inf, b[ib] if ib < len(b) else np.inf)
        if has and abs(g1) > 1e-20:
            dx = -g2 / g1
            if 0 < dx < x - previous:
                gap = g3 + g2 * dx + 0.5 * g1 * dx * dx
                if gap > tolerance:
                    ok[2] = False
                    strict[5] = True
                if gap < -tolerance:
                    ok[5] = False
                    strict[2] = True
        while ia < len(a) and a[ia] <= x:
            pa += wa[ia]
            sa += wa[ia] * a[ia]
            sqa += wa[ia] * a[ia] * a[ia]
            ia += 1
        while ib < len(b) and b[ib] <= x:
            pb += wb[ib]
            sb += wb[ib] * b[ib]
            sqb += wb[ib] * b[ib] * b[ib]
            ib += 1
        g1 = pa - pb
        g2 = pa * x - sa - (pb * x - sb)
        g3 = ((pa - pb) * x * x - 2 * x * (sa - sb) + sqa - sqb) / 2
        for k, gap in enumerate((g1, g2, g3)):
            if gap > tolerance:
                ok[k] = False
                strict[k + 3] = True
            if gap < -tolerance:
                ok[k + 3] = False
                strict[k] = True
        previous = x
        has = True
    if sa < sb - tolerance:
        ok[2] = False
    if sb < sa - tolerance:
        ok[5] = False
    return (ok & strict).astype(np.int64)

def sorted_distribution(values, weights):
    order = np.argsort(values)
    return (np.ascontiguousarray(values[order]), np.ascontiguousarray(weights[order]))

class TerminalScorer:

    def __init__(self, references, probabilities, workers=48):
        p = np.asarray(probabilities, dtype=float)
        r = np.asarray(references, dtype=float)
        assert r.ndim == 2 and len(p) == len(r) and np.isfinite(p).all() and (p >= 0).all() and (abs(p.sum() - 1) < 1e-08)
        self.valid = p > 0
        self.prob = p[self.valid] / p[self.valid].sum()
        self.references = r[self.valid]
        assert np.isfinite(self.references).all()
        self.pool = ThreadPoolExecutor(max_workers=workers)
        self.workers = workers
        self.refs = [sorted_distribution(self.references[:, i], self.prob) for i in range(r.shape[1])]
        weighted_orders(np.array([0.0]), np.array([1.0]), np.array([1.0]), np.array([1.0]))
        pairs = [(i, j) for i in range(len(self.refs)) for j in range(i)]

        def compare(pair):
            i, j = pair
            return (i, j, weighted_orders(*self.refs[i], *self.refs[j]))
        self.by = np.zeros((3, len(self.refs), len(self.refs)), dtype=np.int64)
        for i, j, c in self.pool.map(compare, pairs):
            self.by[:, i, j] = c[:3]
            self.by[:, j, i] = c[3:]
        self.matrix = self.by.sum(0)
        self.reference_degree = self.matrix.sum(0) + self.matrix.sum(1)
        self.gpu = None
        self.gpu_error = None
        self.backend = 'CPU'
        self.timings = {}

    def cpu_counts(self, values):
        a, wa = sorted_distribution(values, self.prob)
        return np.array(list(self.pool.map(lambda ref: weighted_orders(a, wa, *ref), self.refs)))

    def gpu_counts(self, values):
        from gpu_compute import bootstrap
        bootstrap()
        import cupy as cp
        if self.gpu is None:
            self.gpu = []
            for b, wb in self.refs:
                x = cp.asarray(b)
                w = cp.asarray(wb)
                self.gpu.append((x, cp.r_[0.0, cp.cumsum(w)], cp.r_[0.0, cp.cumsum(w * x)], cp.r_[0.0, cp.cumsum(w * x * x)]))
        a, wa = sorted_distribution(values, self.prob)
        a = cp.asarray(a)
        wa = cp.asarray(wa)
        pa = cp.r_[0.0, cp.cumsum(wa)]
        sa = cp.r_[0.0, cp.cumsum(wa * a)]
        qa = cp.r_[0.0, cp.cumsum(wa * a * a)]
        meansa = sa[-1]
        counts = []
        for b, pb, sb, qb in self.gpu:
            x = cp.concatenate([a, b])
            ia = cp.searchsorted(a, x, side='right')
            ib = cp.searchsorted(b, x, side='right')
            g1 = pa[ia] - pb[ib]
            g2 = x * g1 - sa[ia] + sb[ib]
            g3 = 0.5 * (x * x * g1 - 2 * x * (sa[ia] - sb[ib]) + qa[ia] - qb[ib])
            nexta = cp.where(ia < len(a), a[cp.minimum(ia, len(a) - 1)], cp.inf)
            nextb = cp.where(ib < len(b), b[cp.minimum(ib, len(b) - 1)], cp.inf)
            dx = -g2 / cp.where(cp.abs(g1) > 1e-20, g1, 1.0)
            valid = (dx > 0) & (dx < cp.minimum(nexta, nextb) - x) & (cp.abs(g1) > 1e-20)
            extrema = cp.where(valid, g3 + g2 * dx + 0.5 * g1 * dx * dx, 0.0)
            tol = 1e-10
            forward = cp.array([cp.all(g1 <= tol) & cp.any(g1 < -tol), cp.all(g2 <= tol) & cp.any(g2 < -tol), cp.all(g3 <= tol) & cp.all(extrema <= tol) & (cp.any(g3 < -tol) | cp.any(extrema < -tol)) & (meansa >= sb[-1] - tol)])
            reverse = cp.array([cp.all(g1 >= -tol) & cp.any(g1 > tol), cp.all(g2 >= -tol) & cp.any(g2 > tol), cp.all(g3 >= -tol) & cp.all(extrema >= -tol) & (cp.any(g3 > tol) | cp.any(extrema > tol)) & (sb[-1] >= meansa - tol)])
            counts.append(cp.concatenate([forward, reverse]))
        return cp.asnumpy(cp.stack(counts)).astype(np.int64)

    def calibrate(self, values):
        values = np.asarray(values)[self.valid]
        start = time.perf_counter()
        cpu = self.cpu_counts(values)
        self.timings['CPU_seconds'] = time.perf_counter() - start
        if os.environ.get('PORTFOLIO_GPU_ENABLED', '1') != '0':
            try:
                self.gpu_counts(values)
                start = time.perf_counter()
                gpu = self.gpu_counts(values)
                self.timings['GPU_seconds'] = time.perf_counter() - start
                assert np.array_equal(cpu, gpu), 'CUDA dominance differs from exact CPU merge'
                if self.timings['GPU_seconds'] < self.timings['CPU_seconds']:
                    self.backend = 'GPU'
            except Exception as e:
                self.gpu_error = str(e)
        return {'selected_backend': self.backend, 'workers': self.workers, **self.timings, 'GPU_error': self.gpu_error}

    def score(self, values, verify=False):
        values = np.asarray(values, dtype=float)[self.valid]
        assert np.isfinite(values).all()
        counts = self.gpu_counts(values) if self.backend == 'GPU' else self.cpu_counts(values)
        if verify and self.backend == 'GPU':
            assert np.array_equal(counts, self.cpu_counts(values))
        outgoing = counts[:, :3].sum(1)
        incoming = counts[:, 3:].sum(1)
        out = int(outgoing.sum())
        inc = int(incoming.sum())
        den = max(int((self.reference_degree + outgoing + incoming).max()), out + inc)
        return {'netSD': float((out - inc) / den) if den else 0.0, 'OUT': out, 'IN': inc, 'D': den, 'expected_return': float(self.prob @ values), 'scenarios': len(values), 'probability_mass': float(self.prob.sum()), 'OUT_by_order': counts[:, :3].sum(0).tolist(), 'IN_by_order': counts[:, 3:].sum(0).tolist()}

    def close(self):
        self.pool.shutdown()

@njit(cache=True, nogil=True)
def check_node(q, previous, price, cash, wealth, E, upper, unit, fund, current, mu, initialcash, stagecap, assetcap, us, spent):
    if np.any(q < -1e-08) or np.any(q > upper + 1e-07):
        return False
    if cash < -1e-07:
        return False
    count = 0
    cost = 0.0
    uscost = 0.0
    mean = 0.0
    refmean = 0.0
    refwealth = initialcash + price @ current
    for j in range(len(q)):
        if abs(q[j] / unit[j] - round(q[j] / unit[j])) > 1e-05:
            return False
        buy = max(0.0, q[j] - previous[j]) * price[j]
        cost += buy
        if buy > assetcap + 1e-07:
            return False
        trade = abs(q[j] - previous[j]) * price[j]
        if us[j] and trade > 0.0 and (trade <= 1.0 + 1e-08):
            return False
        if us[j]:
            uscost += buy
        if fund[j] and q[j] > 1e-08:
            count += 1
        if current[j] == 0 and q[j] > 1e-08:
            if fund[j] and q[j] * price[j] < 300 - 1e-07:
                return False
            if not fund[j] and (not us[j]) and (q[j] < unit[j] - 1e-08):
                return False
        mean += mu[j] * q[j] * price[j] / wealth
        refmean += mu[j] * current[j] * price[j] / refwealth
    if count > 4 or cost > stagecap + 1e-07 or mean < refmean - 1e-12:
        return False
    if np.any(E @ (q * price) > 0.3 * (q @ price) + 1e-07):
        return False
    if np.sum((q * price)[us]) > 0.3 * (q @ price) + 1e-07:
        return False
    return True

@njit(cache=True, nogil=True)
def penalties(qs, prices, current, fund, div, volume):
    result = np.empty(len(qs))
    for i in range(len(qs)):
        q = qs[i]
        p = prices[i]
        total = p @ q
        if total <= 0:
            result[i] = 0.0
            continue
        weights = q * p / total
        new = (q > 0) & (current == 0) & ~fund
        n = np.sum(new)
        eff = 0.001 / (weights @ weights)
        small = 0.0
        dividend = 0.0
        liq = 0.0
        for j in range(len(q)):
            if new[j]:
                small += 0.006 * (max(0.01 - weights[j], 0.0) / 0.01) ** 2
            if q[j] > 0 and (not fund[j]):
                dividend += 0.006 * max(10 - q[j] * div[j], 0.0) / 10
            if not fund[j] and volume[j] > 0:
                liq += 0.002 * (5 * q[j] / volume[j]) ** 2
        result[i] = 0.00015 * n * n + eff + small + dividend + liq
    return result
