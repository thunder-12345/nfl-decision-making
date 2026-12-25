const ROOT = require("path").resolve(__dirname, "..");
// Builds NFL_Final_Presentation.pptx
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const gi = require("react-icons/gi");
const fa = require("react-icons/fa");
// Optional: SKILL points to a pptx skill folder with apply_theme.js; without it the deck keeps the default Office theme colors.
const { applyTheme } = process.env.SKILL ? require(process.env.SKILL + "/scripts/apply_theme.js") : { applyTheme: async () => {} };

const FIG = path.join(ROOT, "analysis/figures") + "/";
const OUT = path.join(ROOT, "NFL_Final_Presentation.pptx");
const H = { navy: "1F3A5F", orange: "BF5700", green: "2E7D5B", grey: "8C8C8C", light: "F3F5F8", ink: "1A1A1A", white: "FFFFFF", mid: "5A6B80" };
const THEME = { name: "NFL Analytics", headFontFace: "Cambria", bodyFontFace: "Calibri",
  colors: { dk1: H.ink, lt1: H.white, dk2: H.navy, lt2: H.light, accent1: H.orange, accent2: H.navy, accent3: H.green, accent4: H.grey, accent5: "7B4F9D", accent6: "C9A227", hlink: H.navy, folHlink: H.mid } };
const AR = { data_trends: 1.778, q1_scatter: 1.959, q1_std_coefs: 1.7, q1_ratio_specs: 1.7, q1_stability: 1.667, q2_importance: 1.364, q2_situation: 1.85,
  q2_unpred_epa: 1.6, q2_clusters: 1.442, q3_heatmap: 1.724, q3_go_trend: 1.7, q3_nfl4th_benchmark: 1.182, q2_calibration: 1.154 };

async function icon(Comp, color, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: String(size) }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
  pres.title = "NFL Decision-Making in the Analytics Era";
  pres.author = "Project team";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;
  const W = 13.333;

  // ---------- layouts ----------
  pres.defineSlideMaster({ title: "TITLE_DARK", background: { color: H.navy },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.6, w: 8.2, h: 2.0, fontSize: 40, bold: true, color: C.background1, valign: "bottom", fontFace: "Cambria", align: "left" }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 3.75, w: 8.2, h: 1.0, fontSize: 18, color: "CADCFC", valign: "top" }, text: "" } },
    ] });
  pres.defineSlideMaster({ title: "SECTION", background: { color: H.navy },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 2.6, y: 2.2, w: 9.9, h: 1.6, fontSize: 36, bold: true, color: C.background1, valign: "bottom", fontFace: "Cambria", align: "left" }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 2.6, y: 3.95, w: 9.9, h: 1.3, fontSize: 18, color: "CADCFC", valign: "top" }, text: "" } },
    ] });
  pres.defineSlideMaster({ title: "DARK_TITLE_TOP", background: { color: H.navy },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 0.55, w: 11, h: 0.9, fontSize: 36, bold: true, color: C.background1, valign: "middle", fontFace: "Cambria", align: "left", margin: 0 }, text: "" } },
    ] });
  pres.defineSlideMaster({ title: "CONTENT", background: { color: H.white },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.55, y: 0.32, w: 11.4, h: 0.95, fontSize: 28, bold: true, color: C.text2, valign: "middle", fontFace: "Cambria", margin: 0, align: "left" }, text: "" } },
      { text: { text: "SDS 326E  ·  NFL Decision-Making in the Analytics Era", options: { x: 0.55, y: 7.05, w: 7, h: 0.3, fontSize: 10, color: H.grey, margin: 0 } } },
    ],
    slideNumber: { x: 12.3, y: 7.05, w: 0.5, h: 0.3, fontSize: 10, color: H.grey, align: "right" } });

  // ---------- helpers ----------
  const fig = (s, name, x, y, maxW, maxH, alt) => {
    const ar = AR[name]; let w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; }
    s.addImage({ path: FIG + name + ".png", x: x + (maxW - w) / 2, y, w, h, altText: alt, objectName: "fig_" + name });
    return { w, h };
  };
  const badge = (s, label, x = 12.25, y = 0.42) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: 0.75, h: 0.75, fill: { color: C.accent1 }, line: { type: "none" }, objectName: "badge" });
    s.addText(label, { x, y, w: 0.75, h: 0.75, align: "center", valign: "middle", fontSize: 16, bold: true, color: C.background1, isTextBox: true, margin: 0, fontFace: "Cambria" });
  };
  const bullets = (s, items, x, y, w, h, size = 16) => {
    s.addText(items.map((t, i) => {
      const runs = Array.isArray(t) ? t : [{ text: t }];
      return runs.map((r, j) => ({ text: r.text, options: { bullet: j === 0 ? { indent: 15 } : undefined, bold: r.bold, color: r.color || C.text1, breakLine: j === runs.length - 1 && i < items.length - 1, paraSpaceAfter: 8, fontSize: size } }));
    }).flat(), { x, y, w, h, valign: "top", isTextBox: true, margin: 0, fontFace: "Calibri" });
  };
  const stat = (s, big, small, x, y, w, color = C.accent1, bigSize = 40) => {
    s.addText(big, { x, y, w, h: 0.75, fontSize: bigSize, bold: true, color, isTextBox: true, margin: 0, fontFace: "Cambria", valign: "bottom" });
    s.addText(small, { x, y: y + 0.78, w, h: 0.6, fontSize: 13, color: C.text1, isTextBox: true, margin: 0, valign: "top" });
  };
  const card = (s, x, y, w, h, name) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: C.background2 }, line: { type: "none" }, objectName: name || "card" });
  const caption = (s, text, x, y, w) => s.addText(text, { x, y, w, h: 0.3, fontSize: 11, italic: true, color: H.mid, isTextBox: true, margin: 0 });
  const section = (t) => pres.addSection({ title: t });
  let SEC = "";
  const slide = (master) => pres.addSlide({ masterName: master, sectionTitle: SEC });

  const icBall = await icon(gi.GiAmericanFootballBall, H.orange);
  const icHelmet = await icon(gi.GiAmericanFootballHelmet, H.white);
  const icTrophy = await icon(fa.FaTrophy, H.white);
  const icShuffle = await icon(fa.FaRandom, H.white);
  const icFlag = await icon(fa.FaFlag, H.white);
  const icData = await icon(fa.FaDatabase, H.white);

  // =================== INTRO ===================
  SEC = "Introduction"; section(SEC);
  let s = slide("TITLE_DARK");
  s.addText("NFL Decision-Making in the Analytics Era", { placeholder: "title" });
  s.addText("What wins, how predictable play calling is, and how good fourth-down decisions are", { placeholder: "body" });
  s.addText("SDS 326E  ·  Final Project  ·  Fall 2026", { x: 0.8, y: 5.6, w: 9, h: 0.9, fontSize: 14, color: C.background1, isTextBox: true, margin: 0 });
  s.addShape(pres.shapes.OVAL, { x: 9.9, y: 1.7, w: 2.6, h: 2.6, fill: { color: "2B4C75" }, line: { type: "none" }, objectName: "title_circle" });
  s.addImage({ data: icBall, x: 10.45, y: 2.25, w: 1.5, h: 1.5, altText: "Football icon" });

  s = slide("CONTENT");
  s.addText("Teams make thousands of high-stakes decisions every season", { placeholder: "title" });
  const mot = [
    [icTrophy, "Q1  What wins?", "Which team measures explain win %, and is passing efficiency worth more than rushing efficiency?", "Regression, regularization, trees"],
    [icShuffle, "Q2  Can you read the call?", "How well can pre-snap context predict run vs. pass, and do unpredictable offenses gain more?", "Classification, boosting, clustering"],
    [icFlag, "Q3  Go, punt, or kick?", "How often do 4th-down choices differ from a win-probability model, what does it cost, and is it improving?", "Logistic/GAM models, bootstrap, decision analysis"],
  ];
  mot.forEach((m, i) => {
    const x = 0.55 + i * 4.15;
    card(s, x, 1.65, 3.85, 4.9, "mot_card_" + i);
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: 1.95, w: 0.9, h: 0.9, fill: { color: i === 0 ? C.accent1 : C.text2 }, line: { type: "none" } });
    s.addImage({ data: m[0], x: x + 0.52, y: 2.17, w: 0.46, h: 0.46, altText: m[1] + " icon" });
    s.addText(m[1], { x: x + 0.3, y: 3.05, w: 3.3, h: 0.5, fontSize: 20, bold: true, color: C.text2, isTextBox: true, margin: 0, fontFace: "Cambria" });
    s.addText(m[2], { x: x + 0.3, y: 3.6, w: 3.3, h: 1.9, fontSize: 15, color: C.text1, isTextBox: true, margin: 0, valign: "top" });
    s.addText(m[3], { x: x + 0.3, y: 5.75, w: 3.3, h: 0.5, fontSize: 13, italic: true, color: C.accent1, isTextBox: true, margin: 0 });
  });

  s = slide("CONTENT");
  s.addText("Data: every regular-season play from 2015 to 2025", { placeholder: "title" });
  stat(s, "532,376", "plays in the nflverse files (372 columns each)", 0.55, 1.55, 3.6);
  stat(s, "508,914", "regular-season plays across 2,895 games (postseason dropped)", 0.55, 3.0, 3.6, C.text2);
  stat(s, "11 seasons", "2015–2025, 32 franchises with consistent team codes", 0.55, 4.45, 3.6, C.text2, 34);
  fig(s, "data_trends", 4.5, 1.5, 8.3, 4.6, "Line chart: 4th-down go rate rose from 12% to 23% while neutral pass rate stayed near 60%");
  card(s, 4.5, 6.2, 8.3, 0.72, "epa_box");
  s.addText([{ text: "Key measures: ", options: { bold: true, color: C.text2 } }, { text: "EPA = expected points added by a play; WP = win probability before the play. Both come from nflfastR models, so we treat them as measured but note it as a limitation." }],
    { x: 4.7, y: 6.22, w: 8.0, h: 0.68, fontSize: 13, isTextBox: true, margin: 0, valign: "middle", color: C.text1 });

  s = slide("CONTENT");
  s.addText("One dataset, three questions, three toolkits", { placeholder: "title" });
  const hdr = (t) => ({ text: t, options: { bold: true, color: H.white, fill: { color: H.navy }, fontSize: 14 } });
  const cell = (t, o = {}) => ({ text: t, options: Object.assign({ fontSize: 13, color: H.ink, valign: "middle" }, o) });
  s.addTable([
    [hdr(""), hdr("Unit (n)"), hdr("Response"), hdr("Methods"), hdr("Validation")],
    [cell("Q1  What wins", { bold: true, color: H.orange }), cell("Team-season (352)"), cell("Win %"), cell("OLS, ridge, lasso, elastic net, PCR, GAM, random forest, boosting"), cell("Leave-one-season-out CV; bootstrap CIs")],
    [cell("Q2  Play calling", { bold: true, color: H.orange }), cell("Play (328,128)"), cell("Pass vs. run"), cell("Logistic regression, LDA, classification tree, gradient boosting; k-means"), cell("Train 2016–23, test 2024–25; time-ordered tuning")],
    [cell("Q3  Fourth downs", { bold: true, color: H.orange }), cell("4th-down decision (41,483)"), cell("Go / punt / FG"), cell("Logistic, GAM, boosting for conversion; WP decision model; logistic decision model"), cell("10-fold CV; bootstrap; nfl4th benchmark")],
  ], { x: 0.55, y: 1.6, w: 12.2, colW: [2.0, 2.2, 1.6, 3.9, 2.5], rowH: [0.5, 1.15, 1.15, 1.15], border: { type: "solid", pt: 0.75, color: "D5DBE3" }, fill: { color: H.white }, fontFace: "Calibri" });
  s.addText("All analysis in R (dplyr, glmnet, mgcv, randomForest, xgboost, rpart, nflfastR).", { x: 0.55, y: 6.4, w: 12, h: 0.4, fontSize: 13, italic: true, color: H.mid, isTextBox: true, margin: 0 });

  // =================== Q1 ===================
  SEC = "Q1: What wins"; section(SEC);
  const divider = (num, title, sub) => {
    const d = slide("SECTION");
    d.addShape(pres.shapes.OVAL, { x: 0.8, y: 2.45, w: 1.5, h: 1.5, fill: { color: C.accent1 }, line: { type: "none" } });
    d.addText(num, { x: 0.8, y: 2.45, w: 1.5, h: 1.5, align: "center", valign: "middle", fontSize: 36, bold: true, color: C.background1, isTextBox: true, margin: 0, fontFace: "Cambria" });
    d.addText(title, { placeholder: "title" });
    d.addText(sub, { placeholder: "body" });
  };
  divider("Q1", "What explains winning?", "Which team measures best explain regular-season win %, and is efficiency in the passing game worth more than in the running game?");

  s = slide("CONTENT");
  s.addText("Passing efficiency tracks winning far more closely than rushing", { placeholder: "title" }); badge(s, "Q1");
  fig(s, "q1_scatter", 0.55, 1.45, 7.9, 4.4, "Scatterplots of win percentage against pass and rush offense EPA per play");
  caption(s, "Each point is a team-season (n = 352).", 0.55, 5.6, 7.9);
  bullets(s, [
    [{ text: "Unit: ", bold: true }, { text: "team-season, 32 teams × 11 seasons" }],
    [{ text: "Response: ", bold: true }, { text: "win % (ties = half a win)" }],
    [{ text: "10 predictors: ", bold: true }, { text: "pass/rush EPA per play on offense and defense, turnover margin, special-teams EPA, penalty yards, sack rates, 3rd-down rate" }],
    [{ text: "Validation: ", bold: true }, { text: "leave-one-season-out CV, so every prediction is for a season the model never saw" }],
  ], 8.8, 1.55, 4.1, 4.9, 15);

  s = slide("CONTENT");
  s.addText("Simple linear models predict unseen seasons best", { placeholder: "title" }); badge(s, "Q1");
  const q1m = [["Predict league avg.", 0.1907], ["Random forest", 0.0972], ["Boosting (xgboost)", 0.0916], ["GAM", 0.0857], ["Ridge", 0.0855], ["OLS (10 predictors)", 0.0852], ["Lasso", 0.0852], ["Points diff. only", 0.0834]];
  s.addChart(pres.charts.BAR, [{ name: "RMSE", labels: q1m.map((d) => d[0]), values: q1m.map((d) => d[1]) }], {
    x: 0.55, y: 1.45, w: 7.4, h: 5.3, barDir: "bar", chartColors: [H.navy], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.000",
    dataLabelFontSize: 11, dataLabelColor: H.ink, dataLabelFontFace: "+mn-lt", catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 12, valAxisLabelFontSize: 11,
    catAxisLabelColor: H.ink, valAxisLabelColor: H.mid, valGridLine: { color: "E3E7ED", size: 0.5 }, catGridLine: { style: "none" }, showLegend: false,
    showTitle: true, title: "Out-of-sample RMSE of win % (leave-one-season-out)", titleFontSize: 13, titleColor: H.ink, titleFontFace: "+mn-lt", valAxisMinVal: 0, valAxisMaxVal: 0.22 });
  stat(s, "R² = 0.80", "on held-out seasons with the 10 measures (league-average baseline: 0)", 8.4, 1.55, 4.4);
  stat(s, "±1.4 wins", "typical miss (RMSE 0.085 × 17 games)", 8.4, 3.05, 4.4, C.text2);
  bullets(s, ["Random forest and boosting do worse; GAM smooths are almost straight lines (edf ≈ 1)", "Lasso keeps all 10 predictors; PCR needs all 10 components"], 8.4, 4.6, 4.4, 2.0, 14);

  s = slide("CONTENT");
  s.addText("Pass offense and pass defense carry the most weight", { placeholder: "title" }); badge(s, "Q1");
  fig(s, "q1_std_coefs", 0.55, 1.45, 8.0, 5.3, "Bar chart of standardized OLS coefficients with 95% intervals");
  bullets(s, [
    [{ text: "+1 SD pass offense ", bold: true }, { text: "→ +8.7 pp win % (≈1.5 wins)" }],
    [{ text: "+1 SD pass defense ", bold: true }, { text: "→ +6.6 pp" }],
    [{ text: "Rushing: ", bold: true }, { text: "+2.0 (offense), +2.7 (defense)" }],
    [{ text: "Special teams and turnovers ", bold: true }, { text: "matter (≈3 pp each)" }],
    "3rd-down rate and sack rates add little once EPA is in the model",
  ], 8.9, 1.6, 4.0, 5.0, 15);

  s = slide("CONTENT");
  s.addText("Feedback check: much of passing's 2-to-1 edge is volume", { placeholder: "title" }); badge(s, "Q1");
  fig(s, "q1_ratio_specs", 0.55, 1.45, 7.6, 4.9, "Pass-to-rush coefficient ratios with bootstrap confidence intervals under six model specifications");
  caption(s, "Ratio of pass to rush coefficients, 2,000 bootstrap resamples; dashed line = equal value.", 0.55, 6.45, 7.6);
  stat(s, "2.2×", "per play: +0.10 EPA/play is worth 10.8 pp (pass) vs. 4.8 pp (rush)", 8.5, 1.5, 4.3);
  stat(s, "1.3×", "per game (EPA/play × plays): 95% CI 0.95–1.98, includes 1", 8.5, 3.0, 4.3, C.text2);
  s.addText([{ text: "Teams pass 38 times a game and run 24 (1.6×). ", options: { bold: true } }, { text: "2.2 ≈ 1.6 (volume) × 1.3 (value per point of EPA)." }],
    { x: 8.5, y: 4.6, w: 4.3, h: 1.4, fontSize: 15, color: C.text1, isTextBox: true, margin: 0, valign: "top" });

  s = slide("CONTENT");
  s.addText("Play counts mislead: winners run late to kill the clock", { placeholder: "title" }); badge(s, "Q1");
  s.addChart(pres.charts.BAR, [
    { name: "All plays", labels: ["Rush plays per game", "Pass plays per game"], values: [0.405, -0.168] },
    { name: "Neutral situations only", labels: ["Rush plays per game", "Pass plays per game"], values: [-0.074, 0.182] }], {
    x: 0.55, y: 1.5, w: 6.4, h: 4.9, barDir: "col", barGrouping: "clustered", chartColors: [H.orange, H.navy], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00",
    dataLabelFontSize: 12, dataLabelFontFace: "+mn-lt", catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 13, valAxisLabelFontSize: 11, catAxisLabelColor: H.ink, valAxisLabelColor: H.mid,
    valGridLine: { color: "E3E7ED", size: 0.5 }, catGridLine: { style: "none" }, showLegend: true, legendPos: "t", legendFontSize: 12, legendFontFace: "+mn-lt",
    showTitle: true, title: "Correlation with win %", titleFontSize: 13, titleColor: H.ink, titleFontFace: "+mn-lt", valAxisMinVal: -0.3, valAxisMaxVal: 0.5 });
  bullets(s, [
    [{ text: "Rush volume is partly a result of winning: ", bold: true }, { text: "r = +0.41 overall, but −0.07 in neutral game states (Q1–3, WP 20–80%)" }],
    [{ text: "So we rebuilt every measure from neutral plays only. ", bold: true }, { text: "Per game, the pass/rush ratio is 0.93 (offense) and 1.08 (defense): no edge for passing" }],
    [{ text: "No change over time: ", bold: true }, { text: "era interactions (2015–19 vs. 2020–25) are jointly insignificant (F = 0.33, p = 0.90)" }],
  ], 7.4, 1.6, 5.4, 4.9, 15);

  s = slide("CONTENT");
  s.addText("What persists: passing offense; what's mostly luck: turnovers", { placeholder: "title" }); badge(s, "Q1");
  fig(s, "q1_stability", 0.55, 1.45, 7.7, 4.8, "Bar chart of year-to-year correlation for each team measure");
  stat(s, "R² = 0.14", "predicting NEXT season's win % from this season's 10 measures (vs. 0.13 using this year's win % alone)", 8.6, 1.5, 4.2, C.text2, 34);
  bullets(s, ["Pass offense is the most stable measure (r = 0.41) and the only significant predictor of next season", "Turnover margin barely carries over (r = 0.17): it explains this year's wins but not next year's"], 8.6, 3.35, 4.2, 3.2, 15);

  // =================== Q2 ===================
  SEC = "Q2: Play calling"; section(SEC);
  divider("Q2", "How predictable is NFL play calling?", "How accurately can pre-snap information predict run vs. pass, and are less predictable offenses more efficient?");

  s = slide("CONTENT");
  s.addText("Pre-snap context predicts the call about 74% of the time", { placeholder: "title" }); badge(s, "Q2");
  const pct = (v) => (100 * v).toFixed(1) + "%";
  const rows = [["Always predict pass", 0.6025, 0.5, 0.6722], ["Logistic regression", 0.7297, 0.794, 0.5379], ["LDA", 0.7189, 0.7794, 0.5604], ["Classification tree (pruned)", 0.7342, 0.7923, 0.5364],
    ["nflfastR xpass (benchmark)", 0.7149, 0.7983, 0.5212], ["Boosting, no shotgun/no-huddle", 0.7126, 0.7927, 0.5278], ["Gradient boosting", 0.7386, 0.8153, 0.5084]];
  s.addTable([[hdr("Model (test: 2024–25, 66,148 plays)"), hdr("Accuracy"), hdr("AUC"), hdr("Log loss")]].concat(rows.map((r, i) => {
    const best = i === rows.length - 1; const o = best ? { bold: true, color: H.orange } : {};
    return [cell(r[0], o), cell(pct(r[1]), Object.assign({ align: "center" }, o)), cell(r[2].toFixed(3), Object.assign({ align: "center" }, o)), cell(r[3].toFixed(3), Object.assign({ align: "center" }, o))];
  })), { x: 0.55, y: 1.55, w: 7.9, colW: [4.1, 1.3, 1.2, 1.3], rowH: 0.52, border: { type: "solid", pt: 0.75, color: "D5DBE3" }, fontFace: "Calibri" });
  bullets(s, [
    [{ text: "Data: ", bold: true }, { text: "328,128 designed runs/passes, 2016–2025 (61% pass, scrambles and sacks counted as passes)" }],
    [{ text: "17 pre-snap features: ", bold: true }, { text: "down, distance, field position, clock, score, shotgun, no-huddle, timeouts, WP, spread, total, home, team's prior-season pass rate" }],
    [{ text: "Boosting tuned on 2022–23 ", bold: true }, { text: "(depth 7, learning rate 0.05, 180 trees), then tested once on 2024–25" }],
    [{ text: "Beats nflfastR's own xpass model ", bold: true }, { text: "on every metric" }],
  ], 8.85, 1.55, 4.0, 5.2, 14);

  s = slide("CONTENT");
  s.addText("Down and distance drive the call; 1st down is close to a coin flip", { placeholder: "title" }); badge(s, "Q2");
  fig(s, "q2_importance", 0.55, 1.45, 5.3, 4.6, "Permutation importance of each feature");
  fig(s, "q2_situation", 6.1, 1.6, 6.7, 3.9, "Pass rate and model accuracy by down and distance");
  bullets(s, ["Most important (permutation): down, yards to go, shotgun, win probability", "3rd/4th & 3+: 90% passes, model right 92% of the time", "1st down and 2nd & 3–6: ~50/50 calls, accuracy only 67%", "Probabilities are well calibrated (within ~4 pp in every decile)"], 6.3, 5.45, 6.5, 1.5, 14);

  s = slide("CONTENT");
  s.addText("Unpredictability doesn't pay once game script is removed", { placeholder: "title" }); badge(s, "Q2");
  fig(s, "q2_unpred_epa", 0.55, 1.45, 6.9, 4.4, "Scatterplot of team offensive EPA per play against play-call unpredictability");
  caption(s, "Unpredictability = average out-of-sample log loss (leave-one-season-out boosting), 320 team-seasons.", 0.55, 5.95, 6.9);
  s.addTable([[hdr("Regression of EPA/play on unpredictability"), hdr("Coef."), hdr("p")],
    [cell("(1) + pass rate over expected"), cell("0.50", { align: "center" }), cell("<0.001", { align: "center" })],
    [cell("(2) + opponent defense, season FE"), cell("0.45", { align: "center" }), cell("<0.001", { align: "center" })],
    [cell("(3) + last season's EPA/play"), cell("0.44", { align: "center" }), cell("<0.001", { align: "center" })],
    [cell("(4) Neutral situations only", { bold: true, color: H.orange }), cell("0.06", { align: "center", bold: true, color: H.orange }), cell("0.65", { align: "center", bold: true, color: H.orange })]],
    { x: 7.75, y: 1.55, w: 5.05, colW: [3.35, 0.85, 0.85], rowH: 0.5, border: { type: "solid", pt: 0.75, color: "D5DBE3" }, fontFace: "Calibri" });
  bullets(s, ["Even in (3), +1 SD of unpredictability ≈ +0.016 EPA/play: small", "In neutral game states the effect disappears, so the overall link likely reflects game script, not strategy"], 7.75, 4.35, 5.05, 2.3, 14);

  s = slide("CONTENT");
  s.addText("Three play-calling styles; pass-leaning teams are more efficient", { placeholder: "title" }); badge(s, "Q2");
  fig(s, "q2_clusters", 0.55, 1.45, 6.3, 4.4, "Team-seasons on first two principal components colored by k-means cluster");
  caption(s, "k-means on 8 neutral-situation tendencies (pass rate by down & distance, shotgun, no-huddle, pass rate over expected).", 0.55, 5.95, 6.3);
  const cl = [["Pass-first", "150 team-seasons", "Passes more than expected (+2.6 pp) on every down", "+0.039", H.navy],
    ["Tempo / shotgun", "26 team-seasons", "85% shotgun, 24% no-huddle, yet passes less than expected", "+0.035", H.green],
    ["Run-leaning", "144 team-seasons", "Below-average pass rates, especially on 2nd & long", "−0.009", H.orange]];
  cl.forEach((c, i) => {
    const y = 1.5 + i * 1.62; card(s, 7.15, y, 5.65, 1.45, "cluster_card_" + i);
    s.addText(c[0], { x: 7.35, y: y + 0.12, w: 3.6, h: 0.4, fontSize: 17, bold: true, color: c[4], isTextBox: true, margin: 0, fontFace: "Cambria" });
    s.addText(c[1] + " · " + c[2], { x: 7.35, y: y + 0.55, w: 3.7, h: 0.8, fontSize: 13, color: C.text1, isTextBox: true, margin: 0, valign: "top" });
    s.addText(c[3], { x: 11.0, y: y + 0.15, w: 1.65, h: 0.65, fontSize: 26, bold: true, color: c[4], isTextBox: true, margin: 0, align: "right", fontFace: "Cambria" });
    s.addText("EPA/play", { x: 11.0, y: y + 0.8, w: 1.65, h: 0.3, fontSize: 11, color: H.mid, isTextBox: true, margin: 0, align: "right" });
  });
  s.addText("Efficiency differs by cluster (ANOVA F = 12.9, p < 0.001), but clusters are weak (silhouette 0.18).", { x: 7.15, y: 6.4, w: 5.65, h: 0.5, fontSize: 12, italic: true, color: H.mid, isTextBox: true, margin: 0 });

  // =================== Q3 ===================
  SEC = "Q3: Fourth downs"; section(SEC);
  divider("Q3", "How good are fourth-down decisions?", "How often do teams' choices differ from the option a win-probability model rates best, what does that cost, and has the gap narrowed?");

  s = slide("CONTENT");
  s.addText("We value each option by the win probability it leads to", { placeholder: "title" }); badge(s, "Q3");
  const opt = [["GO FOR IT", "p × WP(1st down past the marker) + (1 − p) × WP(opponent ball here)", "p from logistic model: log(yards to go), field position, offense & defense quality", H.navy],
    ["PUNT", "WP(opponent ball at expected landing spot)", "Landing spot from a GAM of where opponents start after punts", H.orange],
    ["FIELD GOAL", "q × WP(+3, opponent receives kickoff) + (1 − q) × WP(opponent ball at kick spot)", "q from a GAM of make rate on distance, with year and wind", H.green]];
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.55, y: 2.9, w: 2.4, h: 1.5, rectRadius: 0.1, fill: { color: C.text2 }, line: { type: "none" }, objectName: "decision_box" });
  s.addText("4th down\n15,890 neutral decisions", { x: 0.55, y: 2.9, w: 2.4, h: 1.5, fontSize: 15, bold: true, color: C.background1, align: "center", valign: "middle", isTextBox: true, margin: 0.05 });
  opt.forEach((o, i) => {
    const y = 1.5 + i * 1.75;
    const ty = y + 0.75, up = ty < 3.65;
    s.addShape(pres.shapes.LINE, { x: 2.95, y: up ? ty : 3.65, w: 0.7, h: Math.max(Math.abs(ty - 3.65), 0.01), line: { color: H.grey, width: 1.5, endArrowType: "triangle" }, flipV: up, objectName: "arrow_" + i });
    card(s, 3.75, y, 9.05, 1.5, "option_card_" + i);
    s.addText(o[0], { x: 3.95, y: y + 0.12, w: 2.2, h: 0.4, fontSize: 16, bold: true, color: o[3], isTextBox: true, margin: 0, fontFace: "Cambria" });
    s.addText(o[1], { x: 3.95, y: y + 0.52, w: 8.7, h: 0.4, fontSize: 15, color: C.text1, isTextBox: true, margin: 0, bold: true });
    s.addText(o[2], { x: 3.95, y: y + 0.95, w: 8.7, h: 0.4, fontSize: 13, color: H.mid, isTextBox: true, margin: 0 });
  });
  s.addText("WP of each resulting state from nflfastR's spread-adjusted WP model. Neutral = quarters 1–3, WP 20–80%, ≤ 10 yards to go.", { x: 0.55, y: 6.55, w: 12.2, h: 0.35, fontSize: 12, italic: true, color: H.mid, isTextBox: true, margin: 0 });

  s = slide("CONTENT");
  s.addText("Checking the model: calibrated, and close to nfl4th", { placeholder: "title" }); badge(s, "Q3");
  s.addTable([[hdr("Conversion model (10-fold CV, 6,933 tries)"), hdr("Log loss"), hdr("AUC")],
    [cell("Overall rate only"), cell("0.690", { align: "center" }), cell("0.500", { align: "center" })],
    [cell("Logistic: distance + field position (proposal)"), cell("0.652", { align: "center" }), cell("0.653", { align: "center" })],
    [cell("GAM: smooth distance + field position"), cell("0.652", { align: "center" }), cell("0.651", { align: "center" })],
    [cell("Classification tree"), cell("0.660", { align: "center" }), cell("0.623", { align: "center" })],
    [cell("Gradient boosting"), cell("0.650", { align: "center" }), cell("0.658", { align: "center" })],
    [cell("Logistic + team quality + weather", { bold: true, color: H.orange }), cell("0.648", { align: "center", bold: true, color: H.orange }), cell("0.662", { align: "center", bold: true, color: H.orange })]],
    { x: 0.55, y: 1.55, w: 6.6, colW: [4.4, 1.1, 1.1], rowH: 0.5, border: { type: "solid", pt: 0.75, color: "D5DBE3" }, fontFace: "Calibri" });
  bullets(s, ["Chosen model is within 3.3 pp of observed rates in all 8 calibration groups", "Better offenses and weaker defenses raise conversion odds; dome and wind do not"], 0.55, 5.3, 6.6, 1.5, 14);
  fig(s, "q3_nfl4th_benchmark", 7.5, 1.45, 5.3, 4.5, "Scatterplot comparing our model's go-for-it win probability gain with nfl4th's");
  s.addText([{ text: "Same go/no-go call as nfl4th on 75% of plays", options: { bold: true } }, { text: " (81% where nfl4th is confident). Both say go on about half of neutral 4th downs (51% vs. 53%)." }],
    { x: 7.5, y: 6.0, w: 5.3, h: 0.9, fontSize: 13, color: C.text1, isTextBox: true, margin: 0, valign: "top" });

  s = slide("CONTENT");
  s.addText("Going for it pays on short yardage, but teams rarely go", { placeholder: "title" }); badge(s, "Q3");
  fig(s, "q3_heatmap", 0.55, 1.4, 8.6, 5.2, "Heatmap of win probability gain from going for it by yards to go and field position, labeled with actual go rates");
  bullets(s, ["Blue = model favors going; labels = how often teams actually went", "4th & 1–2 between the 30s: model says go, teams often punt", "Teams disagree with the model in 43% of neutral spots; each disagreement costs 1.7 pp of WP on average", "Typical miss: punting on 4th & 4 near midfield"], 9.45, 1.55, 3.4, 5.2, 14);

  s = slide("CONTENT");
  s.addText("Teams now follow clear go calls 3× as often as in 2015", { placeholder: "title" }); badge(s, "Q3");
  fig(s, "q3_go_trend", 0.55, 1.45, 7.8, 4.8, "Line chart of actual go rate, model go rate, and go rate when the model clearly says go, by season");
  stat(s, "13% → 37%", "went for it when the bootstrap-robust model clearly said go (2015 → 2025), +2.3 pp per season, p < 0.001", 8.7, 1.5, 4.1, C.accent1, 34);
  stat(s, "2.4 → 1.9", "WP points given up per team-game by non-model choices (2015 → 2025)", 8.7, 3.25, 4.1, C.text2, 34);
  s.addText("86% of neutral calls are clear (90% bootstrap interval excludes zero); the rest are toss-ups.", { x: 8.7, y: 5.0, w: 4.1, h: 1.0, fontSize: 14, color: C.text1, isTextBox: true, margin: 0 });

  s = slide("CONTENT");
  s.addText("What drives the decision: distance, field position, and the coach", { placeholder: "title" }); badge(s, "Q3");
  const coaches = [["J. Harbaugh", 0.115], ["P. Carroll", 0.191], ["League average", 0.328], ["K. Stefanski", 0.423], ["D. Campbell", 0.513]];
  s.addChart(pres.charts.BAR, [{ name: "Go rate", labels: coaches.map((c) => c[0]), values: coaches.map((c) => c[1]) }], {
    x: 0.55, y: 1.5, w: 6.3, h: 4.6, barDir: "bar", chartColors: [H.navy], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0%", dataLabelFontSize: 12, dataLabelFontFace: "+mn-lt",
    catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, catAxisLabelColor: H.ink, valAxisLabelColor: H.mid, valAxisLabelFormatCode: "0%",
    valGridLine: { color: "E3E7ED", size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, valAxisMinVal: 0, valAxisMaxVal: 0.6,
    showTitle: true, title: "Went for it when model clearly said go, 2021–25 (≥ 50 chances)", titleFontSize: 13, titleColor: H.ink, titleFontFace: "+mn-lt" });
  bullets(s, [
    [{ text: "Logistic model of the choice: ", bold: true }, { text: "yards to go, field position, score, and team offense quality all matter" }],
    [{ text: "Teams do respond to the stakes: ", bold: true }, { text: "each +1 pp of model gain raises the odds of going ~13%, and more so each year (interaction p < 0.001)" }],
    [{ text: "Team identity matters ", bold: true }, { text: "beyond the situation: adding team effects improves fit (χ² = 166 on 31 df)" }],
    [{ text: "A tree puts 55% of importance on yards to go ", bold: true }, { text: "and only 6% on the model's gain: rules of thumb still dominate" }],
  ], 7.2, 1.55, 5.6, 5.2, 14);

  // =================== CONCLUSION ===================
  SEC = "Conclusion"; section(SEC);
  s = slide("DARK_TITLE_TOP");
  s.addText("Conclusions", { placeholder: "title" });
  const concl = [["Q1", "What wins", "Ten measures explain 80% of win % out of sample. Passing matters most, but per point of EPA the edge over rushing is mostly volume (1.3× per game, CI includes 1)."],
    ["Q2", "Play calling", "Pre-snap context predicts run vs. pass 74% of the time (AUC 0.82). Unpredictable offenses aren't clearly better once game script is removed."],
    ["Q3", "Fourth downs", "A WP model (matching nfl4th 75% of the time) says go on ~half of neutral 4th downs. Teams follow clear go calls 37% of the time, up from 13%."]];
  concl.forEach((c, i) => {
    const x = 0.8 + i * 4.05;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.75, w: 3.75, h: 4.6, rectRadius: 0.1, fill: { color: "2B4C75" }, line: { type: "none" }, objectName: "concl_card_" + i });
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: 2.05, w: 0.8, h: 0.8, fill: { color: C.accent1 }, line: { type: "none" } });
    s.addText(c[0], { x: x + 0.3, y: 2.05, w: 0.8, h: 0.8, fontSize: 18, bold: true, color: C.background1, align: "center", valign: "middle", isTextBox: true, margin: 0, fontFace: "Cambria" });
    s.addText(c[1], { x: x + 1.25, y: 2.15, w: 2.3, h: 0.6, fontSize: 20, bold: true, color: C.background1, isTextBox: true, margin: 0, fontFace: "Cambria", valign: "middle" });
    s.addText(c[2], { x: x + 0.3, y: 3.1, w: 3.2, h: 3.0, fontSize: 15, color: "E6ECF5", isTextBox: true, margin: 0, valign: "top" });
  });
  s.addText("Theme: the league is getting more efficient, but the biggest levers are still left on the table.", { x: 0.8, y: 6.6, w: 11.8, h: 0.5, fontSize: 16, italic: true, color: "CADCFC", isTextBox: true, margin: 0 });

  s = slide("CONTENT");
  s.addText("Limitations and future work", { placeholder: "title" });
  const lim = [[icData, "Model-based inputs", "EPA and WP are nflfastR model outputs; win % and EPA come from the same games, so Q1 is association, not causation."],
    [icShuffle, "Missing context", "No personnel, formation, or defensive alignment in Q2; no player-level data (QB, kicker) in any question."],
    [icFlag, "Selection in 4th-down data", "Conversion rates come from teams that chose to go; our go recommendations depend on yards gained (44% go if success only reaches the marker)."],
    [icTrophy, "Next steps", "Player-tracking features for Q2; causal designs (coach changes) for Q3; a joint model linking play-calling style to team win %."]];
  lim.forEach((l, i) => {
    const x = 0.55 + (i % 2) * 6.2, y = 1.55 + Math.floor(i / 2) * 2.6;
    card(s, x, y, 5.95, 2.35, "lim_card_" + i);
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 0.3, w: 0.75, h: 0.75, fill: { color: i === 3 ? C.accent1 : C.text2 }, line: { type: "none" } });
    s.addImage({ data: l[0], x: x + 0.49, y: y + 0.49, w: 0.37, h: 0.37, altText: l[1] + " icon" });
    s.addText(l[1], { x: x + 1.25, y: y + 0.33, w: 4.5, h: 0.6, fontSize: 18, bold: true, color: C.text2, isTextBox: true, margin: 0, fontFace: "Cambria", valign: "middle" });
    s.addText(l[2], { x: x + 1.25, y: y + 1.0, w: 4.5, h: 1.25, fontSize: 14, color: C.text1, isTextBox: true, margin: 0, valign: "top" });
  });

  s = slide("TITLE_DARK");
  s.addText("Thank you — questions?", { placeholder: "title" });
  s.addText("Data: nflverse play-by-play (nflfastR) · Benchmark: nfl4th · Romer (2006), JPE", { placeholder: "body" });
  s.addText("A four-person team project for SDS 326E", { x: 0.8, y: 5.3, w: 11.5, h: 1.3, fontSize: 14, color: C.background1, isTextBox: true, margin: 0 });
  s.addShape(pres.shapes.OVAL, { x: 9.9, y: 1.7, w: 2.6, h: 2.6, fill: { color: "2B4C75" }, line: { type: "none" } });
  s.addImage({ data: icHelmet, x: 10.45, y: 2.25, w: 1.5, h: 1.5, altText: "Football helmet icon" });

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})();
