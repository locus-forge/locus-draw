# SVG icons

Choose a pack by subject. Four built-in packs ship with Draw. The six optional packs need a local copy. [Search and place icons](../docs/guides/icon-packs.md) · [Provenance and licensing](PROVENANCE.md)

## Built-in packs

| Sample | Pack | Purpose | Groups | Files |
| --- | --- | --- | --- | --- |
| <img src="core/svg/agents_robot_agent_01-01.svg" width="42" height="42" alt="Robot Agent"> | **core** (76) | Agents, architecture and data pipelines | `agents`, `data`, `arch` | [SVGs](core/svg/) · [CSV](core/manifest.csv) · [JSON](core/manifest.json) |
| <img src="general/svg/stopwatch.svg" width="42" height="42" alt="Stopwatch"> | **general** (64) | People, decisions and status | `people-roles`, `study-knowledge`, `process-decisions`, `time-status-tools` | [SVGs](general/svg/) · [CSV](general/manifest.csv) · [JSON](general/manifest.json) |
| <img src="tech/svg/load-balancer.svg" width="42" height="42" alt="Load balancer"> | **tech** (64) | Hardware, networking and software | `hardware-os`, `data-structures-algo`, `backend-cloud-net`, `devtools-security` | [SVGs](tech/svg/) · [CSV](tech/manifest.csv) · [JSON](tech/manifest.json) |
| <img src="trading/svg/trading_tech_chart_up_01-01.svg" width="42" height="42" alt="Tech Chart Up"> | **trading** (64) | Markets, orders and risk | `trading` | [SVGs](trading/svg/) · [CSV](trading/manifest.csv) · [JSON](trading/manifest.json) |

## Optional packs

| Sample | Pack | Purpose | Groups | Files |
| --- | --- | --- | --- | --- |
| <img src="../examples/custom-libraries/business-pack/svg/product-roadmap.svg" width="42" height="42" alt="Product Roadmap"> | **business** (64) | Products, sales and budgets | `product-teams`, `sales-marketing`, `company-finance`, `personal-finance` | [Setup](../examples/custom-libraries/business-pack/README.md) |
| <img src="../examples/custom-libraries/health-pack/svg/clinic.svg" width="42" height="42" alt="Clinic"> | **health** (64) | Care, health and fitness | `care`, `body-vitals`, `nutrition`, `fitness-recovery` | [Setup](../examples/custom-libraries/health-pack/README.md) |
| <img src="../examples/custom-libraries/humanities-pack/svg/thinker-bust.svg" width="42" height="42" alt="Thinker bust"> | **humanities** (64) | Ideas, culture and psychology | `philosophy-logic`, `philosophy-concepts`, `psychology-cognition`, `psychology-emotion-social` | [Setup](../examples/custom-libraries/humanities-pack/README.md) |
| <img src="../examples/custom-libraries/science-pack/svg/bayes-tree.svg" width="42" height="42" alt="Bayes tree"> | **science** (64) | Mathematics and science | `math-core`, `math-stats-logic`, `physics-mechanics-em`, `science-modern-bio` | [Setup](../examples/custom-libraries/science-pack/README.md) |
| <img src="../examples/custom-libraries/travel-pack/svg/train.svg" width="42" height="42" alt="Train"> | **travel** (64) | Travel and transit | `transport`, `documents-luggage`, `navigation`, `stay-visit` | [Setup](../examples/custom-libraries/travel-pack/README.md) |
| <img src="../examples/custom-libraries/football-tactics/packs/football/svg/stopwatch.svg" width="42" height="42" alt="Match Stopwatch"> | **football** (17) | Team tactics and match objects | `match`, `players`, `coaching`, `club` | [Setup](../examples/custom-libraries/football-tactics/README.md) |

Football includes 16 SVGs and one PNG crest. Experiment Card and Prioritized Gantt provide components without icon packs.

## Enable an optional pack

Copy the selected pack directory from the matching Draw release. For football, copy the whole library directory. For example, put `science-pack/` under `packs/` and `football-tactics/` under `libraries/` in your project. Merge these settings into `.locus/locus.draw.json`. Relative paths start at the profile directory.

```json
{
  "assetPacks": [{ "name": "science", "path": "../packs/science-pack" }],
  "libraries": [{ "name": "football-tactics", "path": "../libraries/football-tactics" }]
}
```

```sh
npx --no-install locus-draw assets --project . packs
npx --no-install locus-draw assets --project . --pack science search "bayesian inference" --limit 3
```

Discovery reads local pack data without executing library modules. Keep pack names when choosing across groups. For example, `general:stopwatch` and `football:stopwatch` select different drawings.
