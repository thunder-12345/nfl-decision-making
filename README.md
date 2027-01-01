# NFL Decision-Making in the Analytics Era

A four-person team project for SDS 326E, Statistical Learning and Inference (Fall 2026).

Using every regular-season NFL play from 2015 to 2025 (nflverse play-by-play), we answer three questions:

1. **What explains winning?** Which team measures explain regular-season win %, and is passing efficiency worth more than rushing efficiency? Per play, pass EPA looks worth about 2.2× rush EPA, but per game the ratio drops to about 1.3 (95% CI includes 1), and in neutral situations they're about equal. Most of passing's edge is volume.
2. **How predictable is play calling?** Gradient boosting predicts run vs. pass from pre-snap context with about 74% accuracy (AUC 0.815) on 2024–25. Unpredictable offenses look slightly more efficient overall, but the effect disappears in neutral situations.
3. **How good are fourth-down decisions?** A win-probability decision model (agreeing with nfl4th on 75% of calls) finds teams differ from the best option in 43% of neutral spots. Teams followed clear go-for-it calls 13% of the time in 2015 and 37% in 2025.

## Sample results

| Teams follow clear go-for-it calls more often | Where going for it pays |
|---|---|
| ![Go-for-it rate by season](analysis/figures/q3_go_trend.png) | ![Win probability gain by field position and distance](analysis/figures/q3_heatmap.png) |

**Predicting run or pass** (trained on 2016–2023, tested on 2024–25):

| Model | Accuracy | AUC |
|---|---:|---:|
| Always predict pass | 60.2% | 0.500 |
| Logistic regression | 73.0% | 0.794 |
| Classification tree | 73.4% | 0.792 |
| nflfastR xpass (benchmark) | 71.5% | 0.798 |
| **Gradient boosting** | **73.9%** | **0.815** |

**Pass vs. rush efficiency** (how much more a unit of pass EPA is worth, on offense):

| Measure | Ratio | 95% CI |
|---|---:|---|
| Per play | 2.22 | 1.62 to 3.47 |
| Per game | 1.29 | 0.95 to 1.98 |
| Per game, neutral situations | 0.93 | 0.68 to 1.34 |

All numeric results are in [`analysis/output/`](analysis/output) and all figures in [`analysis/figures/`](analysis/figures).

## Deliverables

| File | What it is |
|---|---|
| `NFL_Final_Report.docx` / `.pdf` | Full written report |
| `NFL_Final_Presentation.pptx` / `.pdf` | Slide deck |

## Reproducing

**Analysis (R).** Run from `analysis/`, in order:

```r
source("00_download.R")          # downloads play-by-play (~40 MB) and the nfl4th benchmark into data/
source("01_q1_winning.R")        # Q1: team-season models, LOSO CV, bootstrap ratios
source("02_q2_playcalling.R")    # Q2: run/pass classifiers, unpredictability, clustering
source("03_q3_fourthdown.R")     # Q3: win-probability 4th-down framework, bootstrap
source("04_extra_figures.R")
source("05_q2_tree_figure.R")
source("06_q2_cluster_cis.R")    # Q2: confidence intervals for cluster EPA
```

Packages: dplyr, tidyr, ggplot2, scales, nflreadr, nflfastR, glmnet, mgcv, randomForest, xgboost, rpart, rpart.plot, MASS, pROC, cluster. Text results go to `analysis/output/` and figures go to `analysis/figures/`.

**Documents (Node).** Run from `build/`:

```bash
npm install
node deck.js      # NFL_Final_Presentation.pptx
node report.js    # NFL_Final_Report.docx
```

**Tests (R).** Run from the project folder; no data download needed:

```bash
Rscript tests/run_tests.R
```

They check the play filter, the scoring and game-state functions used by the fourth-down model, and that the numbers in this README match the committed results.

## How it's built

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers how the scripts fit together, the main design decisions, and the limitations.

## Data

Play-by-play data come from [nflverse](https://github.com/nflverse) (nflfastR). The fourth-down benchmark comes from [nfl4th](https://github.com/nflverse/nfl4th). EPA and win probability are themselves model outputs from nflfastR.
