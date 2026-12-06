# Sample Protocol: `exp-tail-diag-017` (`diagnostic` / `0-fit`)

> Sample ADR-015 zero-fit diagnostic protocol shipped with the `experiment-card` Locus Draw Library example.

- **Status:** `diagnostic` (`0-FIT / DIAG`)
- **Hypothesis:** Error regression in `exp-vol-damp-015` concentrates in top-decile breadth sessions (`|d_t| > 1.8σ`).
- **Baseline:** `exp-vol-damp-015 OOF residuals`
- **Horizon & Scope:** `1d (h1)` · `42 equities` · descriptive `0-fit` · no retraining
- **Decision Rule:** Descriptive only — informs next feature spec.

## Compact Math

- `target`: `e_t = y_t - Q_hat_t (existing OOF)`
- `delta`: `decile( |breadth_1600| ) ∈ {D1..D10}`
- `metric`: `share_D10 = SSE_D10 / SSE_total = 0.78`

## Separated Results (`₽ ≠ RMSE`)

- **Diagnostic (0-fit):** Top decile accounts for `78.0%` of regression SSE (`D1-D9 ΔRMSE = +0.09%`), consistent across `4/4` blocks.
- **Research Account (₽):** `N/A` (`0-fit only`) — descriptive audit makes no capital replay claim.
