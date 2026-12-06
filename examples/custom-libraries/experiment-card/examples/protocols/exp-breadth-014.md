# Sample Protocol: `exp-breadth-014` (`development_candidate`)

> Sample ADR-015 experiment protocol shipped with the `experiment-card` Locus Draw Library example.

- **Status:** `development_candidate` (ACCEPTED)
- **Hypothesis:** Direct 16:00 market-breadth correction captures late-day dispersion and lowers next-day (`h1`) close-to-close RMSE.
- **Baseline:** `ridge_c11_v2 (L2=1.0)`
- **Horizon & Scope:** `1d (h1)` · `42 equities` · `4 OOF blocks` · `snapshot 2026-11-30`
- **Decision Rule:** `ΔRMSE <= -0.50%` and `>= 3/4` chronological OOF blocks improve.

## Compact Math

- `target`: `y = r_{t+1} (bps)`
- `delta`: `d_t = breadth_1600 - rolling_med_20d`
- `model`: `Q = c11 + γ · d_t (γ = 0.18, Ridge)`
- `metric`: `ΔRMSE = (RMSE - RMSE_base) / RMSE_base`

## Separated Results (`₽ ≠ RMSE`)

- **Forecast Accuracy (RMSE):** `ΔRMSE = -1.84%`, worst LOO fold `-0.71%`, `4/4` blocks pass.
- **Research Account (₽):** `+3.40%` vs `Cash 0%`, `+1.15%` vs `ridge_c11_v2` at `4 bps` friction. No split gaps; 1 corporate-action halt excluded.
