# How the analysis is built

The findings are in the [report](../NFL_Final_Report.pdf). This page explains how the code produces them.

## Pipeline

```mermaid
flowchart TD
    nflverse[nflverse play-by-play] --> dl[00_download.R]
    nfl4th[nfl4th published values] --> dl
    dl --> data[(analysis/data)]
    common[00_common.R: play filter, colors, plot theme] --> q1 & q2 & q3
    data --> q1[01_q1_winning.R]
    data --> q2[02_q2_playcalling.R]
    data --> q3[03_q3_fourthdown.R]
    q2 --> ci[06_q2_cluster_cis.R]
    q3 --> extra[04_extra_figures.R]
    data --> extra
    data --> tree[05_q2_tree_figure.R]
    q1 & q2 & q3 & ci & extra & tree --> out[(output and figures)]
    out -. figures and numbers .-> docs[build/deck.js and report.js]
```

`analysis/data/` and the `.rds` files are not committed because they are large and can be regenerated. Text, CSV and PNG results are.

## Scripts

| Script | Reads | Main outputs |
|---|---|---|
| `00_download.R` | nflverse, nfl4th | Play-by-play 2015–2025 and the fourth-down benchmark |
| `01_q1_winning.R` | Play-by-play | `q1_results.txt`, model comparison, pass/rush ratios |
| `02_q2_playcalling.R` | Play-by-play | `q2_results.txt`, model comparison, play-calling clusters |
| `03_q3_fourthdown.R` | Play-by-play, benchmark | `q3_results.txt`, by-season table, sensitivity |
| `04_extra_figures.R` | Play-by-play, Q3 outputs | Final versions of several figures |
| `05_q2_tree_figure.R` | Play-by-play | A small, readable decision tree |
| `06_q2_cluster_cis.R` | Q2 outputs | Confidence intervals for the clusters |

Run them in order. `04` and `05` redraw figures that `02` and `03` also write, so running them last matters.

## Design decisions

### Testing on seasons the model hasn't seen

Plays from the same season share teams, rules and trends, so a random split would make models look better than they are. Q1 leaves out one season at a time. Q2 trains on 2016–2023, tunes on 2022–2023 within that, and reports only on 2024–2025. Q3's conversion models use 10-fold cross-validation over fourth-down attempts, not a split by season.

### Per play, per game, and neutral situations (Q1)

"Is passing worth more than rushing?" depends on the unit. Teams pass more than they rush, and they pass more when behind. The same regression is run per play and per game, each with and without the neutral filter, plus versions that control for volume. Bootstrapping team-seasons gives an interval for each ratio.

"Neutral" always means quarters 1 to 3 with win probability between 20% and 80%. Q3 also requires 10 or fewer yards to go.

### Measuring predictability (Q2)

A play call is unpredictable if a model that never saw that season gives it a low probability. Each season is predicted by a model trained on the others, and a team's score is its average log loss.

### Valuing a fourth-down choice (Q3)

For each fourth down, the script builds the situations each choice could lead to and values them with nflfastR's win probability model:

```
go   = P(convert) x WP(after converting) + P(fail) x WP(after failing)
kick = P(make)    x WP(after making)     + P(miss) x WP(after missing)
punt = WP(at the expected landing spot)
```

Changing possession flips the score, timeouts and field position, and the result is converted back to the deciding team's view. That flip is easy to get wrong, so the tests cover it.

The conversion and field goal models are refit on 300 bootstrap samples. A call counts as "clear" only when the 90% interval for the gain from going for it excludes zero.

### Checking against nfl4th

nfl4th is a published model of the same decision. The two agree on 75% of go/don't-go calls, and on 81% where nfl4th's own interval excludes zero. The estimated gains correlate at 0.68, so they broadly agree but are not interchangeable.

## Limitations

- **EPA and win probability are model outputs.** Errors in nflfastR's models carry through all three questions.
- **These are associations.** Better offenses may both win more and be harder to predict.
- **Conversion rates come only from teams that chose to go for it**, which may be the teams most likely to succeed.
- **The fourth-down advice depends on assumptions.** The share of plays where going is best falls from 51% to 34% under the most cautious ones in `q3_sensitivity.csv`.
- **Some numbers are typed by hand.** `04_extra_figures.R` has the feature importances written in, and `build/` has the results in the report and slides. Update both if the data changes.
- **Reruns can differ slightly.** nflverse revises its data, and results depend on package versions, which are not pinned.

## Tests

`tests/run_tests.R` pulls individual functions out of the scripts and tests them on made-up plays, then checks the README's numbers against the committed results. It does not rerun the models.
