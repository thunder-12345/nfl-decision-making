# Question 1: What explains winning? Is passing efficiency worth more than rushing efficiency?
source("00_common.R")
suppressPackageStartupMessages({library(glmnet); library(randomForest); library(mgcv); library(xgboost)})
pbp <- load_pbp_local(); reg <- pbp %>% filter(season_type == "REG")

## ---- outcome: win percentage per team-season ----
games <- reg %>% group_by(game_id) %>% summarise(season = first(season), home = first(home_team), away = first(away_team),
  hs = max(home_score), as = max(away_score), .groups = "drop")
tg <- bind_rows(games %>% transmute(game_id, season, team = home, pf = hs, pa = as),
                games %>% transmute(game_id, season, team = away, pf = as, pa = hs)) %>%
  mutate(w = ifelse(pf > pa, 1, ifelse(pf == pa, 0.5, 0)))
outcome <- tg %>% group_by(season, team) %>% summarise(games = n(), win_pct = mean(w), pt_diff_pg = mean(pf - pa), .groups = "drop")

## ---- team-season features ----
sc <- scrimmage(reg)
neutral <- function(d) d %>% filter(qtr <= 3, wp >= .2, wp <= .8)
off <- sc %>% filter(pass == 1 | rush == 1) %>% group_by(season, team = posteam) %>% summarise(
  off_pass_epa = mean(epa[pass == 1]), off_rush_epa = mean(epa[rush == 1]),
  off_pass_tot = sum(epa[pass == 1]), off_rush_tot = sum(epa[rush == 1]),
  n_pass = sum(pass == 1), n_rush = sum(rush == 1),
  sack_rate_off = sum(sack == 1, na.rm = TRUE) / sum(pass == 1),
  giveaways = sum(interception == 1, na.rm = TRUE) + sum(fumble_lost == 1, na.rm = TRUE),
  third_conv = sum(third_down_converted == 1, na.rm = TRUE) / sum(down == 3, na.rm = TRUE), .groups = "drop")
def <- sc %>% filter(pass == 1 | rush == 1) %>% group_by(season, team = defteam) %>% summarise(
  def_pass_epa = -mean(epa[pass == 1]), def_rush_epa = -mean(epa[rush == 1]),
  def_pass_tot = -sum(epa[pass == 1]), def_rush_tot = -sum(epa[rush == 1]),
  n_pass_faced = sum(pass == 1), n_rush_faced = sum(rush == 1),
  sack_rate_def = sum(sack == 1, na.rm = TRUE) / sum(pass == 1),
  takeaways = sum(interception == 1, na.rm = TRUE) + sum(fumble_lost == 1, na.rm = TRUE), .groups = "drop")
offN <- neutral(sc) %>% filter(pass == 1 | rush == 1) %>% group_by(season, team = posteam) %>% summarise(
  off_pass_epa_n = mean(epa[pass == 1]), off_rush_epa_n = mean(epa[rush == 1]),
  n_pass_n = sum(pass == 1), n_rush_n = sum(rush == 1), .groups = "drop")
defN <- neutral(sc) %>% filter(pass == 1 | rush == 1) %>% group_by(season, team = defteam) %>% summarise(
  def_pass_epa_n = -mean(epa[pass == 1]), def_rush_epa_n = -mean(epa[rush == 1]),
  n_pass_faced_n = sum(pass == 1), n_rush_faced_n = sum(rush == 1), .groups = "drop")
st_plays <- reg %>% filter(special_teams_play == 1, !is.na(epa), !is.na(posteam))
st <- bind_rows(st_plays %>% transmute(season, team = posteam, e = epa), st_plays %>% transmute(season, team = defteam, e = -epa)) %>%
  group_by(season, team) %>% summarise(st_epa = sum(e), .groups = "drop")
pen <- reg %>% filter(penalty == 1, !is.na(penalty_team)) %>% group_by(season, team = penalty_team) %>%
  summarise(pen_yds = sum(penalty_yards, na.rm = TRUE), .groups = "drop")

ts <- outcome %>% left_join(off, by = c("season", "team")) %>% left_join(def, by = c("season", "team")) %>%
  left_join(offN, by = c("season", "team")) %>% left_join(defN, by = c("season", "team")) %>%
  left_join(st, by = c("season", "team")) %>% left_join(pen, by = c("season", "team")) %>%
  mutate(to_margin_pg = (takeaways - giveaways) / games, st_epa_pg = st_epa / games, pen_yds_pg = pen_yds / games,
         sacks_avoided = 1 - sack_rate_off,
         # per-game EPA totals (instructor feedback): EPA/play x plays/game
         off_pass_pg = off_pass_tot / games, off_rush_pg = off_rush_tot / games,
         def_pass_pg = def_pass_tot / games, def_rush_pg = def_rush_tot / games,
         pass_pg = n_pass / games, rush_pg = n_rush / games, pass_faced_pg = n_pass_faced / games, rush_faced_pg = n_rush_faced / games,
         pass_pg_n = n_pass_n / games, rush_pg_n = n_rush_n / games, pass_faced_pg_n = n_pass_faced_n / games, rush_faced_pg_n = n_rush_faced_n / games,
         off_pass_pg_n = off_pass_epa_n * pass_pg_n, off_rush_pg_n = off_rush_epa_n * rush_pg_n,
         def_pass_pg_n = def_pass_epa_n * pass_faced_pg_n, def_rush_pg_n = def_rush_epa_n * rush_faced_pg_n,
         era = factor(ifelse(season <= 2019, "2015-2019", "2020-2025")))
stopifnot(nrow(ts) == 352, !anyNA(ts$off_pass_epa))
saveRDS(ts, "output/q1_team_seasons.rds")
X10 <- c("off_pass_epa", "off_rush_epa", "def_pass_epa", "def_rush_epa", "to_margin_pg", "st_epa_pg", "pen_yds_pg", "sacks_avoided", "sack_rate_def", "third_conv")
lab10 <- c("Pass offense EPA/play", "Rush offense EPA/play", "Pass defense EPA/play", "Rush defense EPA/play", "Turnover margin/game",
           "Special teams EPA/game", "Penalty yards/game", "Sacks avoided (off.)", "Sack rate (def.)", "3rd-down conv. rate")
names(lab10) <- X10
sink("output/q1_results.txt")
cat("Team-seasons:", nrow(ts), "\n\nDescriptives:\n"); print(round(t(sapply(ts[, c("win_pct", X10, "pass_pg", "rush_pg")], function(x) c(mean = mean(x), sd = sd(x), min = min(x), max = max(x)))), 3))
cat("\nCorrelations with win%:\n"); print(round(sort(sapply(ts[, X10], cor, ts$win_pct), decreasing = TRUE), 3))
cat("\nLeague pass share of designed plays:", round(sum(ts$n_pass) / sum(ts$n_pass + ts$n_rush), 3), "\n")

## ---- leave-one-season-out CV for many models ----
y <- ts$win_pct; seasons <- sort(unique(ts$season))
loso <- function(fit_pred) { pred <- rep(NA, nrow(ts)); for (s in seasons) { tr <- ts$season != s; pred[!tr] <- fit_pred(ts[tr, ], ts[!tr, ]) }; pred }
metr <- function(p) c(R2 = 1 - sum((y - p)^2) / sum((y - mean(y))^2), RMSE = sqrt(mean((y - p)^2)), MAE = mean(abs(y - p)))
f10 <- reformulate(X10, "win_pct")
mx <- function(d) as.matrix(d[, X10])
preds <- list(
  `Predict league average` = loso(function(tr, te) rep(mean(tr$win_pct), nrow(te))),
  `OLS (10 predictors)` = loso(function(tr, te) predict(lm(f10, tr), te)),
  `Ridge` = loso(function(tr, te) as.numeric(predict(cv.glmnet(mx(tr), tr$win_pct, alpha = 0, nfolds = 5), mx(te), s = "lambda.min"))),
  `Lasso` = loso(function(tr, te) as.numeric(predict(cv.glmnet(mx(tr), tr$win_pct, alpha = 1, nfolds = 5), mx(te), s = "lambda.min"))),
  `Elastic net (alpha = 0.5)` = loso(function(tr, te) as.numeric(predict(cv.glmnet(mx(tr), tr$win_pct, alpha = .5, nfolds = 5), mx(te), s = "lambda.min"))),
  `GAM (smooth terms)` = loso(function(tr, te) predict(gam(reformulate(paste0("s(", X10, ", k = 4)"), "win_pct"), data = tr, method = "REML"), te)),
  `Random forest` = loso(function(tr, te) predict(randomForest(f10, tr, ntree = 500), te)),
  `Gradient boosting (xgboost)` = loso(function(tr, te) { m <- xgboost(x = mx(tr), y = tr$win_pct, nrounds = 400, learning_rate = 0.03, max_depth = 2, subsample = 0.8, verbosity = 0); predict(m, mx(te)) }),
  `Points differential only` = loso(function(tr, te) predict(lm(win_pct ~ pt_diff_pg, tr), te)))
# principal components regression: choose # of components by LOSO
pcr_k <- sapply(1:10, function(k) metr(loso(function(tr, te) { pc <- prcomp(tr[, X10], scale. = TRUE); d <- data.frame(y = tr$win_pct, pc$x[, 1:k, drop = FALSE]); m <- lm(y ~ ., d); predict(m, as.data.frame(predict(pc, te[, X10])[, 1:k, drop = FALSE])) }))["RMSE"])
kbest <- which.min(pcr_k)
preds[[paste0("PCR (", kbest, " components)")]] <- loso(function(tr, te) { pc <- prcomp(tr[, X10], scale. = TRUE); d <- data.frame(y = tr$win_pct, pc$x[, 1:kbest, drop = FALSE]); predict(lm(y ~ ., d), as.data.frame(predict(pc, te[, X10])[, 1:kbest, drop = FALSE])) })
perf <- as.data.frame(t(sapply(preds, metr))); perf$Model <- rownames(perf); rownames(perf) <- NULL
perf <- perf[, c("Model", "R2", "RMSE", "MAE")]
cat("\nLOSO model comparison:\n"); print(perf, digits = 3)
cat("PCR RMSE by k:", round(pcr_k, 4), "\n")
write.csv(perf, "output/q1_model_perf.csv", row.names = FALSE)
pc_all <- prcomp(ts[, X10], scale. = TRUE); cat("\nPCA variance explained:\n"); print(round(summary(pc_all)$importance[2:3, ], 3)); cat("PC1/PC2 loadings:\n"); print(round(pc_all$rotation[, 1:2], 2))
lasso_full <- cv.glmnet(mx(ts), y, alpha = 1, nfolds = 5); cat("\nLasso (full data) lambda.min", signif(lasso_full$lambda.min, 3), " nonzero:", sum(coef(lasso_full, s = "lambda.min")[-1] != 0), " lambda.1se nonzero:", sum(coef(lasso_full, s = "lambda.1se")[-1] != 0), "\n"); print(coef(lasso_full, s = "lambda.1se"))

## ---- standardized OLS coefficients ----
tsz <- ts; tsz[X10] <- scale(ts[X10])
ols_z <- lm(reformulate(X10, "I(100 * win_pct)"), tsz)
cat("\nStandardized OLS (pp win% per SD):\n"); print(summary(ols_z))
ols_raw <- lm(f10, ts); cat("\nRaw OLS:\n"); print(summary(ols_raw))
co <- data.frame(var = X10, est = coef(ols_z)[X10], se = summary(ols_z)$coef[X10, 2]) %>%
  mutate(label = lab10[var], grp = case_when(grepl("pass", var) ~ "Passing", grepl("rush", var) ~ "Rushing", TRUE ~ "Other"))
p <- ggplot(co, aes(reorder(label, est), est, fill = grp)) + geom_col(width = .7) +
  geom_errorbar(aes(ymin = est - 1.96 * se, ymax = est + 1.96 * se), width = .25, colour = "grey30") + coord_flip() +
  scale_fill_manual(values = c(Passing = PASS_COL, Rushing = RUSH_COL, Other = GREY), name = NULL) +
  labs(x = NULL, y = "Change in win % (percentage points) per 1 SD increase", title = "Standardized OLS coefficients (n = 352 team-seasons)") + theme_proj()
save_fig(p, "q1_std_coefs", 8.5, 5)

## ---- the instructor's question: per-play vs per-game ----
fit_ratio <- function(d, spec) {
  m <- switch(spec,
    perplay = lm(I(100 * win_pct) ~ off_pass_epa + off_rush_epa + def_pass_epa + def_rush_epa, d),
    pergame = lm(I(100 * win_pct) ~ off_pass_pg + off_rush_pg + def_pass_pg + def_rush_pg, d),
    perplay_vol = lm(I(100 * win_pct) ~ off_pass_epa + off_rush_epa + def_pass_epa + def_rush_epa + pass_pg + rush_pg + pass_faced_pg + rush_faced_pg, d),
    neutral_play = lm(I(100 * win_pct) ~ off_pass_epa_n + off_rush_epa_n + def_pass_epa_n + def_rush_epa_n, d),
    neutral_game = lm(I(100 * win_pct) ~ off_pass_pg_n + off_rush_pg_n + def_pass_pg_n + def_rush_pg_n, d),
    neutral_vol = lm(I(100 * win_pct) ~ off_pass_epa_n + off_rush_epa_n + def_pass_epa_n + def_rush_epa_n + pass_pg_n + rush_pg_n + pass_faced_pg_n + rush_faced_pg_n, d))
  b <- coef(m)[2:5]; c(b, off_ratio = b[[1]] / b[[2]], def_ratio = b[[3]] / b[[4]], r2 = summary(m)$r.squared)
}
specs <- c("perplay", "pergame", "perplay_vol", "neutral_play", "neutral_game", "neutral_vol")
B <- 2000
boot <- lapply(specs, function(s) t(replicate(B, fit_ratio(ts[sample(nrow(ts), replace = TRUE), ], s))))
names(boot) <- specs
ratio_tab <- do.call(rbind, lapply(specs, function(s) { est <- fit_ratio(ts, s); bb <- boot[[s]]
  data.frame(spec = s, b_pass_off = est[1], b_rush_off = est[2], b_pass_def = est[3], b_rush_def = est[4],
    off_ratio = est["off_ratio"], off_lo = quantile(bb[, "off_ratio"], .025), off_hi = quantile(bb[, "off_ratio"], .975),
    def_ratio = est["def_ratio"], def_lo = quantile(bb[, "def_ratio"], .025), def_hi = quantile(bb[, "def_ratio"], .975),
    p_off_le1 = mean(bb[, "off_ratio"] <= 1 | bb[, 2] <= 0), p_def_le1 = mean(bb[, "def_ratio"] <= 1 | bb[, 4] <= 0), r2 = est["r2"]) }))
rownames(ratio_tab) <- NULL
cat("\nPass/rush coefficient ratios (bootstrap B=2000, percentile CIs):\n"); print(ratio_tab, digits = 3)
write.csv(ratio_tab, "output/q1_ratio_table.csv", row.names = FALSE)
# translate per-game coefficients into a +0.10 EPA/play improvement at league-average volume
vol <- colMeans(ts[, c("pass_pg", "rush_pg", "pass_faced_pg", "rush_faced_pg")])
pg <- fit_ratio(ts, "pergame"); pp <- fit_ratio(ts, "perplay")
cat("\nAvg plays/game: pass", round(vol[1], 1), " rush", round(vol[2], 1), "\n")
cat("+0.10 EPA/play effect (per-play model):  pass off", round(pp[1] * .1, 2), " rush off", round(pp[2] * .1, 2), " pass def", round(pp[3] * .1, 2), " rush def", round(pp[4] * .1, 2), "\n")
cat("+1 EPA/game effect (per-game model):      pass off", round(pg[1], 2), " rush off", round(pg[2], 2), " pass def", round(pg[3], 2), " rush def", round(pg[4], 2), "\n")
cat("Implied +0.10/play at avg volume (per-game model): pass off", round(pg[1] * .1 * vol[1], 2), " rush off", round(pg[2] * .1 * vol[2], 2), " pass def", round(pg[3] * .1 * vol[3], 2), " rush def", round(pg[4] * .1 * vol[4], 2), "\n")
cat("Volume share explanation: pass/rush volume ratio", round(vol[1] / vol[2], 2), "\n")
cat("\nCor of rush plays/game with win%:", round(cor(ts$rush_pg, ts$win_pct), 3), " neutral-only:", round(cor(ts$rush_pg_n, ts$win_pct), 3), "\n")
cat("Cor of pass plays/game with win%:", round(cor(ts$pass_pg, ts$win_pct), 3), " neutral-only:", round(cor(ts$pass_pg_n, ts$win_pct), 3), "\n")
print(summary(lm(I(100 * win_pct) ~ off_pass_epa + off_rush_epa + def_pass_epa + def_rush_epa + pass_pg + rush_pg + pass_faced_pg + rush_faced_pg, ts)))
# figure: ratio by specification
rt <- ratio_tab %>% select(spec, off_ratio, off_lo, off_hi, def_ratio, def_lo, def_hi) %>%
  pivot_longer(-spec, names_to = c("side", ".value"), names_pattern = "(off|def)_(.*)") %>%
  mutate(side = ifelse(side == "off", "Offense", "Defense"),
         spec = factor(spec, levels = rev(specs), labels = rev(c("Per play (proposal)", "Per game (EPA/play x plays)", "Per play + play counts",
           "Neutral: per play", "Neutral: per game", "Neutral: per play + counts"))))
p <- ggplot(rt, aes(ratio, spec, colour = side)) + geom_vline(xintercept = c(1, 2), linetype = c("dashed", "dotted"), colour = "grey50") +
  geom_pointrange(aes(xmin = lo, xmax = hi), position = position_dodge(width = .5)) +
  scale_colour_manual(values = c(Offense = PASS_COL, Defense = RUSH_COL), name = NULL) + coord_cartesian(xlim = c(0, 6)) +
  labs(x = "Pass coefficient / rush coefficient (95% bootstrap CI)", y = NULL, title = "Is passing efficiency still worth more after accounting for volume?") + theme_proj()
save_fig(p, "q1_ratio_specs", 8.5, 5)

## ---- has the value of passing changed? era interaction ----
m0 <- lm(f10, ts); m1 <- lm(update(f10, . ~ . + era + off_pass_epa:era + off_rush_epa:era + def_pass_epa:era + def_rush_epa:era), ts)
cat("\nEra interaction F-test:\n"); print(anova(m0, m1)); print(summary(m1)$coef[grep("era", rownames(summary(m1)$coef)), ])
z <- function(d) { d[X10] <- scale(d[X10]); coef(lm(reformulate(X10, "I(100*win_pct)"), d))[X10] }
cat("\nStd coefs by era:\n"); print(round(rbind(early = z(filter(ts, season <= 2019)), late = z(filter(ts, season >= 2020))), 2))

## ---- what persists? next-season prediction ----
nxt <- ts %>% arrange(team, season) %>% group_by(team) %>% mutate(win_next = lead(win_pct)) %>% ungroup() %>% filter(!is.na(win_next))
stab <- sapply(c("win_pct", X10), function(v) { a <- ts %>% arrange(team, season) %>% group_by(team) %>% mutate(nx = lead(.data[[v]])) %>% ungroup() %>% filter(!is.na(nx)); cor(a[[v]], a$nx) })
cat("\nYear-to-year correlation (stability):\n"); print(round(sort(stab, decreasing = TRUE), 3))
nseas <- sort(unique(nxt$season)); pn <- rep(NA, nrow(nxt)); pw <- pn; pl <- pn
for (s in nseas) { tr <- nxt$season != s
  pn[!tr] <- predict(lm(reformulate(X10, "win_next"), nxt[tr, ]), nxt[!tr, ])
  pw[!tr] <- predict(lm(win_next ~ win_pct, nxt[tr, ]), nxt[!tr, ])
  pl[!tr] <- as.numeric(predict(cv.glmnet(as.matrix(nxt[tr, X10]), nxt$win_next[tr], alpha = 1), as.matrix(nxt[!tr, X10]), s = "lambda.min")) }
yn <- nxt$win_next; r2 <- function(p) 1 - sum((yn - p)^2) / sum((yn - mean(yn))^2)
cat("\nNext-season LOSO R2: this year's win% only", round(r2(pw), 3), " 10 measures OLS", round(r2(pn), 3), " lasso", round(r2(pl), 3), " RMSE", round(sqrt(mean((yn - pn)^2)), 3), "\n")
mn <- lm(reformulate(X10, "win_next"), { d <- nxt; d[X10] <- scale(d[X10]); d }); print(summary(mn))
stab_df <- data.frame(var = names(stab), r = stab) %>% filter(var != "win_pct") %>% mutate(label = lab10[var])
p <- ggplot(stab_df, aes(reorder(label, r), r, fill = grepl("Turnover|Special|Penalty", label))) + geom_col(width = .7) + coord_flip() +
  geom_hline(yintercept = stab["win_pct"], linetype = "dashed") + annotate("text", x = 1.5, y = stab["win_pct"] + .02, label = "win %", hjust = 0, size = 3.5) +
  scale_fill_manual(values = c(`TRUE` = RUSH_COL, `FALSE` = PASS_COL), guide = "none") +
  labs(x = NULL, y = "Correlation between season t and season t+1 (same team)", title = "Which measures persist from one season to the next?") + theme_proj()
save_fig(p, "q1_stability", 8, 4.8)

## ---- figures: scatter + GAM partial effects + predicted vs actual ----
sl <- ts %>% select(win_pct, `Pass offense EPA/play` = off_pass_epa, `Rush offense EPA/play` = off_rush_epa) %>% pivot_longer(-win_pct)
p <- ggplot(sl, aes(value, win_pct, colour = name)) + geom_point(alpha = .45, size = 1.6) + geom_smooth(method = "lm", se = FALSE, linewidth = 1.1, formula = y ~ x) +
  facet_wrap(~name, scales = "free_x") + scale_colour_manual(values = c(PASS_COL, RUSH_COL), guide = "none") +
  scale_y_continuous(labels = scales::percent) + labs(x = "EPA per play", y = "Win percentage", title = sprintf("Passing efficiency tracks winning far more closely (r = %.2f vs %.2f)", cor(ts$off_pass_epa, y), cor(ts$off_rush_epa, y))) + theme_proj()
save_fig(p, "q1_scatter", 9, 4.6)
gm <- gam(reformulate(paste0("s(", X10, ", k = 4)"), "win_pct"), data = ts, method = "REML")
cat("\nGAM summary (full data):\n"); print(summary(gm))
pdat <- do.call(rbind, lapply(X10[1:4], function(v) { nd <- as.data.frame(lapply(ts[X10], function(x) rep(mean(x), 100))); nd[[v]] <- seq(min(ts[[v]]), max(ts[[v]]), length = 100)
  pr <- predict(gm, nd, se.fit = TRUE); data.frame(var = lab10[v], x = nd[[v]], fit = pr$fit, se = pr$se.fit) }))
p <- ggplot(pdat, aes(x, fit)) + geom_ribbon(aes(ymin = fit - 2 * se, ymax = fit + 2 * se), fill = "grey85") + geom_line(linewidth = 1.1, colour = PASS_COL) +
  facet_wrap(~var, scales = "free_x", nrow = 1) + scale_y_continuous(labels = scales::percent) + labs(x = "EPA per play (others held at mean)", y = "Predicted win %", title = "GAM partial effects are close to straight lines") + theme_proj(11)
save_fig(p, "q1_gam", 10, 3.6)
d <- data.frame(actual = y, pred = preds[["OLS (10 predictors)"]])
p <- ggplot(d, aes(pred, actual)) + geom_abline(linetype = "dashed", colour = "grey50") + geom_point(alpha = .5, colour = PASS_COL) +
  scale_x_continuous(labels = scales::percent) + scale_y_continuous(labels = scales::percent) +
  labs(x = "Predicted win % (season held out)", y = "Actual win %", title = "OLS predictions for unseen seasons") + theme_proj()
save_fig(p, "q1_pred_actual", 6, 5)
par(mfrow = c(2, 2)); png("figures/q1_ols_diagnostics.png", width = 1600, height = 1300, res = 200); par(mfrow = c(2, 2)); plot(ols_raw); dev.off()
sink()
cat("done\n")
