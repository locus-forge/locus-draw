# Sample Protocol: `exp-cost-gate-016` (`economic_result_indeterminate`)

> Sample ADR-015 indeterminate-replay protocol shipped with the `experiment-card` Locus Draw Library example.

- **Status:** `economic_result_indeterminate` (INDETERMINATE)
- **Hypothesis:** Capping daily weight turnover at `τ <= 0.25` preserves forecast signal under stressed `12 bps` costs.
- **Baseline:** `Cash 0% & ridge_c11_v2 (12 bps)`
- **Horizon & Scope:** `1d (h1)` · `42 equities` · `4 OOF blocks` · `snapshot 2026-11-30`
- **Decision Rule:** `net_log_growth CI_90 > 0` at `12 bps`.

## Compact Math

- `target`: `y = r_{t+1} (bps), w_t ∈ [-0.1, 0.1]`
- `delta`: `‖w_t - w_{t-1}‖_1 <= 0.25`
- `model`: `Q = c11 + γ · d_t (turnover-capped)`
- `metric`: `net_log_growth = ln(E_end / E_start)`

## Separated Results (`₽ ≠ RMSE`)

- **Forecast Accuracy (RMSE):** `ΔRMSE = -1.41%`, worst LOO fold `-0.12%`, `3/4` blocks pass.
- **Research Account (₽):** `+0.40% ± 1.90%` (`90% CI` overlaps zero) at `12 bps`. Flag: 2 dividend ex-date gaps overlap CI; cannot promote.
