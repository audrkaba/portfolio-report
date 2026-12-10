# Publication quote check

Before every public-site push, enable the versioned hook with:
`git config --local core.hooksPath .githooks`.
Run `python scripts/refresh-watch-quotes.py --site .`, review and commit
watch-latest-quotes.json with the intended update, then push. The hook rechecks
providers unless this exact watch/quote snapshot was verified within90 seconds.
If new quotes appear, it updates the quote file and rejects the push so that
those changes can be reviewed and committed. Do not bypass this hook.
Set PORTFOLIO_PUBLISH_PYTHON when a specific interpreter is needed.

Latest quotes/NAV are separate from the signal history and frozen portfolio
inputs. Do not mark technical indicators or models freshly recalculated because
only this quote file changed. Provider failures retain the last genuine quote
with a visible failed-check indication; absent data remain unavailable.
Use local nonsynchronised working storage; publish only completed outputs.

# Required execution proof

Every push also runs scripts/check-execution-contract.py after the quote check. Each nonzero US BUY/SELL must strictly exceed EUR1 at every real node; all A variants are included. Standard No-sale initial cap is EUR2000 total/EUR750 per asset, later stages EUR1000/EUR750; Sale initial cap remains EUR1000. All sectors and US equities separately are capped at30% of invested shares/funds, excluding cash/fixed income, without passive exceptions. Never bypass the hook or replace a missing result with a rounded or invented trade. Model payload changes require an independently regenerated and reviewed execution-validation.json. Source/data hashes bind this proof to the actual public branches and semantic embedded plans.

Every publication also runs scripts/check-benchmark-coverage.py: Current overview, chapter3.3.1 standard/native tables and active dominance matrices must include Berkshire EUR alongside S&P500 EUR and Baltic OMXBBGI. Native measures must match the current-overview source hash, all7 windows and72 measures per entity. The native engine recomputes actual Berkshire returns; a heading-only fix is insufficient. Historical snapshots stay immutable.


## Every requested edit ? intraday watch quotes (1 December2026)
At the start of every requested website correction, addition or clarification, check latest Baltic and US provider quotes; check again immediately before publishing if work takes time. Do not wait for forecast/portfolio optimisations. Always commit the actual new check timestamp even when prices are unchanged. Use scripts/refresh-watch-quotes.py; never bypass the quote/execution/benchmark hooks. Baltic data use the current-day intraday endpoint, falling back to an explicitly dated last traded close; a zero-volume daily carry-forward is not a new trade. US quotes include available pre/after-hours observations, labelled by session and full Vilnius timestamp; EUR conversion retains the dated ECB rate. Fund NAV dates remain actual publication observations. Signal closes and model input dates remain separately labelled and must not be relabelled as intraday. New independently validated completed-close watch indicators may be published before the slower models, preserving the actual model-membership snapshot.


## Daily portfolio publication deadline and Gurobi presentation - 2026-12-04
User requires portfolio results LIVE by10:00 Europe/Vilnius each day before Baltic trading. This is a live-publication deadline, not a calculation-start time. Prioritise daily trading refresh over discretionary solver benchmarking and prospective OOS continuation at safe checkpoints; do not interrupt live numerical work or alter the frozen OOS scientific study. Reserve deployment/verification time (internal target: validation by09:30, push by09:40, ordinary live URLs verified by10:00). Never label stale portfolios freshly optimised to claim deadline compliance.

Publish completed independently validated best feasible candidates without waiting for a global-optimality certificate or completion of the full solver/OOS research queue. Keep remaining original-objective gaps visible. Promote Gurobi allocations into main current portfolios only after matching the SAME latest sealed input, actual inventory, eligible universe, investor constraints and original objective and passing independent whole-policy execution validation. Compare risk objectives in the proper direction; Gurobi is not assumed to win every case. Retain the heuristic comparison and exact solver provenance. Show validated Gurobi comparisons both beside portfolio results and in relevant asset allocation profiles; mark dated research snapshots explicitly until a current-input revision is validated.

Point-in-time rule: use the latest information genuinely available at each declared decision/input snapshot. For historical IS/OOS decisions, later data are unavailable even if known today. Preserve actual price/NAV publication/observation dates and missing values; do not substitute today's date for a lagged latest available NAV. Keep latest display quotes, frozen model inputs and fitted-indicator dates distinct. Record input/knowledge cutoff, solver/candidate identity, validation, public deployment and live-verification timestamps. A quote-only refresh does not recalculate quantities or performance.


## Solver comparisons: chapter4 only - 2026-12-06

The latest user instruction supersedes the older request to repeat Gurobi comparisons beside portfolio results and asset profiles. Show heuristic-versus-Gurobi comparisons ONLY in research chapter4. Main portfolio and asset sections show selected validated allocations and their performance versus Current, without solver-comparison panels. Preserve full numerical provenance and independent validation.


## Desktop-only website scope — 2026-12-10
Latest explicit user instruction supersedes all previous mandatory phone/tablet/responsive implementation and viewport checks. Until the user explicitly requests otherwise, develop and validate the website for desktop only. Use desktop widths 1440 and 1920; do not generate additional mobile/tablet variants, screenshots or exports, or spend time adapting them. Existing responsive CSS may remain; do not delete complete historical report versions. The current/previous-date report versions are data revisions, not device variants, and remain required. Preserve desktop table readability, financial validation, mathematical rendering, English-language checks and live verification. Resume other device work only at the user's request.
