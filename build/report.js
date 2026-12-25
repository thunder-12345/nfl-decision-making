const path = require("path"); const ROOT = path.resolve(__dirname, "..");
// Builds NFL_Final_Report.docx
const fs = require("fs");
const sharp = require("sharp");
const d = require("docx");
const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  LevelFormat, PageBreak, TableOfContents, Footer, PageNumber, FootnoteReferenceRun } = d;

const FIG = path.join(ROOT, "analysis/figures") + "/";
const OUT = path.join(ROOT, "NFL_Final_Report.docx");
const NAVY = "1F3A5F", ORANGE = "BF5700", GREY = "5A6B80";
const children = [];
let figN = 0, tabN = 0;

// ---------- inline markup: **bold**, *italic* ----------
function runs(text, base = {}) {
  const out = []; const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g; let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0]; if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base })); else out.push(new TextRun({ text: t.slice(1, -1), italics: true, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const H1 = (t) => children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] }));
const H2 = (t) => children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] }));
const H3 = (t) => children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] }));
const P = (t) => children.push(new Paragraph({ children: runs(t), spacing: { after: 140, line: 288 }, alignment: AlignmentType.JUSTIFIED }));
const B = (items) => items.forEach((t) => children.push(new Paragraph({ children: runs(t), numbering: { reference: "bullets", level: 0 }, spacing: { after: 80, line: 276 } })));
const N = (items) => items.forEach((t) => children.push(new Paragraph({ children: runs(t), numbering: { reference: "numbers", level: 0 }, spacing: { after: 80, line: 276 } })));
const BR = () => children.push(new Paragraph({ children: [new PageBreak()] }));
const CODE = (lines, caption) => {
  if (caption) children.push(new Paragraph({ children: [new TextRun({ text: caption, italics: true, color: GREY, size: 19 })], spacing: { before: 120, after: 60 }, keepNext: true }));
  lines.forEach((l, i) => children.push(new Paragraph({ children: [new TextRun({ text: l || " ", font: "Courier New", size: 16 })], shading: { type: ShadingType.CLEAR, fill: "F3F5F8", color: "auto" },
    spacing: { after: 0, line: 240 }, keepNext: i < lines.length - 1, indent: { left: 144, right: 144 } })));
  children.push(new Paragraph({ children: [], spacing: { after: 120 } }));
};
async function FIGURE(name, caption, widthIn = 6.2) {
  const buf = fs.readFileSync(FIG + name + ".png"); const meta = await sharp(buf).metadata();
  const w = widthIn * 96, h = w * meta.height / meta.width; figN++;
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
    children: [new ImageRun({ type: "png", data: buf, transformation: { width: Math.round(w), height: Math.round(h) }, altText: { title: "Figure " + figN, description: caption, name: name } })] }));
  children.push(new Paragraph({ children: [new TextRun({ text: `Figure ${figN}. `, bold: true, size: 19, color: NAVY }), ...runs(caption, { size: 19, color: GREY })], spacing: { after: 200 }, alignment: AlignmentType.LEFT }));
  return figN;
}
const border = { style: BorderStyle.SINGLE, size: 4, color: "D5DBE3" };
function TABLE(caption, header, rows, widthsIn, highlightLast = false) {
  tabN++;
  children.push(new Paragraph({ children: [new TextRun({ text: `Table ${tabN}. `, bold: true, size: 19, color: NAVY }), ...runs(caption, { size: 19, color: GREY })], spacing: { before: 160, after: 80 }, keepNext: true }));
  const tw = widthsIn.map((w) => Math.round(w * 1440)); const total = tw.reduce((a, b) => a + b, 0);
  const mk = (cells, isHdr, hl) => new TableRow({ tableHeader: isHdr, cantSplit: true, children: cells.map((c, i) => new TableCell({
    width: { size: tw[i], type: WidthType.DXA }, borders: { top: border, bottom: border, left: border, right: border },
    shading: isHdr ? { type: ShadingType.CLEAR, fill: NAVY, color: "auto" } : undefined, margins: { top: 50, bottom: 50, left: 90, right: 90 },
    children: [new Paragraph({ alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER, children: runs(String(c), { size: 18, color: isHdr ? "FFFFFF" : hl ? ORANGE : "1A1A1A", bold: isHdr || hl }) })] })) });
  children.push(new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: tw, rows: [mk(header, true), ...rows.map((r, i) => mk(r, false, highlightLast && i === rows.length - 1))] }));
  children.push(new Paragraph({ children: [], spacing: { after: 160 } }));
  return tabN;
}

(async () => {
  // ================= TITLE PAGE =================
  children.push(new Paragraph({ spacing: { before: 2400, after: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "NFL Decision-Making in the Analytics Era", font: "Cambria", size: 52, bold: true, color: NAVY })] }));
  children.push(new Paragraph({ spacing: { after: 600 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "What Wins, How Predictable Play Calling Is, and How Good Fourth-Down Decisions Are", font: "Cambria", size: 30, italics: true, color: GREY })] }));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: "SDS 326E: Statistical Learning and Inference, Final Project Report", size: 24 })] }));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: "Department of Statistics and Data Sciences, The University of Texas at Austin", size: 22, color: GREY })] }));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1200 }, children: [new TextRun({ text: "December 2026", size: 22, color: GREY })] }));
  children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Data: nflverse play-by-play, 2015–2025 regular seasons (532,376 plays). All analysis in R.", size: 20, italics: true, color: GREY })] }));
  BR();
  children.push(new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: "Contents", font: "Cambria", size: 34, bold: true, color: NAVY })] }));
  children.push(new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }));
  BR();

  // ================= 1. INTRODUCTION =================
  H1("1. Introduction");
  H2("1.1 Motivation");
  P("An NFL regular season lasts only 17 games, so a single win can decide whether a team makes the playoffs, keeps its head coach, or picks early in the draft. That is why teams pour so much effort into decisions that are each worth only a fraction of a win. For most of the league's history, those decisions followed convention rather than evidence: \"establish the run,\" \"take the points,\" \"punt on fourth down.\" That is starting to change. Every play is now logged, public models estimate how much each play moved a team's expected points and chance of winning, and analysts have argued for years that teams still make costly mistakes. Romer (2006), for example, famously estimated that coaches were far too reluctant to go for it on fourth down.");
  P("This leaves coaches and front offices with a practical question: **when the evidence and conventional wisdom disagree, which decisions actually matter, and are teams acting on the evidence?** We look at three decisions every team has to make:");
  B([
    "**Building the team.** Our proposal suggested that passing efficiency is worth about twice as much as rushing efficiency. If that is true, it justifies investing heavily in quarterbacks and receivers. If the gap mostly reflects how often teams pass, the case is weaker.",
    "**Calling plays.** If offenses are easy to predict from the situation, and being predictable costs them efficiency, play callers can gain by changing their tendencies. If predictability costs nothing, there is little reason to change.",
    "**Fourth downs.** Every fourth-down choice can be checked against a model's recommendation, which makes this the clearest test of whether coaches use the evidence and whether their behavior has changed in the analytics era.",
  ]);
  P("Together, these three questions tell us what matters for winning and how far the league has absorbed the lessons of analytics. We call this theme **decision efficiency**: how close real decision makers come to the choices the data support.");
  H2("1.2 Research questions and data");
  N([
    "**What explains winning, and is passing efficiency worth more than rushing efficiency?** Using team-season summaries, we ask which measures best explain and predict win percentage, and whether a point of passing EPA is worth more than a point of rushing EPA (regression, regularization, PCR, GAMs, random forests, boosting).",
    "**How predictable is NFL play calling?** Using individual plays, we ask how accurately pre-snap information predicts run vs. pass, where calls are least predictable, whether less predictable offenses are more efficient, and whether offenses fall into distinct styles (logistic regression, LDA, trees, boosting, k-means and hierarchical clustering).",
    "**How good are fourth-down decisions?** Using every fourth down, we ask how often teams choose an option other than the one a win-probability model rates best, what that costs, whether the gap has narrowed since 2015, and what drives the decision (logistic and additive models, cross-validation, the bootstrap).",
  ]);
  P("All three questions use the **nflverse play-by-play data** (github.com/nflverse), a free public dataset built by the nflfastR pipeline in which each row is one play. We use the 2015–2025 regular seasons: **508,914 plays from 2,895 games** involving all 32 teams. Two key variables come from models supplied with the data. **EPA** (expected points added) is the change in the offense's expected points from before a play to after it, and **WP** is the probability that the team with the ball goes on to win. Section 2 opens with the variables we use and the processing shared by all three questions.");
  H2("1.3 Changes since the proposal and the presentation");
  B([
    "**Proposal feedback (Question 1).** The instructor pointed out that our \"passing is worth twice as much\" conclusion compared effects per play, even though teams pass more often than they run. We re-estimated the comparison per game, with play counts, and in neutral situations (Sections 2.1 and 3.1). The result changes our conclusion: most of the 2-to-1 gap comes from volume.",
    "**Next steps from the proposal.** We completed all of them: regularization, PCR, GAMs, boosting, next-season prediction and era tests for Q1; tuning, calibration, controls and clustering for Q2; and for Q3, a win-probability rebuild of the fourth-down analysis with better conversion models, bootstrap uncertainty, a benchmark against nfl4th and a model of the decision itself.",
    "**Presentation feedback.** We now state the motivation more directly (Section 1.1), and we added **95% confidence intervals for each play-calling cluster's EPA** and for the differences between clusters (Sections 2.2 and 3.2, Table 8, Figure 16). Only the pass-first vs. run-leaning difference holds up under every method.",
  ]);
  BR();

  // ================= 2. METHODS =================
  H1("2. Methods");
  P("This section explains the methods we used for each question and why they suit it; results and the matching R output follow in Section 3. All analysis was done in R 4.5, using dplyr and tidyr for data manipulation, ggplot2 for figures, glmnet (ridge, lasso, elastic net), mgcv (GAMs), randomForest, xgboost (gradient boosting), rpart (trees), cluster (silhouettes), pROC (AUC), and nflfastR (win probability of hypothetical game states). The code is split into numbered scripts listed in Appendix A, and a fixed random seed (326) makes every result reproducible.");
  H3("Data and processing common to all questions");
  P("nflverse releases each season of play-by-play data as a separate file with 372 columns, describing the game state before the play, what happened on it, and model-based estimates of its value. We downloaded 2015–2025 in R with the nflreadr package (**532,376 plays**) and dropped the 23,462 postseason plays so that every team is judged over a comparable schedule. Team abbreviations already account for franchise relocations. We keep 68 of the 372 columns; Table 1 lists the most important ones.");
  TABLE("Key variables used in the analysis.", ["Variable(s)", "Description"], [
    ["epa, ep", "Expected points added by the play, and expected points before it (nflfastR model of down, distance, field position, time)"],
    ["wp, vegas_wp, wpa", "Win probability before the play (without and with the pre-game spread) and win probability added"],
    ["down, ydstogo, yardline_100", "Down, yards needed for a first down, yards from the opponent's end zone"],
    ["qtr, game/half_seconds_remaining, score_differential", "Clock and score state at the snap"],
    ["shotgun, no_huddle, posteam/defteam_timeouts_remaining", "Pre-snap formation, tempo, and timeouts"],
    ["spread_line, total_line, posteam_type", "Pre-game betting spread and total; whether the offense is home or away"],
    ["play_type, pass, rush, qb_kneel, qb_spike, two_point_attempt", "What the offense did; used to define designed runs, passes, and decisions"],
    ["interception, fumble_lost, sack, penalty_yards", "Event flags used to build team-season totals"],
    ["fourth_down_converted, field_goal_result, yards_gained", "Outcomes of fourth-down attempts and field goals"],
    ["xpass", "nflfastR's own pass-probability estimate (used only as a benchmark in Q2)"],
    ["home_score, away_score, home_coach, away_coach", "Final scores (win percentage) and head coaches (Q3)"],
  ], [2.6, 3.9]);
  P("EPA and WP are themselves outputs of statistical models fit by the nflfastR developers. We treat them as measured quantities, but we come back to this as a limitation. To give a sense of scale, a 12-yard completion on 3rd-and-5 might be worth about +2 EPA, while an interception might cost about −4. WP accounts for the score, clock, field position, timeouts and the pre-game point spread.");
  P("Every question uses regular-season plays only. For efficiency measures we keep plays with a valid EPA, drop \"no plays\" (penalties that wipe out the snap), and leave out kneel-downs, spikes and two-point attempts. A play counts as a pass if it was a dropback (including sacks and scrambles) and as a rush otherwise. This matches nflverse's definitions but differs slightly from our proposal, which counted scrambles as runs, so the pass share is now about 61% rather than 58%. Several analyses focus on **neutral situations**: quarters 1–3 with the offense's win probability between 20% and 80%, which removes late-game desperation and garbage time. Figure 1 shows two league-wide trends: the fourth-down go-for-it rate nearly doubled over our sample, while the neutral-situation pass rate stayed close to 60%.");
  await FIGURE("data_trends", "League trends, 2015–2025. Orange: share of all fourth downs on which teams went for it. Navy: pass rate on downs 1–3 in neutral situations. Aggressiveness on fourth down rose sharply while early-down play calling barely changed.", 6.0);

  H2("2.1 Question 1: What explains winning?");
  H3("Unit of analysis and variables");
  P("The unit of analysis is the **team-season**: 32 teams × 11 seasons = 352 observations. The response is regular-season **win percentage**, with a tie counted as half a win. From the play-by-play data we build ten predictors: offensive passing and rushing EPA per play; defensive passing and rushing EPA per play (sign-flipped so that higher is always better); turnover margin per game; special-teams EPA per game; penalty yards per game; the share of dropbacks on which the offense avoided a sack; the defensive sack rate; and the offensive third-down conversion rate. Together these cover the main parts of team performance, in terms that general managers and coaches already use.");
  H3("Models and why they fit the question");
  B([
    "**Ordinary least squares (OLS).** Win percentage is continuous, and the question is how much each component contributes, so linear regression with interpretable coefficients is the natural place to start. We standardize the predictors so their coefficients share a common scale: percentage points of win percentage per one-standard-deviation change.",
    "**Ridge, lasso and elastic net (glmnet).** Several predictors are correlated; passing offense, third-down rate and sacks avoided, for example, all reflect quarterback play. Penalized regression keeps coefficients stable when predictors are correlated, and the lasso also selects variables. We choose the penalty λ by 5-fold cross-validation inside each training set.",
    "**Principal components regression (PCR).** Another way to handle correlated predictors is to regress on a few principal components, with the number of components chosen by out-of-sample error.",
    "**Generalized additive model (mgcv).** To check whether any relationship is nonlinear (diminishing returns to passing efficiency, say), we fit a GAM with a smooth term for each predictor (k = 4, REML smoothing).",
    "**Random forest and gradient boosting.** Tree ensembles can pick up nonlinearities and interactions without our having to specify them. If they predicted better, that would suggest the linear model is missing important structure.",
    "**Benchmark.** A one-variable regression on points differential per game, the most direct scoreboard summary of how good a team is.",
  ]);
  H3("Validation");
  P("We use **leave-one-season-out cross-validation (LOSO)**. For each of the 11 seasons, every model is trained on the other ten and then predicts win percentage for the season it has not seen. This is stricter than random k-fold CV because team-seasons from the same year share league-wide conditions such as rule changes and the scoring environment, so holding out whole seasons gives an honest picture of how a model would do on a new year. We report out-of-sample R², RMSE and MAE.");
  H3("Passing versus rushing: addressing the proposal feedback");
  P("The central inferential question is whether passing efficiency is worth more than rushing efficiency. To answer it, we fit a four-variable model (pass and rush EPA on offense and defense) and compute the **ratio of the passing coefficient to the rushing coefficient** on each side of the ball. Following the instructor's comment, we estimate this ratio under six specifications:");
  N([
    "**Per play** (as in the proposal): EPA per play.",
    "**Per game**: EPA per game, i.e., EPA per play times plays per game. Each coefficient now measures the value of one point of EPA earned by passing versus by rushing, which removes the advantage passing gets just from being used more often.",
    "**Per play plus play counts**: EPA per play, controlling for pass and rush plays per game (offense and defense).",
  ]);
  P("Specifications 4–6 repeat these three using **only neutral-situation plays** (quarters 1–3, WP 20–80%) for both the efficiency measures and the play counts.");
  P("We expected specification 3 to cause problems. Teams that are ahead run the ball late to burn the clock, so rushing volume is partly a *consequence* of winning (reverse causation). Building the measures from neutral situations removes most of this \"game script\" effect. For every specification we form **95% percentile bootstrap confidence intervals** for the ratios by resampling the 352 team-seasons with replacement 2,000 times and refitting the model each time. We use the bootstrap because a ratio of two coefficients has no simple standard-error formula.");
  H3("Stability over time and persistence");
  P("To test whether the value of passing has changed over time, we interact the four EPA measures with an era indicator (2015–2019 vs. 2020–2025) and test the interactions jointly with an F-test. To separate lasting skill from luck, we compute each measure's year-to-year correlation within a team and fit a model that predicts **next season's** win percentage from this season's measures, again validated on held-out seasons.");

  H2("2.2 Question 2: How predictable is play calling?");
  H3("Data and features");
  P("We keep regular-season plays on downs 1–4 that were designed runs or passes (dropping kneels, spikes and two-point tries) from 2016 to 2025: **328,128 plays**, 61.1% of them passes. We start in 2016 because one feature is each team's pass rate from the previous season, a measure of team tendency that does not peek at the current season's results. All 17 features are known **before the snap**: down, yards to go, yard line, quarter, game and half seconds remaining, score differential, shotgun formation, no-huddle, timeouts for each team, goal-to-go, pre-snap win probability, the offense's point spread and the game total, home/away, and the prior-season pass rate.");
  H3("Models and why they fit the question");
  B([
    "**Logistic regression** is the standard model for a binary outcome and gives interpretable log-odds effects. We include a down × log(yards to go) interaction, because what yards to go means depends on the down, and a score × time interaction, because what the score means depends on the clock.",
    "**Linear discriminant analysis (LDA)** is a second linear classifier from the course. It makes different assumptions from logistic regression (normal features with a common covariance), so it serves as a useful check.",
    "**Classification tree (rpart)**, pruned by 10-fold cross-validation on the complexity parameter, gives a readable set of decision rules.",
    "**Gradient boosting (xgboost)** builds many shallow trees in sequence and finds interactions on its own. Play calling is full of them: third-and-long behaves differently from first-and-ten, and both change when a team is trailing late.",
    "**Benchmarks**: always predicting \"pass\" (the base rate) and nflfastR's own pass-probability model (xpass).",
  ]);
  H3("Validation and tuning");
  P("We use a strict **time-based split**: models are trained on 2016–2023 (261,980 plays) and evaluated once on the held-out 2024–2025 seasons (66,148 plays). This mirrors how the model would really be used, predicting the future from the past, and keeps information from the test seasons out of training. We tune the boosting hyperparameters (tree depth 3/5/7, learning rate 0.05/0.10, minimum child weight 1/20) with a second, **time-ordered** split inside the training data, training on 2016–2021 and validating on 2022–2023 with early stopping on validation log loss. We report accuracy, AUC, log loss and Brier score. We check **calibration** by comparing predicted and observed pass rates in ten bins, and we measure feature importance by **permutation**: how much test log loss rises when one feature is randomly shuffled. Because shotgun formation is so closely tied to passing, we also refit the boosting model without shotgun and no-huddle.");
  H3("Predictability and efficiency");
  P("To connect predictability to performance, we use leave-one-season-out boosting to produce out-of-sample pass probabilities for every play in every season. A team-season's **unpredictability** is the average log loss of those predictions on its plays, so higher means harder to predict. We regress offensive EPA per play on unpredictability and pass rate over expected (PROE), then add controls for the average quality of the defenses faced, season fixed effects, and the team's EPA per play the previous season (a proxy for quarterback and roster quality). Finally, we recompute both unpredictability and EPA from neutral situations only, because game script affects both: a team trailing late is easy to predict (it has to pass) and is often an inefficient offense too.");
  H3("Clustering play-calling styles");
  P("To see whether offenses fall into distinct styles, we describe each team-season by eight neutral-situation tendencies: pass rate on first down, second-and-long, second-and-medium, short yardage, and third-and-3+; shotgun rate; no-huddle rate; and PROE. We standardize these features and run **k-means** (50–100 random starts), choosing k from silhouette widths and the within-cluster sum of squares. We compare the result with **Ward hierarchical clustering**, plot the clusters on the first two principal components, and use ANOVA (with and without season effects) to test whether offensive efficiency differs by cluster. Offensive EPA per play is **not** one of the eight clustering features, so comparing EPA across clusters is not circular.");
  P("To show how precisely each cluster's efficiency is estimated, we give **95% confidence intervals** for each cluster's mean EPA per play, computed two ways. The first is the usual t-interval, mean ± t × SD/√n, which treats team-seasons as independent. That assumption is shaky: the same franchise can appear in up to ten seasons, often with the same quarterback and coach, so its seasons are correlated. The second interval therefore uses a **team-level (cluster) bootstrap**. We resample the 32 franchises with replacement, keep all of each sampled franchise's seasons, recompute every cluster mean, and repeat 2,000 times, taking the 2.5th and 97.5th percentiles. For the pairwise differences between clusters we report three intervals: Tukey's honest significant difference (which controls the family-wise error rate across the three comparisons), a regression with season fixed effects, and the same team-level bootstrap. All of these treat the cluster labels as fixed, so they leave out the uncertainty in the clustering itself.");

  H2("2.3 Question 3: How good are fourth-down decisions?");
  H3("Data");
  P("We use all **41,483** regular-season fourth downs on which the offense ran or passed (\"went for it,\" 7,173), punted (24,013), or attempted a field goal (10,297). The decision evaluation uses the **15,890 neutral** decisions: quarters 1–3, win probability between 20% and 80%, and 10 or fewer yards to go.");
  H3("Decision framework");
  P("For each fourth down we estimate the **win probability (WP)** that each of the three options would produce, and we call the option with the highest WP the model's recommendation. Our proposal used expected points (EP), but we rebuilt the framework around WP because teams care about winning, and what points are worth depends on the score and the clock. For every play we construct the game state each outcome would lead to (field position, down and distance, score, clock, timeouts, and which team has the ball) and evaluate it with nflfastR's spread-adjusted WP model (calculate_win_probability). We checked that this function reproduces the WP values stored in the data (correlation 0.997, mean difference < 0.001). The option values are:");
  B([
    "**Go for it:** p × WP(first down beyond the marker) + (1 − p) × WP(opponent's ball at the line of scrimmage), where p is the conversion probability. A successful attempt gains the median number of yards past the marker seen on successful conversions at that distance (2 to 7 yards), and a successful goal-to-go attempt is a touchdown followed by a kickoff.",
    "**Punt:** WP of the opponent's ball at the expected starting spot after a punt from that yard line, estimated with a GAM of where opponents actually began their drives after punts (R² = 0.53).",
    "**Field goal:** q × WP(+3 points, opponent receives the kickoff) + (1 − q) × WP(opponent's ball at the spot of the kick, or its 20-yard line), where q is the make probability from a GAM in kick distance with a linear year trend, dome and wind. We only consider field goals inside the opponent's 47 and punts outside the opponent's 30. After a kickoff, the opponent starts at the season-average spot from the data: about the 25-yard line through 2023 and the 30 in 2024–2025, after the kickoff rule changes.",
  ]);
  P("For comparison, we also compute an EP version of each option using a GAM fit to the expected-points values in the data (R² = 0.97). We did not use nflfastR's calculate_expected_points function because, unlike the WP function, its output under our package versions ran about 0.3 points higher than the stored values.");
  H3("Conversion probability: model comparison");
  P("The conversion probability p is the most important input, so we compare five classifiers by **10-fold cross-validated** log loss, Brier score and AUC on the 6,933 go-for-it attempts with 15 or fewer yards to go. The five are the proposal's logistic regression on log(yards to go) and field position; a GAM with smooth terms for both; a logistic regression that adds the offense's season EPA per play, the defense's EPA per play allowed, dome and wind; a pruned classification tree; and gradient boosting with the same features. Team quality matters here because a strong offense facing a weak defense should go for it more often than the reverse.");
  H3("Uncertainty, benchmark, and sensitivity");
  P("A recommendation is only as reliable as the probabilities behind it. We **bootstrap** the conversion and field-goal models 300 times (resampling attempts with replacement and refitting), recompute the WP gain from going for it each time, and call a recommendation **clear** when the 90% bootstrap interval for the gain excludes zero. Otherwise it is a toss-up. Next, we **benchmark** our model against nfl4th, the fourth-down model published by the nflverse community, by matching our 15,890 neutral plays to its precomputed \"go boost\" (the WP gain from going for it). Finally, we test how sensitive the results are to two assumptions flagged in the proposal: that a successful attempt gains yards beyond the marker, and that conversion rates estimated from teams that chose to go may be optimistic.");
  H3("What drives the decision?");
  P("To understand behavior, we fit a **logistic regression** of the decision to go for it on log(yards to go), field position (with a quadratic term), score differential, minutes remaining, the model's WP gain from going, a linear year trend, and offense and defense quality. We then add a year × gain interaction, to ask whether teams are becoming more responsive to the stakes, and team fixed effects, with a likelihood-ratio test of whether teams differ beyond the situation. A **classification tree** gives a readable summary of the rule teams actually follow. We also compare head coaches on how often they went for it when the model clearly recommended it (2021–2025, at least 25 such situations).");
  BR();

  // ================= 3. DATA ANALYSIS =================
  H1("3. Data Analysis");
  H2("3.1 Question 1: What explains winning?");
  H3("Exploratory analysis");
  P("Table 2 summarizes the ten team-season measures. Passing EPA varies far more across teams than rushing EPA (standard deviation 0.103 vs. 0.063 per play on offense), and teams average 38.1 dropbacks and 24.2 rushes per game. The measures most correlated with win percentage are passing offense (0.70), turnover margin (0.68), passing defense (0.57), third-down rate (0.56) and rushing offense (0.44), while penalty yards are essentially unrelated to winning (−0.02). Figure 2 plots the two offensive EPA measures against win percentage.");
  TABLE("Descriptive statistics for team-seasons (n = 352).", ["Measure", "Mean", "SD", "Min", "Max", "r with win %"], [
    ["Win %", "0.500", "0.191", "0.000", "0.938", "n/a"], ["Pass offense EPA/play", "0.038", "0.103", "−0.247", "0.305", "0.70"], ["Rush offense EPA/play", "−0.042", "0.063", "−0.216", "0.110", "0.44"],
    ["Pass defense EPA/play (flipped)", "−0.039", "0.084", "−0.270", "0.226", "0.57"], ["Rush defense EPA/play (flipped)", "0.041", "0.057", "−0.130", "0.184", "0.29"],
    ["Turnover margin/game", "0.000", "0.518", "−1.625", "1.294", "0.68"], ["Special-teams EPA/game", "0.000", "0.913", "−2.508", "3.079", "0.27"], ["Penalty yards/game", "53.1", "8.5", "33.4", "82.9", "−0.02"],
    ["Sacks avoided (offense)", "0.937", "0.018", "0.872", "0.979", "0.44"], ["Sack rate (defense)", "0.062", "0.013", "0.025", "0.107", "0.27"], ["3rd-down conversion rate", "0.398", "0.049", "0.258", "0.527", "0.56"],
  ], [2.4, 0.75, 0.75, 0.75, 0.75, 0.9]);
  await FIGURE("q1_scatter", "Win percentage against offensive passing (left) and rushing (right) EPA per play, one point per team-season, with least-squares lines. Passing efficiency tracks winning much more tightly.", 6.3);
  H3("Prediction accuracy (leave-one-season-out)");
  P("Table 3 compares the models. The ten measures explain about **80% of the variation in win percentage in seasons the model has not seen**, with an RMSE of 0.085, or about 1.4 wins over a 17-game season. Simply predicting the league average gives an RMSE of 0.191. Our measures nearly match the points-differential benchmark (R² 0.809), so they capture most of what the scoreboard captures while staying interpretable. The four linear models (OLS, ridge, lasso, elastic net) and PCR are essentially tied: the cross-validated lasso penalty was tiny and kept all ten predictors, and PCR did best when it kept all ten components. The flexible models do worse. Boosting (R² 0.77) and random forest (0.74) lose accuracy, and the GAM does not improve on OLS.");
  TABLE("Out-of-sample performance for team win percentage, leave-one-season-out (n = 352).", ["Model", "R²", "RMSE", "MAE"], [
    ["Predict league average (baseline)", "0.000", "0.191", "0.158"], ["OLS (10 predictors)", "0.800", "0.085", "0.068"], ["Ridge", "0.799", "0.086", "0.068"], ["Lasso", "0.800", "0.085", "0.068"],
    ["Elastic net (α = 0.5)", "0.800", "0.085", "0.068"], ["PCR (10 components)", "0.800", "0.085", "0.068"], ["GAM (smooth terms)", "0.798", "0.086", "0.068"], ["Random forest", "0.740", "0.097", "0.077"],
    ["Gradient boosting (xgboost)", "0.769", "0.092", "0.073"], ["Points differential only (benchmark)", "0.809", "0.083", "0.066"],
  ], [3.3, 0.9, 0.9, 0.9]);
  P("The GAM output shows why the flexible models do not help. In the R summary below, the smooth terms for passing offense, rushing defense, penalty yards and sacks avoided have exactly 1.0 effective degrees of freedom (edf), which means each fitted smooth is a straight line. The rest fall between 1.4 and 2.1, so they are only mildly curved. Figure 3 plots the partial effects of the four EPA measures. With only 352 observations and a nearly linear signal, the extra flexibility of trees mostly adds variance.");
  CODE(["Approximate significance of smooth terms:", "                   edf Ref.df       F  p-value", "s(off_pass_epa)  1.000  1.000 109.307  < 2e-16 ***", "s(off_rush_epa)  2.036  2.447   7.400 0.000531 ***",
    "s(def_pass_epa)  1.428  1.725  60.397  < 2e-16 ***", "s(def_rush_epa)  1.000  1.000  34.486  < 2e-16 ***", "s(to_margin_pg)  1.444  1.750  14.748 4.82e-05 ***", "s(st_epa_pg)     1.576  1.933  24.424  < 2e-16 ***",
    "s(pen_yds_pg)    1.000  1.000   5.441 0.020258 *", "s(sacks_avoided) 1.000  1.000   0.910 0.340871", "s(sack_rate_def) 2.053  2.476   1.721 0.125463", "s(third_conv)    1.809  2.212   1.553 0.199857",
    "R-sq.(adj) =  0.811   Deviance explained = 81.9%"], "R output 1. summary(gam(...)) for the ten-predictor GAM (full data).");
  await FIGURE("q1_gam", "GAM partial effects of the four EPA measures on win percentage, other predictors held at their means; ribbons are ±2 standard errors. All four are close to linear.", 6.5);
  H3("Which measures matter most?");
  P("Since the linear model is both the most accurate and the easiest to interpret, we use it to rank the drivers. R output 2 shows the OLS fit with standardized predictors, so each coefficient is the change in win percentage (in percentage points) from a one-standard-deviation improvement. The model explains 81% of the in-sample variation (adjusted R² 0.806; F = 146.3 on 10 and 341 df, p < 2×10⁻¹⁶). **Passing offense is the largest driver** (8.7 points per SD, about 1.5 wins), followed by passing defense (6.6). Rushing defense (2.7) and rushing offense (2.0) are much smaller but still clearly significant, and special-teams EPA (3.1) and turnover margin (3.0) add to what EPA explains. Sacks avoided, defensive sack rate and third-down rate are not significant once the EPA measures are in the model, because passing EPA already reflects them. Figure 4 shows these coefficients with 95% confidence intervals.");
  CODE(["Coefficients:", "              Estimate Std. Error t value Pr(>|t|)", "(Intercept)    50.0094     0.4489 111.413  < 2e-16 ***", "off_pass_epa    8.7113     0.8628  10.096  < 2e-16 ***",
    "off_rush_epa    2.0082     0.5408   3.713 0.000239 ***", "def_pass_epa    6.5950     0.6417  10.278  < 2e-16 ***", "def_rush_epa    2.7037     0.4918   5.497 7.58e-08 ***", "to_margin_pg    2.9943     0.6380   4.693 3.90e-06 ***",
    "st_epa_pg       3.1435     0.4663   6.741 6.73e-11 ***", "pen_yds_pg     -1.0623     0.4776  -2.224 0.026789 *", "sacks_avoided   0.5813     0.5382   1.080 0.280848", "sack_rate_def   0.9096     0.5530   1.645 0.100907",
    "third_conv      1.0979     0.7826   1.403 0.161556", "Residual standard error: 8.421 on 341 degrees of freedom", "Multiple R-squared:  0.811,  Adjusted R-squared:  0.8055", "F-statistic: 146.3 on 10 and 341 DF,  p-value: < 2.2e-16"],
    "R output 2. summary(lm(100*win_pct ~ ., data = standardized team-seasons)).");
  await FIGURE("q1_std_coefs", "Standardized OLS coefficients with 95% confidence intervals: change in win percentage (percentage points) per one-standard-deviation increase in each measure.", 6.0);
  P("The usual regression diagnostics (Figure 5) support the linear model. The residuals show no pattern against the fitted values, the Q–Q plot is close to a straight line apart from a slightly heavy upper tail, the spread is constant, and no team-season has a large Cook's distance. Figure 6 shows that the out-of-sample predictions line up well with actual win percentages.");
  await FIGURE("q1_ols_diagnostics", "Diagnostic plots for the ten-predictor OLS model (plot(lm)).", 5.2);
  await FIGURE("q1_pred_actual", "Leave-one-season-out OLS predictions vs. actual win percentage. Each prediction comes from a model trained without that season.", 4.2);
  H3("Is passing efficiency worth more than rushing efficiency? (proposal feedback)");
  P("Table 4 and Figure 7 report the pass-to-rush coefficient ratios under the six specifications from Section 2.1. In the **per-play** model from the proposal, +0.10 EPA per play is worth 10.8 points of win percentage for passing offense and 4.8 for rushing offense (10.0 vs. 4.7 on defense). That is a ratio of 2.2, with a bootstrap interval of 1.6 to 3.5, clearly above 1.");
  TABLE("Pass/rush coefficient ratios with 95% bootstrap percentile intervals (B = 2,000). Coefficients are in percentage points of win % per unit of the predictor.", ["Specification", "Offense ratio [95% CI]", "Defense ratio [95% CI]", "R²"], [
    ["1. Per play (proposal)", "2.22 [1.62, 3.47]", "2.10 [1.42, 3.67]", "0.76"], ["2. Per game (EPA/play × plays)", "1.29 [0.95, 1.98]", "1.29 [0.89, 2.15]", "0.76"],
    ["3. Per play + play counts", "2.56 [1.65, 5.06]", "3.50 [1.84, 15.8]", "0.78"], ["4. Neutral: per play", "1.38 [0.98, 2.10]", "1.64 [1.08, 2.85]", "0.65"],
    ["5. Neutral: per game", "0.93 [0.68, 1.34]", "1.08 [0.74, 1.75]", "0.66"], ["6. Neutral: per play + counts", "1.04 [0.72, 1.53]", "1.39 [0.92, 2.30]", "0.67"],
  ], [2.6, 1.6, 1.6, 0.7]);
  await FIGURE("q1_ratio_specs", "Ratio of the passing coefficient to the rushing coefficient, with 95% bootstrap intervals, under six specifications. The dashed line marks equal value (ratio 1) and the dotted line the proposal's 2-to-1 conclusion.", 6.2);
  P("The **per-game** model answers the instructor's question. Counting each point of EPA a team accumulates over a game, a point earned by passing is worth 2.88 percentage points of win percentage and a point earned by rushing is worth 2.23. The ratio is only **1.29, and its 95% interval of 0.95 to 1.98 includes 1** on offense (0.89 to 2.15 on defense). In other words, volume explains most of the 2-to-1 gap. The two pieces multiply: teams pass about 1.6 times as often as they run (38.1 vs. 24.2 plays per game), each point of passing EPA is worth about 1.3 times as much, and 1.6 × 1.3 ≈ 2.1, close to the per-play ratio. Converting the per-game coefficients back to a +0.10 EPA per play improvement at league-average volume gives 11.0 points for passing offense and 5.4 for rushing offense. That is still about 2 to 1, but now we can see that the reason is how often teams pass, not that passing EPA is inherently more valuable.");
  P("Adding play counts to the per-play model (specification 3) does not close the gap; it widens it, to 2.6. The R output for that model shows why: the rush-plays-per-game coefficients are confounded with game script. Across all plays, a team's rushing attempts per game correlate **+0.41** with its win percentage, because teams that lead run the ball late to burn the clock. In neutral situations the correlation is **−0.07**. Pass attempts show the reverse pattern, correlating −0.17 with winning overall (trailing teams have to pass) but +0.18 in neutral situations. When every measure is rebuilt from neutral plays (specifications 4–6), the ratios fall to about 1: per game, 0.93 on offense and 1.08 on defense. So our conclusion is more careful than the proposal's: **passing efficiency is the bigger lever because teams pass more and because passing efficiency varies more across teams, but point for point, passing and rushing EPA are worth about the same, and we cannot reject equal value.**");
  H3("Has the value of passing changed, and what persists?");
  P("The F-test for the era interactions is far from significant (F = 0.33 on 5 and 336 df, p = 0.90), and standardized coefficients estimated separately for 2015–2019 and 2020–2025 are nearly identical (passing offense 8.8 vs. 8.6). We find no evidence that the weights have shifted.");
  P("Predicting **next** season is much harder than explaining this one. Using this season's ten measures, the out-of-sample R² for next year's win percentage is only 0.137, barely better than using this year's win percentage alone (0.126). Figure 8 shows why. Passing offense is the most persistent measure (year-to-year correlation 0.41) and the only significant predictor of next season (standardized coefficient 0.059, p = 0.002), while **turnover margin is the least persistent** (r = 0.17). Turnover margin helps explain this season's wins but says almost nothing about next season's, which fits with it being largely luck.");
  await FIGURE("q1_stability", "Year-to-year correlation of each measure for the same team (season t vs. t + 1). Orange bars are measures often thought of as luck-driven. The dashed line is the year-to-year correlation of win percentage itself (0.36).", 5.8);
  BR();

  H2("3.2 Question 2: How predictable is play calling?");
  H3("Exploratory analysis");
  P("Of the 328,128 plays, 61.1% are passes. In the 2024–2025 test seasons the pass rate is 60.2%, so always guessing pass would be right 60% of the time. Formation tells you a lot: 75.6% of shotgun snaps are passes, compared with 32.6% of snaps from under center. Figure 9 shows a depth-3 classification tree fit to the training data for illustration. Shotgun formation is the first split, followed by down, yards to go, win probability (teams with a big lead run) and the clock (teams pass at the end of halves).");
  await FIGURE("q2_tree", "Illustrative depth-3 classification tree for pass vs. run (training seasons 2016–2023). Each node shows the predicted class probability of a pass and the share of plays. The tree used for prediction (Table 5) was pruned by cross-validation and has 36 leaves.", 6.3);
  H3("Prediction accuracy on held-out seasons");
  P("Table 5 reports performance on the 66,148 plays from 2024–2025. The tuned gradient boosting model is best on every metric, with **73.9% accuracy and AUC 0.815**, compared with 60.2% for always guessing pass. Its settings (depth 7, learning rate 0.05, minimum child weight 20, and 180 trees chosen by early stopping on 2022–2023) came from the time-ordered tuning split. It beats logistic regression (73.0%, AUC 0.794), the pruned tree (73.4%), and nflfastR's own xpass benchmark (71.5%, AUC 0.798). LDA is the weakest of the learned models, which we expected because many features (down, shotgun, timeouts) are discrete and far from normal. Removing shotgun and no-huddle lowers accuracy to 71.3% (AUC 0.793), so the model's skill does not come only from formation.");
  TABLE("Out-of-sample performance for predicting pass vs. run (test seasons 2024–2025, n = 66,148). Lower log loss and Brier score are better.", ["Model", "Accuracy", "AUC", "Log loss", "Brier"], [
    ["Always predict pass", "60.2%", "0.500", "0.672", "0.240"], ["Logistic regression", "73.0%", "0.794", "0.538", "0.180"], ["Linear discriminant analysis", "71.9%", "0.779", "0.560", "0.189"],
    ["Classification tree (pruned, 36 leaves)", "73.4%", "0.792", "0.536", "0.179"], ["nflfastR xpass (benchmark)", "71.5%", "0.798", "0.521", "0.177"],
    ["Gradient boosting, no shotgun/no-huddle", "71.3%", "0.793", "0.528", "0.180"], ["Gradient boosting (tuned)", "73.9%", "0.815", "0.508", "0.171"],
  ], [3.0, 0.9, 0.8, 0.9, 0.8], true);
  P("The logistic regression output confirms the direction of the main effects. Holding everything else fixed, the log-odds of a pass rise with log(yards to go) (coefficient 0.63 on first down, with the down × distance interaction letting this slope differ by down), with shotgun (1.31, the largest single effect, z = 132), with no-huddle (0.27), with the game total (0.024 per point, since high-scoring games are pass-heavy) and with the team's prior-season pass rate (1.44). They fall with win probability (−1.29 linear and −0.70 quadratic) and with the offense's timeouts. The strongly positive score × time interaction (z = 47) captures a familiar pattern: a lead matters more as the clock runs down.");
  H3("What drives the prediction, and where is play calling unpredictable?");
  P("Permutation importance (Figure 10) ranks down, yards to go and shotgun far ahead of everything else, followed by win probability and the clock. Betting lines, home field, timeouts and the prior-season pass rate add very little once the game state is known. Figure 11 breaks accuracy down by situation. On third and fourth down with 3 or more yards to go, teams pass 90% of the time and the model is right 92% of the time. **First down and second-and-medium are close to coin flips** (49.6% and 50.5% passes), and accuracy there is only about 67%. Short-yardage situations are more predictable than their pass rates suggest (73–76% accuracy) because teams mostly run in them.");
  await FIGURE("q2_importance", "Permutation importance on the test seasons: increase in log loss when each feature is shuffled (top ten features).", 5.0);
  await FIGURE("q2_situation", "Actual pass rate (orange) and boosting accuracy (navy) by situation in 2024–2025. The dotted line is the overall pass rate.", 6.2);
  P("The predicted probabilities are also **well calibrated** (Figure 12). In every probability decile the observed pass rate is within 4.4 percentage points of the average prediction, and in eight of the ten bins it is within 2.5 points. This matters because the next analysis uses the probabilities themselves, not just the predicted class.");
  await FIGURE("q2_calibration", "Calibration of boosting probabilities on 2024–2025: average predicted pass probability vs. observed pass rate in ten bins (point size = number of plays).", 4.0);
  H3("Are less predictable offenses more efficient?");
  P("Across 320 team-seasons, unpredictability (average out-of-sample log loss) has a modest positive correlation with offensive EPA per play (r = 0.17, Figure 13). Table 6 shows that the association survives controls for opponent defensive quality, season fixed effects and the team's previous-season EPA per play (coefficient 0.44, p < 0.001 in model 3, which explains 32% of the variation). The effect is small, though: one standard deviation of unpredictability corresponds to about +0.016 EPA per play. More importantly, it **disappears in neutral situations** (coefficient 0.06, p = 0.65). We read this as a sign that game script, not a strategic benefit of being hard to read, drives the overall correlation. When the score forces a team's hand, it becomes predictable and often less efficient at the same time. We find no evidence that calling less predictable plays in otherwise normal situations makes an offense better.");
  await FIGURE("q2_unpred_epa", "Offensive EPA per play vs. play-call unpredictability, one point per team-season (n = 320), with a least-squares line and 95% band.", 5.6);
  TABLE("Regressions of offensive EPA per play on unpredictability (coefficient on unpredictability shown).", ["Model", "Coefficient", "SE", "p-value", "n", "R²"], [
    ["(1) Unpredictability + pass rate over expected", "0.499", "0.134", "<0.001", "320", "0.04"], ["(2) + opponent defense + season fixed effects", "0.452", "0.130", "<0.001", "320", "0.15"],
    ["(3) + previous season's EPA/play", "0.440", "0.123", "<0.001", "288", "0.32"], ["(4) Neutral situations only, controls as in (3)", "0.062", "0.138", "0.654", "288", "0.23"],
  ], [3.0, 0.9, 0.6, 0.8, 0.5, 0.6], true);
  H3("Play-calling styles");
  P("Silhouette widths for k-means were low for every k (0.18 for k = 2, 0.17 for k = 3, and about 0.14 for k = 4–8), and the within-cluster sum of squares fell smoothly with no sharp elbow. Team play-calling profiles therefore look more like a continuum than a set of well-separated groups. We report k = 3 because it is nearly as well separated as k = 2 and much easier to interpret. Table 7 and Figures 14–15 describe the clusters. The first principal component (31% of variance) is a general pass-heaviness axis, and the second (21%) captures shotgun and no-huddle use.");
  TABLE("k-means clusters of neutral-situation play-calling profiles (team-seasons, 2016–2025).", ["Cluster", "n", "Pass rate 1st down", "Pass rate 2nd & 7+", "Shotgun", "No-huddle", "PROE", "EPA/play"], [
    ["Pass-first", "150", "51%", "74%", "64%", "7%", "+2.6 pp", "+0.039"], ["Tempo / shotgun", "26", "45%", "73%", "85%", "24%", "−8.7 pp", "+0.035"], ["Run-leaning", "144", "47%", "65%", "60%", "7%", "−1.1 pp", "−0.009"],
  ], [1.4, 0.5, 0.85, 0.85, 0.7, 0.75, 0.75, 0.75]);
  await FIGURE("q2_clusters", "Team-seasons on the first two principal components of the eight play-calling features, colored by k-means cluster.", 5.0);
  await FIGURE("q2_cluster_centers", "Cluster means for each play-calling feature.", 6.0);
  P("Efficiency differs by cluster overall (ANOVA F = 12.9 on 2 and 317 df, p < 0.001, unchanged with season fixed effects). Table 8 and Figure 16 show each cluster's mean EPA per play with 95% confidence intervals. **Pass-first offenses average +0.039 EPA per play** (t-interval 0.026 to 0.053; team bootstrap 0.021 to 0.059), clearly above zero. **Run-leaning offenses average −0.009** (−0.023 to 0.005; bootstrap −0.027 to 0.009), an interval that includes zero. The **tempo/shotgun group** averages +0.035, but with only 26 team-seasons its interval is wide (0.003 to 0.066). Once we allow for the correlation between seasons from the same franchise, that interval includes zero (bootstrap −0.010 to 0.067).");
  TABLE("Mean offensive EPA per play (neutral situations) by play-calling cluster, with 95% confidence intervals. The team bootstrap resamples whole franchises (B = 2,000).", ["Cluster", "n", "Mean EPA/play", "SD", "95% t-interval", "95% team bootstrap"], [
    ["Pass-first", "150", "+0.039", "0.084", "[0.026, 0.053]", "[0.021, 0.059]"], ["Tempo / shotgun", "26", "+0.035", "0.078", "[0.003, 0.066]", "[−0.010, 0.067]"], ["Run-leaning", "144", "−0.009", "0.084", "[−0.023, 0.005]", "[−0.027, 0.009]"],
  ], [1.5, 0.5, 1.1, 0.7, 1.3, 1.4]);
  await FIGURE("q2_cluster_epa_ci", "Mean offensive EPA per play by play-calling cluster. Dark bars are 95% t-intervals; wide light bars are 95% intervals from a bootstrap that resamples whole franchises.", 5.8);
  P("The pairwise comparisons in Table 9 tell the same story. **Pass-first offenses are more efficient than run-leaning offenses by 0.048 EPA per play**, and the difference is statistically significant under every method: 0.025 to 0.071 by Tukey's method (adjusted p < 0.001), 0.031 to 0.070 with season fixed effects, and 0.028 to 0.068 with the team bootstrap. The tempo/shotgun group's edge over run-leaning offenses (0.044) is significant by Tukey's method (p = 0.038) and with season effects, but **not** with the team bootstrap (−0.007 to 0.078), so we do not treat it as established. Pass-first and tempo offenses are indistinguishable (difference 0.004, Tukey p = 0.97).");
  TABLE("Pairwise differences in mean EPA per play between clusters, with 95% confidence intervals from three methods.", ["Comparison", "Difference", "Tukey HSD", "Season fixed effects", "Team bootstrap"], [
    ["Pass-first − Run-leaning", "+0.048", "[0.025, 0.071]", "[0.031, 0.070]", "[0.028, 0.068]"], ["Tempo/shotgun − Run-leaning", "+0.044", "[0.002, 0.086]", "[0.003, 0.074]", "[−0.007, 0.078]"], ["Pass-first − Tempo/shotgun", "+0.004", "[−0.037, 0.046]", "n/a", "[−0.031, 0.054]"],
  ], [2.0, 0.9, 1.2, 1.3, 1.2]);
  CODE([
    "> TukeyHSD(aov(epa ~ style, prof))",
    "                                    diff         lwr          upr     p adj",
    "Tempo / shotgun-Pass-first  -0.004437476 -0.04615064  0.037275685 0.9660029",
    "Run-leaning-Pass-first      -0.048179337 -0.07108780 -0.025270878 0.0000036",
    "Run-leaning-Tempo / shotgun -0.043741860 -0.08558320 -0.001900517 0.0380722",
  ], "R output: Tukey honest significant differences for EPA per play by cluster (06_q2_cluster_cis.R).");
  P("A difference of 0.048 EPA per play is meaningful on the field. It is about half of the +0.10 EPA per play improvement we used as a benchmark in Question 1, and about 0.6 standard deviations of neutral-situation EPA per play across team-seasons (SD ≈ 0.084).");
  P("Ward hierarchical clustering recovers the pass-first group almost exactly (149 of 150) but splits the run-leaning group differently, another sign that the styles are not sharply defined. The tempo/shotgun group stands out: these offenses line up in the shotgun on 85% of neutral snaps yet pass *less* than expected for that formation, which fits the rise of modern shotgun run games. Since better quarterbacks may lead coaches to pass more, the cluster differences should be read as associations, not as evidence that passing more would make a given offense better.");
  BR();

  H2("3.3 Question 3: How good are fourth-down decisions?");
  H3("How behavior has changed");
  P("Fourth-down behavior changed dramatically over the sample. The share of all fourth downs on which teams went for it rose from 12.4% in 2015 to 23.3% in 2025, and in neutral situations from 8.0% to 22.3%. The change is concentrated exactly where analysts had long argued teams were too timid. On 4th-and-1 or 2 between a team's own 30 and the opponent's 35, the go-for-it rate rose from 34% in 2015 to 65% in 2025. Teams converted 66.9% of attempts on 4th-and-1, 58.3% on 4th-and-2, 50.4% on 4th-and-3, and 35.5% with 6–10 yards to go.");
  H3("Conversion and field-goal models");
  P("Table 10 compares the conversion models. Every learned model beats the overall conversion rate, and the logistic regression with team quality and weather is best on all three metrics (CV log loss 0.648, AUC 0.662). Boosting and the GAM do not improve on it and the pruned tree is the weakest, so a simple additive logit is enough here. The fitted coefficients (R output 3) show that the odds of converting fall with log(yards to go), rise slightly with distance from the goal line (close to the goal line, the defense has less field to protect), and rise with the offense's season EPA per play and with the EPA per play the defense allows. Dome and wind have no detectable effect. The model is well calibrated: across eight equal-size groups of cross-validated predictions, predicted and observed conversion rates never differ by more than 3.3 percentage points (Figure 17). In the field-goal model, the make probability falls with distance, improves by about 0.024 log-odds per season (kickers have become more accurate), and falls in wind (−0.019 per mph, p = 0.003).");
  TABLE("Conversion probability models, 10-fold cross-validation on 6,933 go-for-it attempts (≤ 15 yards to go).", ["Model", "Log loss", "Brier", "AUC"], [
    ["Overall conversion rate (no model)", "0.690", "0.248", "0.500"], ["Logistic: log(yards to go) + field position (proposal)", "0.652", "0.230", "0.653"], ["GAM: smooth yards to go + field position", "0.652", "0.230", "0.651"],
    ["Classification tree (pruned)", "0.660", "0.234", "0.623"], ["Gradient boosting (xgboost)", "0.650", "0.229", "0.658"], ["Logistic + team quality + dome + wind", "0.648", "0.228", "0.662"],
  ], [3.6, 0.9, 0.9, 0.9], true);
  CODE(["             Estimate Std. Error z value Pr(>|z|)", "(Intercept)   0.47993    0.06843   7.014 2.32e-12", "log(ydstogo) -0.63762    0.03039 -20.982  < 2e-16", "yardline_100  0.00646    0.00121   5.345 9.03e-08",
    "off_q         1.72708    0.33304   5.186 2.15e-07", "def_q         2.49333    0.42833   5.821 5.85e-09", "dome          0.01625    0.06858   0.237    0.813", "wind0         0.00231    0.00527   0.438    0.661"],
    "R output 3. summary(glm(converted ~ log(ydstogo) + yardline_100 + off_q + def_q + dome + wind0, family = binomial)).");
  await FIGURE("q3_conv_calibration", "Calibration of the chosen conversion model: cross-validated predicted probability vs. observed conversion rate in eight equal-size groups.", 3.9);
  H3("Model recommendations versus actual decisions");
  P("Across the 15,890 neutral fourth downs, the WP model recommends going for it **51.0%** of the time, while teams actually went for it 15.0% of the time. Teams chose the model's preferred option in 57.0% of neutral situations. The cross-tabulation below shows where they disagree. Nearly every disagreement is a punt (4,360) or field-goal attempt (1,786) in a spot where the model prefers going for it; teams going for it when the model prefers to kick are rare (418). When teams disagree with the model, they give up **1.7 percentage points of win probability** on average (median 1.4). The typical disagreement is a punt or field goal on about 4th-and-4 near midfield (median 53 yards from the end zone).");
  CODE(["        model_wp", "actual     fg    go  punt", "  fg     2497  1786    20", "  go      289  1960   129", "  punt    251  4360  4598"], "R output 4. table(actual = choice, model_wp = recommendation) for neutral fourth downs.");
  P("Figure 18 maps where going for it pays. The model favors going on 4th-and-1 or 2 almost everywhere on the field, and on 4th-and-3 or 4 from roughly the opponent's 30 to midfield, yet teams still often punt or kick in those cells. With 7 or more yards to go, the model prefers punting or kicking almost everywhere, and teams agree. The expected-points version of the model is more aggressive than the WP version (61% go) and agrees with it on 74% of decisions. Most of their disagreements are situations where expected points favor going for it but win probability favors punting (1,972) or kicking a field goal (885). WP accounts for the score and clock, so it penalizes the risk of handing the opponent good field position in a close game.");
  await FIGURE("q3_heatmap", "Neutral fourth downs by yards to go and field position. Color: average WP gain from going for it according to our model (blue favors going, orange favors kicking or punting). Labels: share of plays on which teams actually went for it. Cells with fewer than 15 plays are blank.", 6.4);
  H3("Uncertainty, benchmark, and sensitivity");
  P("The bootstrap shows that most recommendations are not knife-edge calls: **85.9% of neutral decisions are clear** (the 90% bootstrap interval for the WP gain excludes zero), and the rest are toss-ups. Teams agree with the model more often on clear decisions (58.6%) than on toss-ups (47.1%). Yet in the 6,953 situations where the model clearly favors going for it, teams went for it only 26.2% of the time over the whole period.");
  P("Our model holds up well against **nfl4th**, the published nflverse fourth-down model (Figure 19). On the same 15,890 plays, the two models' estimated WP gains from going for it correlate at 0.68, they make the same go/no-go call on 74.8% of plays, and where nfl4th's own interval is clearly positive or negative, we agree 81.2% of the time. Both recommend going for it on about half of neutral fourth downs (51.0% ours, 53.1% nfl4th), and the mean difference in estimated gain is essentially zero (−0.06 pp). Broken down by field position and distance, our model is slightly more cautious than nfl4th on short yardage and slightly more aggressive on long yardage, probably because it uses team-specific conversion probabilities.");
  await FIGURE("q3_nfl4th_benchmark", "Win-probability gain from going for it: our model vs. nfl4th, for 15,890 neutral fourth downs. The dashed line is equality.", 4.4);
  P("This benchmark settles a question raised in our proposal. Our preliminary EP model recommended going for it 35% of the time, and we wrote that this was \"likely too high.\" The rebuilt model and nfl4th both point the other way: the right figure is about half. Table 11 shows that the proposal's number came from two simplifications. If we assume a successful attempt reaches exactly the marker (no extra yards) and lower every conversion probability by 5 percentage points, our model recommends going 33.8% of the time, almost exactly the proposal's figure. Each assumption on its own moves the go rate by 7–12 points, so these are the inputs that matter most. Our main estimate, which uses observed extra yards and team-specific conversion rates, agrees with the independent published model.");
  TABLE("Sensitivity of the WP model's recommendations (neutral situations).", ["Scenario", "Model says go", "Agreement with teams"], [
    ["Main model", "51.0%", "57.0%"], ["Success reaches the marker only", "44.4%", "61.7%"], ["Conversion probability −5 pp", "39.5%", "65.4%"], ["Marker only and −5 pp (≈ proposal)", "33.8%", "69.1%"],
  ], [3.2, 1.4, 1.8]);
  H3("Has the gap narrowed?");
  P("Table 12 and Figure 20 track decisions by season. The cleanest measure of progress is how often teams go for it when the model *clearly* recommends it, since it does not depend on the mix of situations in a given year. That rate rose from **13.2% in 2015 to 36.5% in 2025**, an increase of 2.25 percentage points per season (p < 0.001). The win probability each team gave up per game through non-model choices fell from about 2.4 points in 2015–2016 to 1.9 in 2025, with a low of 1.4 in 2023. Overall agreement rose more modestly, from 52% to 58–66%, because the share of situations in which the model favors going for it moves around from year to year.");
  TABLE("Neutral fourth-down decisions by season (n = 15,890).", ["Season", "n", "Actual go", "Model go", "Agreement", "Go when clear go", "WP lost / team-game"], [
    ["2015", "1,481", "8.0%", "50.8%", "52.1%", "13.2%", "2.44"], ["2016", "1,391", "10.0%", "53.3%", "51.6%", "16.5%", "2.42"], ["2017", "1,488", "8.4%", "41.3%", "60.4%", "17.7%", "1.91"],
    ["2018", "1,339", "12.1%", "53.8%", "52.7%", "21.3%", "2.20"], ["2019", "1,327", "13.5%", "47.6%", "57.6%", "24.0%", "1.75"], ["2020", "1,315", "16.9%", "57.9%", "53.7%", "28.2%", "2.15"],
    ["2021", "1,420", "20.4%", "54.6%", "57.1%", "32.6%", "1.87"], ["2022", "1,586", "17.5%", "49.4%", "59.5%", "30.9%", "1.86"], ["2023", "1,532", "16.5%", "41.6%", "65.9%", "32.3%", "1.41"],
    ["2024", "1,527", "18.5%", "55.4%", "57.0%", "31.2%", "2.00"], ["2025", "1,484", "22.3%", "56.7%", "57.7%", "36.5%", "1.89"],
  ], [0.8, 0.7, 0.85, 0.85, 0.95, 1.15, 1.2]);
  await FIGURE("q3_go_trend", "Share of neutral fourth downs on which the WP model recommends going for it (orange), on which teams went for it (grey dashed), and teams' go rate when the model clearly recommends going (navy).", 6.0);
  H3("What drives the decision to go for it?");
  P("The logistic model of the decision (R output 5) shows that yards to go is by far the strongest influence (coefficient −2.23 on log yards, z = −43), followed by field position; the negative quadratic term means teams are most willing to go near midfield. Teams are less likely to go when leading (−0.032 per point) and more likely with a better offense (1.78 per unit of EPA per play). Importantly, teams do respond to the stakes. Holding the situation fixed, each extra percentage point of WP gain from going for it raises the odds of going by about 13% (coefficient 0.119, p < 10⁻¹⁴), and the positive year × gain interaction (0.019, p < 0.001) shows that this responsiveness has grown over time. The year trend itself is large: 0.154 per season, or about +17% in the odds each year.");
  CODE(["                   Estimate Std. Error z value Pr(>|z|)", "(Intercept)        -0.64014    0.14800   -4.32 1.58e-05", "log(ydstogo)       -2.23227    0.05190  -42.98  < 2e-16", "yardline_100        0.10277    0.00554   18.55  < 2e-16",
    "I(yardline_100^2)  -0.00183    0.00008  -23.85  < 2e-16", "score_differential -0.03228    0.00686   -4.70 2.57e-06", "mins_left          -0.00437    0.00250   -1.75    0.080", "go_gain_wp          0.11855    0.01530    7.73 1.09e-14",
    "yr                  0.15392    0.00976   15.78  < 2e-16", "off_q               1.78227    0.41300    4.31 1.61e-05", "def_q               0.54650    0.52400    1.04    0.297"],
    "R output 5. summary(glm(went ~ ..., family = binomial)) for the decision to go for it (neutral situations).");
  P("Teams also differ beyond the situation. Adding team fixed effects reduces the deviance by 166 on 31 degrees of freedom (likelihood-ratio p < 10⁻²⁰; AIC falls from 7,440 to 7,336), and the differences between coaches are large. From 2021 to 2025, in situations where the model clearly recommended going for it, Dan Campbell's teams went for it 51% of the time (113 situations) and Kevin Stefanski's 42% (97), against a league average of 33%. Pete Carroll's teams went 19% of the time (68) and Jim Harbaugh's 12% (52). The classification tree in Figure 21 summarizes how teams actually decide: 55% of its variable importance comes from yards to go, 32% from field position, and only 6% from the model's estimated gain. Teams still lean mostly on distance-and-field-position rules of thumb, and the value of the specific situation plays a smaller role.");
  await FIGURE("q3_decision_tree", "Classification tree for the decision to go for it (neutral situations). Nodes show the go-for-it rate and share of decisions; yr = seasons since 2015; go_gain_wp = model's WP gain from going (pp).", 6.4);
  BR();

  // ================= 4. CONCLUSION =================
  H1("4. Conclusion and Future Work");
  H2("4.1 Summary of findings");
  P("**Question 1: What wins?** Ten team-level measures explain about 80% of the variation in regular-season win percentage in seasons the models never saw, with a typical error of 1.4 wins, nearly as well as points differential. Linear models beat random forests and boosting, and the GAM smooths are almost straight lines, so at the team-season level the relationships are close to linear. Passing offense and passing defense are the largest drivers, followed by special teams and turnover margin; rushing matters, but less. Our proposal concluded that passing efficiency is \"worth twice as much\" as rushing efficiency. Following the instructor's suggestion, we refined that claim. Per play the ratio is about 2.2, but per point of EPA accumulated over a game it is only 1.3, with a confidence interval that includes 1, and in neutral situations it is about 1. Passing efficiency is the bigger lever mainly because teams pass more often and differ more in how well they pass. We also found that simply adding play counts to the model is misleading, because rushing volume is a result of leading. The weights did not change between 2015–2019 and 2020–2025. Passing offense is the most persistent measure from one season to the next, while turnover margin behaves largely like luck.");
  P("**Question 2: How predictable is play calling?** Pre-snap information predicts whether a team will run or pass 73.9% of the time in held-out seasons (AUC 0.815). That beats logistic regression, LDA, a pruned tree and nflfastR's own model, and the probabilities are well calibrated. Down, distance and formation dominate: early downs remain close to coin flips, while obvious passing downs are almost perfectly predictable. Less predictable offenses are slightly more efficient overall, but the link disappears in neutral situations, which suggests it reflects game script rather than a payoff to being unpredictable. Team play-calling styles form a continuum and the clusters are weak, but one difference is clear: pass-first offenses are more efficient than run-leaning offenses by about 0.048 EPA per play (95% CI roughly 0.03 to 0.07 under every method we tried). The small tempo/shotgun group's apparent edge does not hold up once we account for repeated seasons from the same franchise.");
  P("**Question 3: How good are fourth-down decisions?** Our win-probability model is built from calibrated conversion, field-goal and punt models and agrees with nfl4th on 75% of go/no-go calls. It recommends going for it on about half of neutral fourth downs, while teams went for it on only 15% of them over 2015–2025. When teams depart from the model, they give up about 1.7 points of win probability on average. Behavior has improved considerably. When the model clearly says go, teams now follow it 37% of the time, up from 13% in 2015, and the win probability left on the table per game has fallen. Teams also respond more to the stakes of each decision than they used to, but distance and field position still dominate, and some coaches remain far more conservative than others.");
  P("Taken together, the results describe a league whose decisions are getting better but that still leaves value on the table, especially on fourth down.");
  H2("4.2 Limitations");
  B([
    "**Model-based inputs.** EPA and WP are outputs of nflfastR models. Errors in those models carry into all three questions, and the Q3 recommendations rely on the WP model's evaluation of hypothetical states.",
    "**Association, not causation.** In Question 1, EPA and win percentage come from the same games, so the coefficients are not causal effects of improving a unit. In Question 2, more talented offenses may both pass more and be harder to predict.",
    "**Cluster uncertainty.** The confidence intervals for the Q2 clusters treat each team-season's cluster label as known. Because the clusters are weak (silhouette 0.17), some team-seasons could reasonably belong to a neighboring cluster. Re-running the clustering inside each bootstrap sample would give wider, more honest intervals.",
    "**Missing context.** We do not observe personnel groupings, formations beyond shotgun, defensive alignment, or player identity (quarterback, kicker). These would sharpen Question 2 and help Question 3 account for who is attempting the conversion.",
    "**Selection in fourth-down data.** Conversion rates are estimated only from teams that chose to go for it. Our sensitivity analysis shows that how often going is recommended depends on assumptions about yards gained and conversion probability, so we reported that range rather than a single number.",
    "**Neutral-situation filter.** Restricting to quarters 1–3 and WP between 20% and 80% removes late-game decisions, where clock management makes the analysis different and where some of the most visible decisions occur.",
  ]);
  H2("4.3 Future work");
  B([
    "Add player-tracking and personnel data (available through NFL Next Gen Stats and Big Data Bowl releases) to Question 2, to see how much of the remaining uncertainty in play calling is explained by personnel and formation.",
    "Use quasi-experimental designs, such as coaching changes or the 2024 kickoff rule change, to estimate the causal effect of fourth-down aggressiveness on winning, rather than comparing decisions with a model.",
    "Extend Question 3 to late-game situations with a dedicated clock-management model, and to two-point conversion decisions.",
    "Link the three questions directly: test whether play-calling style (Q2) and fourth-down aggressiveness (Q3) explain win percentage after controlling for the efficiency measures in Q1.",
    "Model the year-to-year persistence of team efficiency with hierarchical (random-effects) models that shrink noisy team-season estimates toward team and league means.",
  ]);

  // ================= 5. CONTRIBUTIONS =================
  H1("5. Contributions");
  P("All four members took part in choosing the questions, writing the proposal, reviewing every section of the report, and preparing the presentation.");
  B([
    "**Question 1.** Team-season dataset construction, model comparison (OLS, regularization, PCR, GAM, random forest, boosting), the per-game and neutral-situation analysis addressing the proposal feedback, bootstrap intervals, era and persistence analyses; Sections 2.1 and 3.1.",
    "**Question 2.** Play-level dataset and features, classification models, time-ordered tuning, calibration and permutation importance, the predictability-efficiency regressions, and clustering; Sections 2.2 and 3.2.",
    "**Question 3.** Fourth-down data, conversion, field-goal and punt models, the win-probability decision framework, bootstrap uncertainty, the nfl4th benchmark, sensitivity analysis and the decision model; Sections 2.3 and 3.3.",
    "**Shared work.** Data acquisition and the shared cleaning pipeline, common figure style, the Introduction and Conclusion (Sections 1 and 4), report assembly and editing.",
  ]);

  // ================= REFERENCES =================
  H1("References");
  B([
    "Carl, S. and Baldwin, B. (2024). *nflfastR: Functions to Efficiently Access NFL Play by Play Data.* R package. https://www.nflfastr.com",
    "Carl, S. et al. (2024). *nflreadr: Download nflverse Data.* R package. https://nflreadr.nflverse.com",
    "Baldwin, B. (2024). *nfl4th: Functions to Calculate Optimal Fourth Down Decisions in the National Football League.* R package. https://www.nfl4th.com",
    "nflverse. *nflverse-data play-by-play releases.* https://github.com/nflverse",
    "James, G., Witten, D., Hastie, T. and Tibshirani, R. (2021). *An Introduction to Statistical Learning with Applications in R*, 2nd ed. Springer.",
    "Romer, D. (2006). Do firms maximize? Evidence from professional football. *Journal of Political Economy*, 114(2), 340–365.",
    "Chen, T. and Guestrin, C. (2016). XGBoost: A scalable tree boosting system. *Proceedings of KDD 2016*, 785–794.",
    "Wood, S. N. (2017). *Generalized Additive Models: An Introduction with R*, 2nd ed. Chapman and Hall/CRC.",
  ]);

  // ================= APPENDIX =================
  H1("Appendix A. Reproducibility");
  P("All results in this report can be reproduced by running the R scripts below, in order, from the analysis folder. Downloading the data requires an internet connection; every other step runs locally in a few minutes.");
  TABLE("R scripts.", ["Script", "Purpose"], [
    ["00_download.R", "Downloads nflverse play-by-play 2015–2025 with nflreadr::load_pbp() and saves the 68 columns used"],
    ["00_common.R", "Shared helpers: plot theme and colors, play filters, random seed"], ["01_q1_winning.R", "Question 1: team-season features, LOSO model comparison, standardized OLS, ratio bootstrap, era test, persistence, figures"],
    ["02_q2_playcalling.R", "Question 2: features, logistic/LDA/tree/boosting, tuning, calibration, importance, unpredictability regressions, clustering"],
    ["03_q3_fourthdown.R", "Question 3: conversion/FG/punt models, WP and EP option values, bootstrap, nfl4th benchmark, decision model, sensitivity"],
    ["04_extra_figures.R, 05_q2_tree_figure.R", "Additional figures used in the report and slides"],
    ["06_q2_cluster_cis.R", "Q2 follow-up after the presentation: 95% t-intervals and team-level bootstrap intervals for cluster EPA, Tukey HSD and season-fixed-effects comparisons"],
  ], [2.3, 4.2]);
  P("The nfl4th benchmark uses the precomputed go-boost file published in the nfl4th GitHub release (pre_computed_go_boost.rds), joined to our plays by game_id and play_id. Full numeric output from each script is saved as text and CSV files in the output folder.");

  // ================= DOCUMENT =================
  const doc = new Document({
    creator: "Project team", lastModifiedBy: "Project team", title: "NFL Decision-Making in the Analytics Era",

    styles: {
      default: { document: { run: { font: "Calibri", size: 22 } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Cambria", size: 34, bold: true, color: NAVY }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Cambria", size: 27, bold: true, color: NAVY }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Cambria", size: 23, bold: true, color: ORANGE }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
      ],
    },
    numbering: { config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
      { reference: "numbers", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
    ] },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "NFL Decision-Making in the Analytics Era  ·  ", size: 17, color: GREY }), new TextRun({ children: [PageNumber.CURRENT], size: 17, color: GREY })] })] }) },
      children,
    }],
  });
  fs.writeFileSync(OUT, await Packer.toBuffer(doc));
  console.log("wrote", OUT, "figures", figN, "tables", tabN);
})();
