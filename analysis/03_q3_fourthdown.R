# Question 3: How good are fourth-down decisions? EP framework (proposal) rebuilt with win probability,
# better conversion models, bootstrap uncertainty, nfl4th benchmark, and a model of the decision itself.
source("00_common.R")
suppressPackageStartupMessages({library(mgcv); library(xgboost); library(rpart); library(nflfastR)})
pbp <- load_pbp_local() %>% filter(season_type == "REG") %>% arrange(game_id, play_id)
## opening-kickoff receiver -> receive_2h_ko (needed by nflfastR WP model)
first_rec <- pbp %>% filter(play_type == "kickoff", qtr == 1, !is.na(posteam)) %>% group_by(game_id) %>% slice(1) %>% ungroup() %>% select(game_id, open_rec = posteam)
pbp <- pbp %>% left_join(first_rec, by = "game_id")
## next scrimmage play (for punt landing spots and post-score drive starts)
scr <- pbp %>% filter(!is.na(down), !is.na(yardline_100), !is.na(posteam)) %>% group_by(game_id) %>%
  mutate(next_pos = lead(posteam), next_yl = lead(yardline_100), next_qtr = lead(qtr)) %>% ungroup()
fd <- scr %>% filter(down == 4, play_type %in% c("pass", "run", "punt", "field_goal"), qb_kneel == 0, qb_spike == 0) %>%
  mutate(choice = case_when(play_type == "punt" ~ "punt", play_type == "field_goal" ~ "fg", TRUE ~ "go"),
         converted = as.integer(fourth_down_converted == 1 | (choice == "go" & yards_gained >= ydstogo)),
         neutral = qtr <= 3 & wp >= .2 & wp <= .8 & ydstogo <= 10)
sink("output/q3_results.txt")
cat("4th-down decisions:", nrow(fd), "\n"); print(table(fd$choice)); cat("Neutral:", sum(fd$neutral), "\n")
gr <- fd %>% group_by(season) %>% summarise(go_all = mean(choice == "go"), go_neutral = mean(choice[neutral] == "go"), .groups = "drop"); print(gr, digits = 3)
sh <- fd %>% filter(ydstogo <= 2, yardline_100 >= 35, yardline_100 <= 70) %>% group_by(season) %>% summarise(go = mean(choice == "go"), n = n()); cat("4th & 1-2 between own 30 and opp 35:\n"); print(sh, digits = 3)

## ---- team quality covariates (season-level) ----
sc <- scrimmage(pbp) %>% filter(pass == 1 | rush == 1)
offq <- sc %>% group_by(season, posteam) %>% summarise(off_q = mean(epa), .groups = "drop")
defq <- sc %>% group_by(season, defteam) %>% summarise(def_q = mean(epa), .groups = "drop")   # EPA/play allowed (higher = worse defense)
fd <- fd %>% left_join(offq, by = c("season", "posteam")) %>% left_join(defq, by = c("season", "defteam")) %>%
  mutate(dome = as.integer(roof %in% c("dome", "closed")), wind0 = ifelse(is.na(wind), 0, wind))

## ---- conversion probability: compare models by 10-fold CV ----
go <- fd %>% filter(choice == "go", ydstogo <= 15)
cat("\nGo attempts (ydstogo<=15):", nrow(go), " conversion rate:", round(mean(go$converted), 3), "\n")
print(go %>% mutate(b = cut(ydstogo, c(0, 1, 2, 3, 5, 10, 15))) %>% group_by(b) %>% summarise(n = n(), conv = mean(converted)), digits = 3)
fold <- sample(rep(1:10, length.out = nrow(go)))
llf <- function(y, p) { p <- pmin(pmax(p, 1e-6), 1 - 1e-6); -mean(y * log(p) + (1 - y) * log(1 - p)) }
cvp <- function(fitpred) { p <- rep(NA, nrow(go)); for (k in 1:10) p[fold == k] <- fitpred(go[fold != k, ], go[fold == k, ]); p }
xf <- c("ydstogo", "yardline_100", "off_q", "def_q", "dome", "wind0", "season")
conv_models <- list(
  `Logistic: log(yds) + yardline (proposal)` = cvp(function(a, b) predict(glm(converted ~ log(ydstogo) + yardline_100, binomial, a), b, type = "response")),
  `GAM: s(yds) + s(yardline)` = cvp(function(a, b) predict(gam(converted ~ s(ydstogo, k = 6) + s(yardline_100), family = binomial, data = a), b, type = "response")),
  `Logistic + team quality + weather` = cvp(function(a, b) predict(glm(converted ~ log(ydstogo) + yardline_100 + off_q + def_q + dome + wind0, binomial, a), b, type = "response")),
  `Classification tree (pruned)` = cvp(function(a, b) { t <- rpart(factor(converted) ~ ., a[, c("converted", xf)], method = "class", cp = .001); t <- prune(t, cp = t$cptable[which.min(t$cptable[, "xerror"]), "CP"]); predict(t, b)[, 2] }),
  `Gradient boosting (xgboost)` = cvp(function(a, b) { m <- xgb.train(params = list(objective = "binary:logistic", max_depth = 2, eta = .03, subsample = .8, nthread = 8), data = xgb.DMatrix(as.matrix(a[, xf]), label = a$converted), nrounds = 300, verbose = 0); predict(m, as.matrix(b[, xf])) }))
conv_perf <- data.frame(Model = names(conv_models), LogLoss = sapply(conv_models, function(p) llf(go$converted, p)), Brier = sapply(conv_models, function(p) mean((p - go$converted)^2)),
  AUC = sapply(conv_models, function(p) as.numeric(pROC::auc(pROC::roc(go$converted, p, quiet = TRUE)))), row.names = NULL)
conv_perf <- rbind(data.frame(Model = "Overall conversion rate", LogLoss = llf(go$converted, rep(mean(go$converted), nrow(go))), Brier = var(go$converted), AUC = .5), conv_perf)
cat("\nConversion model CV comparison:\n"); print(conv_perf, digits = 4); write.csv(conv_perf, "output/q3_conv_models.csv", row.names = FALSE)
conv_fit <- glm(converted ~ log(ydstogo) + yardline_100 + off_q + def_q + dome + wind0, binomial, go); print(summary(conv_fit)$coef, digits = 3)
calg <- go %>% mutate(p = conv_models[[3]], g = cut(p, quantile(p, 0:8 / 8), include.lowest = TRUE)) %>% group_by(g) %>% summarise(pred = mean(p), obs = mean(converted), n = n())
cat("Calibration (8 groups, CV preds):\n"); print(calg, digits = 3); cat("Max abs gap:", round(max(abs(calg$pred - calg$obs)), 3), "\n")
## ---- field goal make probability ----
fgd <- fd %>% filter(choice == "fg") %>% mutate(made = as.integer(field_goal_result == "made"), yr = season - 2015)
fg_fit <- gam(made ~ s(yardline_100) + yr + dome + wind0, family = binomial, data = fgd); cat("\nFG model:\n"); print(summary(fg_fit)$p.table)
## ---- punt landing spot (receiving team's yardline_100 on next snap) and post-score drive start by season ----
pu <- fd %>% filter(choice == "punt", next_pos != posteam, next_qtr == qtr | (qtr %in% c(1, 3) & next_qtr == qtr + 1))
punt_fit <- gam(next_yl ~ s(yardline_100), data = pu); cat("\nPunt model: R2", round(summary(punt_fit)$r.sq, 3), "\n")
ko <- fd %>% filter(choice == "fg", field_goal_result == "made", next_pos != posteam) %>% group_by(season) %>% summarise(ko_yl = mean(next_yl), .groups = "drop")
cat("Average drive start (yardline_100) after a kickoff, by season:\n"); print(ko, digits = 3)
extra <- go %>% filter(converted == 1, yardline_100 > ydstogo) %>% mutate(ex = pmin(yards_gained, yardline_100) - ydstogo) %>% group_by(y = pmin(ydstogo, 10)) %>% summarise(extra = median(ex), .groups = "drop")
cat("Median yards beyond the marker on successful conversions:\n"); print(extra)

## ---- build counterfactual states and value them with nflfastR's EP and WP models ----
nd <- fd %>% filter(ydstogo <= 10) %>% left_join(ko, by = "season") %>% left_join(extra %>% rename(ydstogo = y), by = "ydstogo") %>%
  mutate(extra = ifelse(is.na(extra), 0, extra), rid = row_number())
base_cols <- function(x) x %>% transmute(rid, season, home_team, roof, spread_line, posteam, open_rec, qtr,
  game_seconds_remaining, half_seconds_remaining, posteam_timeouts_remaining, defteam_timeouts_remaining, score_differential, yardline_100, ydstogo, down)
mk <- function(x, dt, flip, yl, ytg, add) {  # build a state after the decision
  s <- base_cols(x) %>% mutate(game_seconds_remaining = pmax(game_seconds_remaining - dt, 1), half_seconds_remaining = pmax(half_seconds_remaining - dt, 1),
    score_differential = score_differential + add, yardline_100 = yl, ydstogo = ytg, down = 1)
  if (flip) s <- s %>% mutate(posteam = ifelse(posteam == home_team, x$away_team, home_team), score_differential = -score_differential,
    tmp = posteam_timeouts_remaining, posteam_timeouts_remaining = defteam_timeouts_remaining, defteam_timeouts_remaining = tmp) %>% select(-tmp)
  s %>% mutate(receive_2h_ko = as.integer(qtr <= 2 & posteam != open_rec), ydstogo = pmin(ydstogo, yardline_100))
}
td <- nd$ydstogo >= nd$yardline_100
succ_yl <- pmax(nd$yardline_100 - nd$ydstogo - nd$extra, 1)
S <- list(
  succ = mk(nd, 6, FALSE, succ_yl, pmin(10, succ_yl), 0),
  succ_td = mk(nd, 6, TRUE, nd$ko_yl, 10, 7),               # TD + XP, then opponent receives the kickoff
  fail = mk(nd, 6, TRUE, 100 - nd$yardline_100, 10, 0),
  punt = mk(nd, 9, TRUE, pmin(pmax(predict(punt_fit, nd), 1), 99), 10, 0),
  fg_make = mk(nd, 5, TRUE, nd$ko_yl, 10, 3),
  fg_miss = mk(nd, 5, TRUE, pmin(80, 100 - (nd$yardline_100 + 8)), 10, 0))
# EP of a first-down state: GAM fitted to nflverse's own EP values on 1st-and-10 / 1st-and-goal snaps
# (recomputing EP with calculate_expected_points() under our package versions was biased by ~+0.3; WP recomputation matched exactly)
ep1 <- pbp %>% filter(down == 1, (ydstogo == 10 | goal_to_go == 1), !is.na(ep), qtr %in% 1:4, half_seconds_remaining > 120)
ep_gam <- gam(ep ~ s(yardline_100, k = 20) + s(half_seconds_remaining, k = 6) + goal_to_go, data = ep1)
cat("\nFirst-down EP GAM: R2", round(summary(ep_gam)$r.sq, 3), "; EP at own 25 / midfield / opp 30:", round(predict(ep_gam, data.frame(yardline_100 = c(75, 50, 30), half_seconds_remaining = 900, goal_to_go = 0)), 2), "\n")
val <- lapply(S, function(s) { s$ydstogo <- pmax(s$ydstogo, 1)
  w <- calculate_win_probability(s); data.frame(ep = predict(ep_gam, s %>% mutate(goal_to_go = as.integer(ydstogo >= yardline_100))), wp = w$vegas_wp) })
# convert to the deciding team's perspective; flipped states are the opponent's
own <- function(nm, v) if (nm %in% c("succ")) v else data.frame(ep = -v$ep, wp = 1 - v$wp)
V <- mapply(own, names(val), val, SIMPLIFY = FALSE)
V$succ_td$ep <- 7 + V$succ_td$ep; V$fg_make$ep <- 3 + V$fg_make$ep   # add the points scored; WP already reflects score
V$succ_any <- data.frame(ep = ifelse(td, V$succ_td$ep, V$succ$ep), wp = ifelse(td, V$succ_td$wp, V$succ$wp))
saveRDS(list(nd = nd, V = V), "output/q3_states.rds")
value_options <- function(pc, pm) {
  fg_ok <- nd$yardline_100 <= 47; punt_ok <- nd$yardline_100 >= 30
  data.frame(go_ep = pc * V$succ_any$ep + (1 - pc) * V$fail$ep, go_wp = pc * V$succ_any$wp + (1 - pc) * V$fail$wp,
    punt_ep = ifelse(punt_ok, V$punt$ep, NA), punt_wp = ifelse(punt_ok, V$punt$wp, NA),
    fg_ep = ifelse(fg_ok, pm * V$fg_make$ep + (1 - pm) * V$fg_miss$ep, NA), fg_wp = ifelse(fg_ok, pm * V$fg_make$wp + (1 - pm) * V$fg_miss$wp, NA))
}
pc <- predict(conv_fit, nd, type = "response"); pm <- predict(fg_fit, nd %>% mutate(yr = season - 2015), type = "response")
ov <- value_options(pc, pm)
best <- function(a, b, c) { m <- cbind(go = a, punt = b, fg = c); m[is.na(m)] <- -Inf; colnames(m)[max.col(m, "first")] }
nd <- bind_cols(nd, ov) %>% mutate(p_conv = pc, p_make = pm,
  rec_ep = best(go_ep, punt_ep, fg_ep), rec_wp = best(go_wp, punt_wp, fg_wp),
  best_alt_wp = pmax(ifelse(is.na(punt_wp), -Inf, punt_wp), ifelse(is.na(fg_wp), -Inf, fg_wp)),
  go_gain_wp = 100 * (go_wp - best_alt_wp),
  chosen_wp = case_when(choice == "go" ~ go_wp, choice == "punt" ~ punt_wp, TRUE ~ fg_wp), chosen_ep = case_when(choice == "go" ~ go_ep, choice == "punt" ~ punt_ep, TRUE ~ fg_ep),
  best_wp = pmax(go_wp, best_alt_wp), best_ep = pmax(go_ep, ifelse(is.na(punt_ep), -Inf, punt_ep), ifelse(is.na(fg_ep), -Inf, fg_ep)),
  wp_lost = 100 * (best_wp - chosen_wp), ep_lost = best_ep - chosen_ep)
nn <- nd %>% filter(neutral, !is.na(chosen_wp))
cat("\nNeutral plays valued:", nrow(nn), "\n")
cat("EP model: agreement", round(mean(nn$rec_ep == nn$choice), 3), " model go%", round(mean(nn$rec_ep == "go"), 3), " actual go%", round(mean(nn$choice == "go"), 3), "\n")
cat("WP model: agreement", round(mean(nn$rec_wp == nn$choice), 3), " model go%", round(mean(nn$rec_wp == "go"), 3), "\n")
cat("EP vs WP recommendations agree:", round(mean(nn$rec_ep == nn$rec_wp), 3), "\n"); print(table(EP = nn$rec_ep, WP = nn$rec_wp))
cat("Actual vs WP rec:\n"); print(table(actual = nn$choice, model_wp = nn$rec_wp))
cat("Mean WP lost when disagreeing (pp):", round(mean(nn$wp_lost[nn$rec_wp != nn$choice]), 3), " median", round(median(nn$wp_lost[nn$rec_wp != nn$choice]), 3), "\n")
cat("Mean EP lost when disagreeing:", round(mean(nn$ep_lost[nn$rec_ep != nn$choice]), 3), "\n")
cat("Typical disagreement (punt/fg when model says go): ydstogo median", median(nn$ydstogo[nn$rec_wp == "go" & nn$choice != "go"]), " yardline median", median(nn$yardline_100[nn$rec_wp == "go" & nn$choice != "go"]), "\n")

## ---- bootstrap uncertainty: refit conversion + FG models B times ----
B <- 300; gain_b <- matrix(NA, nrow(nd), B); rec_b <- matrix(NA, nrow(nd), B)
for (b in 1:B) { gb <- go[sample(nrow(go), replace = TRUE), ]; fb <- fgd[sample(nrow(fgd), replace = TRUE), ]
  cb <- glm(converted ~ log(ydstogo) + yardline_100 + off_q + def_q + dome + wind0, binomial, gb)
  mb <- glm(made ~ poly(yardline_100, 3) + yr + dome + wind0, binomial, fb)
  o <- value_options(predict(cb, nd, type = "response"), predict(mb, nd %>% mutate(yr = season - 2015), type = "response"))
  alt <- pmax(ifelse(is.na(o$punt_wp), -Inf, o$punt_wp), ifelse(is.na(o$fg_wp), -Inf, o$fg_wp))
  gain_b[, b] <- 100 * (o$go_wp - alt); rec_b[, b] <- best(o$go_wp, o$punt_wp, o$fg_wp) == nd$rec_wp }
nd$gain_lo <- apply(gain_b, 1, quantile, .05); nd$gain_hi <- apply(gain_b, 1, quantile, .95); nd$rec_stability <- rowMeans(rec_b)
nd <- nd %>% mutate(clear = (gain_lo > 0 & rec_wp == "go") | (gain_hi < 0 & rec_wp != "go"))
nn <- nd %>% filter(neutral, !is.na(chosen_wp))
cat("\nBootstrap: share of neutral decisions with a clear recommendation (90% interval excludes 0):", round(mean(nn$clear), 3), "\n")
cat("Agreement on clear decisions:", round(mean(nn$rec_wp[nn$clear] == nn$choice[nn$clear]), 3), " on toss-ups:", round(mean(nn$rec_wp[!nn$clear] == nn$choice[!nn$clear]), 3), "\n")
cat("Clear-go situations: n", sum(nn$clear & nn$rec_wp == "go"), " teams went for it", round(mean(nn$choice[nn$clear & nn$rec_wp == "go"] == "go"), 3), "\n")
cat("Model go% counting only clear go calls:", round(mean(nn$clear & nn$rec_wp == "go"), 3), "\n")

## ---- by-season table ----
games_n <- pbp %>% distinct(season, game_id) %>% count(season, name = "games")
bys <- nn %>% group_by(season) %>% summarise(n = n(), actual_go = mean(choice == "go"), ep_go = mean(rec_ep == "go"), wp_go = mean(rec_wp == "go"), clear_go = mean(clear & rec_wp == "go"),
  agree_ep = mean(rec_ep == choice), agree_wp = mean(rec_wp == choice), agree_clear = mean(rec_wp[clear] == choice[clear]),
  go_when_clear_go = mean(choice[clear & rec_wp == "go"] == "go"), wp_lost_tot = sum(wp_lost), ep_lost_tot = sum(ep_lost), .groups = "drop") %>%
  left_join(games_n, by = "season") %>% mutate(wp_lost_per_teamgame = wp_lost_tot / (2 * games), ep_lost_per_teamgame = ep_lost_tot / (2 * games))
cat("\nBy season:\n"); print(as.data.frame(bys), digits = 3); write.csv(bys, "output/q3_by_season.csv", row.names = FALSE)
tr <- lm(go_when_clear_go ~ season, bys); cat("Trend in go-rate when model clearly says go: +", round(100 * coef(tr)[2], 2), "pp/season, p =", signif(summary(tr)$coef[2, 4], 3), "\n")

## ---- benchmark against nfl4th ----
n4 <- readRDS("data/nfl4th_go_boost.rds") %>% as.data.frame() %>% select(game_id, play_id, nfl4_go_boost = go_boost, nfl4_lo = go_boost_lo, nfl4_hi = go_boost_hi)
bm <- nn %>% left_join(n4, by = c("game_id", "play_id")) %>% filter(!is.na(nfl4_go_boost))
cat("\nnfl4th matched plays:", nrow(bm), "\n")
cat("Correlation of go-gain (ours vs nfl4th):", round(cor(bm$go_gain_wp, bm$nfl4_go_boost), 3), "\n")
cat("Same go/don't-go call:", round(mean((bm$go_gain_wp > 0) == (bm$nfl4_go_boost > 0)), 3), "\n")
cat("nfl4th says go:", round(mean(bm$nfl4_go_boost > 0), 3), " ours:", round(mean(bm$go_gain_wp > 0), 3), "\n")
cat("Agreement with actual choice (go vs not): ours", round(mean((bm$go_gain_wp > 0) == (bm$choice == "go")), 3), " nfl4th", round(mean((bm$nfl4_go_boost > 0) == (bm$choice == "go")), 3), "\n")
cat("Among nfl4th 'clear' calls (interval excludes 0), same call as ours:", round(with(bm %>% filter(nfl4_lo > 0 | nfl4_hi < 0), mean((go_gain_wp > 0) == (nfl4_go_boost > 0))), 3), "\n")
cat("Mean difference ours - nfl4th (pp):", round(mean(bm$go_gain_wp - bm$nfl4_go_boost), 3), "\n")
p <- ggplot(bm, aes(nfl4_go_boost, go_gain_wp)) + geom_hline(yintercept = 0, colour = "grey60") + geom_vline(xintercept = 0, colour = "grey60") +
  geom_point(alpha = .12, size = .8, colour = PASS_COL) + geom_abline(linetype = "dashed", colour = RUSH_COL) + coord_cartesian(xlim = c(-15, 15), ylim = c(-15, 15)) +
  labs(x = "nfl4th: WP gain from going for it (pp)", y = "Our model: WP gain from going for it (pp)", title = sprintf("Our rebuilt model tracks nfl4th closely (r = %.2f)", cor(bm$go_gain_wp, bm$nfl4_go_boost))) + theme_proj(12)
save_fig(p, "q3_nfl4th_benchmark", 6.5, 5.5)

## ---- figures ----
gl <- bys %>% select(season, `Actual go rate` = actual_go, `EP model says go` = ep_go, `WP model says go` = wp_go, `WP model: clear go` = clear_go) %>% pivot_longer(-season)
p <- ggplot(gl, aes(season, value, colour = name, linetype = name)) + geom_line(linewidth = 1.1) + geom_point() +
  scale_colour_manual(values = c(RUSH_COL, GREY, PASS_COL, PASS_COL), name = NULL) + scale_linetype_manual(values = c("solid", "dashed", "solid", "dotted"), name = NULL) +
  scale_y_continuous(labels = scales::percent, limits = c(0, NA)) + scale_x_continuous(breaks = 2015:2025) + guides(colour = guide_legend(nrow = 2)) +
  labs(x = NULL, y = "Share of neutral 4th downs", title = "Teams are closing the gap to the models") + theme_proj(12)
save_fig(p, "q3_go_trend", 8.5, 5)
ex <- nd %>% filter(season == 2025, qtr == 1, abs(score_differential) <= 0) %>% slice(1)
ex_grid <- expand.grid(ydstogo = 1:10) %>% mutate(yardline_100 = 45)
# option values at the opponent 45 (average over neutral plays from that spot to keep the figure model-based)
o45 <- nn %>% filter(yardline_100 %in% 43:47) %>% group_by(ydstogo) %>% summarise(Go = mean(go_wp), Punt = mean(punt_wp, na.rm = TRUE), `Field goal` = mean(fg_wp, na.rm = TRUE), n = n(), .groups = "drop")
o45l <- o45 %>% pivot_longer(c(Go, Punt, `Field goal`)) %>% mutate(value = 100 * value)
p <- ggplot(o45l, aes(ydstogo, value, colour = name)) + geom_line(linewidth = 1.2) + geom_point() + scale_x_continuous(breaks = 1:10) +
  scale_colour_manual(values = c(Go = PASS_COL, Punt = RUSH_COL, `Field goal` = ACCENT), name = NULL) +
  labs(x = "Yards to go", y = "Average win probability (%)", title = "Option values from the opponent's 43-47 (neutral situations)") + theme_proj(12)
save_fig(p, "q3_options_45", 7, 4.8)
cat("\nOption WP at opp 43-47 by ydstogo:\n"); print(o45, digits = 3)
heat <- nn %>% mutate(yb = cut(yardline_100, seq(0, 100, 10), labels = paste0(seq(0, 90, 10), "-", seq(10, 100, 10)))) %>% group_by(ydstogo, yb) %>%
  summarise(gain = mean(go_gain_wp), n = n(), actual = mean(choice == "go"), .groups = "drop") %>% filter(n >= 15)
p <- ggplot(heat, aes(yb, factor(ydstogo), fill = gain)) + geom_tile(colour = "white") + geom_text(aes(label = sprintf("%.0f%%", 100 * actual)), size = 2.8) +
  scale_fill_gradient2(low = RUSH_COL, mid = "white", high = PASS_COL, midpoint = 0, name = "WP gain from\ngoing (pp)") +
  labs(x = "Yards from opponent end zone", y = "Yards to go", title = "Where going for it pays (colour) vs how often teams go (labels)") + theme_proj(11)
save_fig(p, "q3_heatmap", 9, 5.2)
cv_df <- data.frame(p = conv_models[[3]], y = go$converted) %>% mutate(g = cut(p, quantile(p, 0:8 / 8), include.lowest = TRUE)) %>% group_by(g) %>% summarise(pred = mean(p), obs = mean(y), n = n())
p <- ggplot(cv_df, aes(pred, obs)) + geom_abline(linetype = "dashed", colour = "grey50") + geom_point(size = 3, colour = PASS_COL) + geom_line(colour = PASS_COL) +
  scale_x_continuous(labels = scales::percent) + scale_y_continuous(labels = scales::percent) + labs(x = "Predicted conversion probability (10-fold CV)", y = "Observed conversion rate", title = "Conversion model calibration") + theme_proj(12)
save_fig(p, "q3_conv_calibration", 5.5, 4.8)

## ---- what drives the decision to go? ----
dd <- nn %>% mutate(went = as.integer(choice == "go"), yr = season - 2015, mins_left = game_seconds_remaining / 60)
dm <- glm(went ~ log(ydstogo) + yardline_100 + I(yardline_100^2) + score_differential + mins_left + go_gain_wp + yr + off_q + def_q, binomial, dd)
cat("\nDecision model (logistic):\n"); print(summary(dm)$coef, digits = 3)
dm2 <- glm(went ~ log(ydstogo) + yardline_100 + I(yardline_100^2) + score_differential + mins_left + go_gain_wp * yr + off_q + def_q, binomial, dd)
cat("Interaction go_gain x year (are teams more responsive to the model over time?):\n"); print(summary(dm2)$coef["go_gain_wp:yr", ], digits = 3)
dd$coach <- ifelse(dd$posteam == dd$home_team, dd$home_coach, dd$away_coach)
dm3 <- glm(went ~ log(ydstogo) + yardline_100 + I(yardline_100^2) + score_differential + mins_left + go_gain_wp + yr + off_q + def_q + posteam, binomial, dd)
cat("Adding team fixed effects: deviance drop", round(dm$deviance - dm3$deviance, 1), "on", dm$df.residual - dm3$df.residual, "df, p =", signif(pchisq(dm$deviance - dm3$deviance, dm$df.residual - dm3$df.residual, lower.tail = FALSE), 3), "\n")
cat("AIC base", round(AIC(dm)), " +team", round(AIC(dm3)), "\n")
dt <- rpart(factor(went) ~ ydstogo + yardline_100 + score_differential + mins_left + go_gain_wp + yr, dd, method = "class", cp = .003)
png("figures/q3_decision_tree.png", width = 2200, height = 1300, res = 220); rpart.plot::rpart.plot(dt, type = 2, extra = 107, box.palette = "BuOr", cex = .8); dev.off()
cat("Decision tree variable importance:\n"); print(round(dt$variable.importance / sum(dt$variable.importance), 3))
# coaches most/least aggressive relative to the model, 2021-2025, clear-go spots
ag <- dd %>% filter(season >= 2021, clear, rec_wp == "go", !is.na(coach)) %>% group_by(coach) %>% summarise(n = n(), go_rate = mean(went), .groups = "drop") %>% filter(n >= 25) %>% arrange(desc(go_rate))
cat("\nCoaches 2021-25, go rate when model clearly says go (n>=25):\n"); print(as.data.frame(head(ag, 6)), digits = 3); print(as.data.frame(tail(ag, 6)), digits = 3)
cat("League go-rate when clear go (2021-25):", round(mean(dd$went[dd$season >= 2021 & dd$clear & dd$rec_wp == "go"]), 3), "\n")
saveRDS(nd, "output/q3_valued.rds")
sink(); cat("done\n")

## ---- sensitivity of the headline numbers to key assumptions ----
sink("output/q3_results.txt", append = TRUE)
s0 <- mk(nd, 6, FALSE, pmax(nd$yardline_100 - nd$ydstogo, 1), pmin(10, pmax(nd$yardline_100 - nd$ydstogo, 1)), 0); s0$ydstogo <- pmax(s0$ydstogo, 1)
w0 <- calculate_win_probability(s0)$vegas_wp
sens <- function(label, succ_wp, pc_adj) { pcs <- pmin(pmax(pc + pc_adj, .01), .99); sw <- ifelse(td, V$succ_td$wp, succ_wp)
  gw <- pcs * sw + (1 - pcs) * V$fail$wp; alt <- nd$best_alt_wp; r <- ifelse(gw > alt, "go", ifelse(is.na(nd$fg_wp) | (!is.na(nd$punt_wp) & nd$punt_wp >= nd$fg_wp), "punt", "fg"))
  k <- nd$neutral & !is.na(nd$chosen_wp); data.frame(scenario = label, model_go = mean(r[k] == "go"), agreement = mean(r[k] == nd$choice[k])) }
sens_tab <- rbind(sens("Main model", V$succ$wp, 0), sens("Success reaches marker only", 1 - (1 - w0) * 0 + 0 * w0, 0) %>% mutate(scenario = "Success reaches marker only"),
  sens("Conversion prob. -5 pp", V$succ$wp, -.05), sens("Marker only and -5 pp", w0, -.05))
sens_tab[2, ] <- sens("Success reaches marker only", w0, 0)
cat("\nSensitivity of WP recommendations:\n"); print(sens_tab, digits = 3); write.csv(sens_tab, "output/q3_sensitivity.csv", row.names = FALSE)
sink()
