# Sample Protocol: `exp-vol-damp-015` (`no_candidate`)

> Sample ADR-015 negative-result protocol shipped with the `experiment-card` Locus Draw Library example.

- **Status:** `no_candidate` (REJECTED — retained at equal prominence)
- **Hypothesis:** Scaling `d_t` by `1 / max(σ_20, 0.45)` avoids over-reaction on volatile closes.
- **Baseline:** `exp-breadth-014 (direct γ · d_t)`
- **Horizon & Scope:** `1d (h1)` · `42 equities` · `4 OOF blocks` · `snapshot 2026-11-30`
- **Decision Rule:** `ΔRMSE <= -0.25%` vs `exp-breadth-014`.

## Compact Math

- `target`: `y = r_{t+1} (bps)`
- `delta`: `d̃_t = d_t / max(σ_20, 0.45)`
- `model`: `Q = c11 + γ · d̃_t (γ = 0.21, Ridge)`
- `metric`: `ΔRMSE = (RMSE - RMSE_014) / RMSE_014`

## Separated Results (`₽ ≠ RMSE`)

- **Forecast Accuracy (RMSE):** `ΔRMSE = +0.62%`, worst LOO fold `+1.18%`, `1/4` blocks pass.
- **Research Account (₽):** `-1.10%` vs `Cash 0%`, `-3.35%` vs `ridge_c11_v2` at `4 bps` friction. Negative result retained to prevent duplicate scaling tests.
