# Question 2: How predictable is NFL play calling? Are less predictable offenses more efficient?
source("00_common.R")
suppressPackageStartupMessages({library(xgboost); library(pROC); library(rpart); library(MASS, exclude = "select"); library(cluster)})
pbp <- load_pbp_local()
pl <- pbp %>% filter(season_type == "REG", down %in% 1:4, play_type %in% c("pass", "run"), (pass == 1 | rush == 1),
  is.na(two_point_attempt) | two_point_attempt == 0, qb_kneel == 0, qb_spike == 0, !is.na(posteam)) %>%
  mutate(is_pass = as.integer(pass == 1), home = as.integer(posteam_type == "home"),
         spread = ifelse(home == 1, spread_line, -spread_line))
prior <- pl %>% group_by(season, posteam) %>% summarise(pr = mean(is_pass), .groups = "drop") %>% mutate(season = season + 1)
d <- pl %>% filter(season >= 2016) %>% left_join(prior, by = c("season", "posteam")) %>% rename(prior_pass_rate = pr)
feats <- c("down", "ydstogo", "yardline_100", "qtr", "game_seconds_remaining", "half_seconds_remaining", "score_differential",
  "shotgun", "no_huddle", "posteam_timeouts_remaining", "defteam_timeouts_remaining", "goal_to_go", "wp", "spread", "total_line", "home", "prior_pass_rate")
d <- d %>% filter(if_all(all_of(feats), ~ !is.na(.)))
tr <- d %>% filter(season <= 2023); te <- d %>% filter(season >= 2024)
sink("output/q2_results.txt")
cat("Plays:", nrow(d), " pass rate:", round(mean(d$is_pass), 3), " train:", nrow(tr), " test:", nrow(te), " test pass rate:", round(mean(te$is_pass), 3), "\n")
cat("Shotgun pass rate:", round(mean(d$is_pass[d$shotgun == 1]), 3), " under center:", round(mean(d$is_pass[d$shotgun == 0]), 3), "\n")
ll <- function(y, p) { p <- pmin(pmax(p, 1e-6), 1 - 1e-6); -mean(y * log(p) + (1 - y) * log(1 - p)) }
ev <- function(y, p) c(Accuracy = mean((p > .5) == y), AUC = as.numeric(auc(roc(y, p, quiet = TRUE))), LogLoss = ll(y, p), Brier = mean((p - y)^2))
res <- list(); pr_te <- list()
pr_te$always <- rep(mean(tr$is_pass), nrow(te))
## logistic regression with a few sensible transformations/interactions
flog <- is_pass ~ factor(down) * log(ydstogo) + yardline_100 + factor(qtr) + game_seconds_remaining + half_seconds_remaining + score_differential +
  shotgun + no_huddle + posteam_timeouts_remaining + defteam_timeouts_remaining + goal_to_go + wp + I(wp^2) + spread + total_line + home + prior_pass_rate +
  score_differential:game_seconds_remaining
mlog <- glm(flog, binomial, tr); pr_te$logit <- predict(mlog, te, type = "response")
cat("\nLogistic regression summary:\n"); print(summary(mlog)$coef, digits = 3)
## LDA
mlda <- lda(reformulate(feats, "is_pass"), tr); pr_te$lda <- predict(mlda, te)$posterior[, 2]
## classification tree pruned by CV
mtree <- rpart(factor(is_pass) ~ ., data = tr[, c("is_pass", feats)], method = "class", cp = 0.0005, xval = 10)
cpbest <- mtree$cptable[which.min(mtree$cptable[, "xerror"]), "CP"]; mtree_p <- prune(mtree, cp = cpbest)
cat("\nTree: best cp", signif(cpbest, 3), " leaves:", sum(mtree_p$frame$var == "<leaf>"), "\n")
pr_te$tree <- predict(mtree_p, te)[, 2]
small_tree <- prune(mtree, cp = 0.004)
png("figures/q2_tree.png", width = 2200, height = 1300, res = 220); rpart.plot_ok <- requireNamespace("rpart.plot", quietly = TRUE)
if (rpart.plot_ok) rpart.plot::rpart.plot(small_tree, type = 2, extra = 107, box.palette = "BuOr", cex = .8) else { plot(small_tree, uniform = TRUE, margin = .05); text(small_tree, cex = .7, use.n = FALSE) }
dev.off()
## gradient boosting: tune with time-ordered validation (train 2016-2021, validate 2022-2023)
X <- function(df, f = feats) as.matrix(df[, f])
tr_in <- tr$season <= 2021
grid <- expand.grid(max_depth = c(3, 5, 7), eta = c(0.05, 0.1), min_child_weight = c(1, 20))
tune <- do.call(rbind, lapply(seq_len(nrow(grid)), function(i) { g <- grid[i, ]
  dtr <- xgb.DMatrix(X(tr[tr_in, ]), label = tr$is_pass[tr_in]); dva <- xgb.DMatrix(X(tr[!tr_in, ]), label = tr$is_pass[!tr_in])
  m <- xgb.train(params = list(objective = "binary:logistic", eval_metric = "logloss", max_depth = g$max_depth, eta = g$eta, min_child_weight = g$min_child_weight, subsample = .8, colsample_bytree = .8, nthread = 8),
    data = dtr, nrounds = 2000, evals = list(val = dva), early_stopping_rounds = 50, verbose = 0)
  data.frame(g, best_iter = xgb.attr(m, "best_iteration"), val_logloss = min(attributes(m)$evaluation_log$val_logloss)) }))
cat("\nBoosting tuning (validate 2022-2023):\n"); print(tune[order(tune$val_logloss), ], digits = 4)
bp <- tune[which.min(tune$val_logloss), ]
PARAMS <- list(objective = "binary:logistic", eval_metric = "logloss", max_depth = bp$max_depth, eta = bp$eta, min_child_weight = bp$min_child_weight, subsample = .8, colsample_bytree = .8, nthread = 8)
NR <- as.integer(bp$best_iter * 1.1) + 1
fit_xgb <- function(df, f = feats) xgb.train(params = PARAMS, data = xgb.DMatrix(X(df, f), label = df$is_pass), nrounds = NR, verbose = 0)
mxgb <- fit_xgb(tr); pr_te$xgb <- predict(mxgb, X(te))
f_ns <- setdiff(feats, c("shotgun", "no_huddle")); mxgb_ns <- fit_xgb(tr, f_ns); pr_te$xgb_noshotgun <- predict(mxgb_ns, X(te, f_ns))
okx <- !is.na(te$xpass)
perf <- rbind(`Always predict pass` = ev(te$is_pass, pr_te$always), `Logistic regression` = ev(te$is_pass, pr_te$logit), `LDA` = ev(te$is_pass, pr_te$lda),
  `Classification tree (pruned)` = ev(te$is_pass, pr_te$tree), `Gradient boosting` = ev(te$is_pass, pr_te$xgb),
  `Gradient boosting, no shotgun/no-huddle` = ev(te$is_pass, pr_te$xgb_noshotgun))
perf_x <- rbind(`Gradient boosting (plays with xpass)` = ev(te$is_pass[okx], pr_te$xgb[okx]), `nflfastR xpass benchmark` = ev(te$is_pass[okx], te$xpass[okx]))
cat("\nTest performance 2024-2025:\n"); print(round(perf, 4)); cat("xpass available for", sum(okx), "of", nrow(te), "\n"); print(round(perf_x, 4))
pt <- data.frame(Model = c(rownames(perf), "nflfastR xpass (benchmark)"), rbind(perf, perf_x[2, ]), row.names = NULL); write.csv(pt, "output/q2_model_perf.csv", row.names = FALSE)
## permutation importance (increase in test log loss)
base_ll <- ll(te$is_pass, pr_te$xgb)
imp <- sapply(feats, function(v) { tp <- te; tp[[v]] <- sample(tp[[v]]); ll(te$is_pass, predict(mxgb, X(tp))) - base_ll })
cat("\nPermutation importance (log-loss increase):\n"); print(round(sort(imp, decreasing = TRUE), 4))
impd <- data.frame(var = names(imp), v = imp)
p <- ggplot(impd, aes(reorder(var, v), v)) + geom_col(fill = PASS_COL, width = .7) + coord_flip() + labs(x = NULL, y = "Increase in test log loss when feature is shuffled", title = "What drives the run/pass prediction?") + theme_proj(12)
save_fig(p, "q2_importance", 7.5, 5.5)
## calibration
cal <- data.frame(p = pr_te$xgb, y = te$is_pass, lp = pr_te$logit) %>% mutate(bin = cut(p, seq(0, 1, .1), include.lowest = TRUE)) %>%
  group_by(bin) %>% summarise(pred = mean(p), obs = mean(y), n = n(), .groups = "drop")
cat("\nCalibration (boosting, test):\n"); print(cal, digits = 3)
p <- ggplot(cal, aes(pred, obs)) + geom_abline(linetype = "dashed", colour = "grey50") + geom_line(colour = PASS_COL) + geom_point(aes(size = n), colour = PASS_COL) +
  scale_size(range = c(1.5, 6), guide = "none") + scale_x_continuous(labels = scales::percent, limits = c(0, 1)) + scale_y_continuous(labels = scales::percent, limits = c(0, 1)) +
  labs(x = "Predicted pass probability", y = "Observed pass rate", title = "Boosting probabilities are well calibrated (2024-25)") + theme_proj()
save_fig(p, "q2_calibration", 6, 5.2)
## accuracy by situation
sit <- function(df) with(df, case_when(down == 1 ~ "1st down", down == 2 & ydstogo <= 2 ~ "2nd & 1-2", down == 2 & ydstogo <= 6 ~ "2nd & 3-6", down == 2 ~ "2nd & 7+",
  down %in% 3:4 & ydstogo <= 2 ~ "3rd/4th & 1-2", TRUE ~ "3rd/4th & 3+"))
st <- te %>% mutate(sit = sit(te), p = pr_te$xgb) %>% group_by(sit) %>% summarise(n = n(), pass_rate = mean(is_pass), accuracy = mean((p > .5) == is_pass), .groups = "drop")
cat("\nBy situation:\n"); print(st, digits = 3)
stl <- st %>% pivot_longer(c(pass_rate, accuracy)) %>% mutate(name = ifelse(name == "pass_rate", "Actual pass rate", "Model accuracy"))
p <- ggplot(stl, aes(sit, value, fill = name)) + geom_col(position = "dodge", width = .7) + geom_hline(yintercept = mean(te$is_pass), linetype = "dotted") +
  scale_fill_manual(values = c(RUSH_COL, PASS_COL), name = NULL) + scale_y_continuous(labels = scales::percent) +
  labs(x = NULL, y = NULL, title = "Early downs are hard to call; obvious passing downs are not") + theme_proj(12)
save_fig(p, "q2_situation", 8.5, 4.6)
## ---- predictability vs efficiency: leave-one-season-out predictions for all seasons ----
d$p_loso <- NA
for (s in 2016:2025) { m <- fit_xgb(d %>% filter(season != s)); d$p_loso[d$season == s] <- predict(m, X(d %>% filter(season == s))) }
d <- d %>% mutate(ll_play = -(is_pass * log(pmax(p_loso, 1e-6)) + (1 - is_pass) * log(pmax(1 - p_loso, 1e-6))),
                  neutral = qtr <= 3 & wp >= .2 & wp <= .8)
defq <- d %>% group_by(season, defteam) %>% summarise(def_epa_allowed = mean(epa, na.rm = TRUE), .groups = "drop")
opp <- d %>% left_join(defq, by = c("season", "defteam")) %>% group_by(season, posteam) %>% summarise(opp_def = mean(def_epa_allowed), .groups = "drop")
tsq <- d %>% group_by(season, posteam) %>% summarise(unpred = mean(ll_play), unpred_n = mean(ll_play[neutral]), proe = mean(is_pass - p_loso),
  epa_play = mean(epa, na.rm = TRUE), epa_n = mean(epa[neutral], na.rm = TRUE), pass_rate = mean(is_pass), .groups = "drop") %>%
  left_join(opp, by = c("season", "posteam")) %>% arrange(posteam, season) %>% group_by(posteam) %>% mutate(prev_epa = lag(epa_play)) %>% ungroup()
cat("\nTeam-seasons:", nrow(tsq), " cor(unpred, EPA):", round(cor(tsq$unpred, tsq$epa_play), 3), " neutral:", round(cor(tsq$unpred_n, tsq$epa_n), 3), "\n")
m1 <- lm(epa_play ~ unpred + proe, tsq); m2 <- lm(epa_play ~ unpred + proe + opp_def + factor(season), tsq)
m3 <- lm(epa_play ~ unpred + proe + opp_def + prev_epa + factor(season), tsq); m4 <- lm(epa_n ~ unpred_n + proe + opp_def + prev_epa + factor(season), tsq)
cf <- function(m, v) { s <- summary(m); c(est = s$coef[v, 1], se = s$coef[v, 2], p = s$coef[v, 4], n = nobs(m), r2 = s$r.squared) }
reg_tab <- rbind(`(1) unpredictability + PROE` = cf(m1, "unpred"), `(2) + opponent defense + season FE` = cf(m2, "unpred"),
  `(3) + last season's EPA/play` = cf(m3, "unpred"), `(4) neutral situations only, full controls` = cf(m4, "unpred_n"))
cat("\nEPA/play on unpredictability:\n"); print(round(reg_tab, 4)); write.csv(data.frame(model = rownames(reg_tab), reg_tab), "output/q2_unpred_reg.csv", row.names = FALSE)
print(summary(m3)$coef[c("unpred", "proe", "opp_def", "prev_epa"), ], digits = 3)
cat("SD of unpredictability:", round(sd(tsq$unpred), 4), " implied EPA/play per SD (model 3):", round(coef(m3)["unpred"] * sd(tsq$unpred), 4), "\n")
p <- ggplot(tsq, aes(unpred, epa_play)) + geom_point(alpha = .5, colour = PASS_COL) + geom_smooth(method = "lm", formula = y ~ x, colour = RUSH_COL) +
  labs(x = "Play-call unpredictability (avg. log loss of out-of-sample predictions)", y = "Offensive EPA per play",
       title = sprintf("Harder-to-predict offenses are only slightly more efficient (r = %.2f)", cor(tsq$unpred, tsq$epa_play))) + theme_proj(12)
save_fig(p, "q2_unpred_epa", 8, 5)
## ---- clustering team play-calling profiles (neutral situations) ----
prof <- d %>% filter(neutral) %>% mutate(sit = sit(cur_data())) %>% group_by(season, posteam) %>% summarise(
  p_1st = mean(is_pass[down == 1]), p_2long = mean(is_pass[down == 2 & ydstogo >= 7]), p_2med = mean(is_pass[down == 2 & ydstogo %in% 3:6]),
  p_short = mean(is_pass[down %in% 2:3 & ydstogo <= 2]), p_3long = mean(is_pass[down == 3 & ydstogo >= 3]),
  shotgun = mean(shotgun), no_huddle = mean(no_huddle), proe = mean(is_pass - p_loso), epa = mean(epa, na.rm = TRUE), .groups = "drop") %>% filter(if_all(everything(), ~ !is.na(.)))
cv <- c("p_1st", "p_2long", "p_2med", "p_short", "p_3long", "shotgun", "no_huddle", "proe")
Z <- scale(prof[, cv])
sil <- sapply(2:8, function(k) { km <- kmeans(Z, k, nstart = 50); mean(silhouette(km$cluster, dist(Z))[, 3]) })
wss <- sapply(1:8, function(k) kmeans(Z, k, nstart = 50)$tot.withinss)
cat("\nSilhouette k=2..8:", round(sil, 3), "\nWSS k=1..8:", round(wss), "\n")
K <- (2:8)[which.max(sil)]; K <- max(K, 3)  # keep at least 3 for interpretability; reported in text
km <- kmeans(Z, K, nstart = 100); prof$cluster <- factor(km$cluster)
cent <- prof %>% group_by(cluster) %>% summarise(n = n(), across(all_of(cv), mean), epa = mean(epa), mean_season = mean(season), .groups = "drop")
cat("\nK =", K, " cluster centers (raw):\n"); print(as.data.frame(cent), digits = 3)
cat("\nANOVA EPA ~ cluster:\n"); print(anova(lm(epa ~ cluster, prof))); print(anova(lm(epa ~ cluster + factor(season), prof)))
cat("Cluster x era table:\n"); print(table(prof$cluster, ifelse(prof$season <= 2020, "2016-20", "2021-25")))
hc <- hclust(dist(Z), "ward.D2"); cat("Agreement k-means vs Ward hierarchical (adj. table):\n"); print(table(km = km$cluster, ward = cutree(hc, K)))
pc <- prcomp(Z); prof$PC1 <- pc$x[, 1]; prof$PC2 <- pc$x[, 2]; cat("PC loadings:\n"); print(round(pc$rotation[, 1:2], 2)); print(round(summary(pc)$importance[2, 1:3], 3))
p <- ggplot(prof, aes(PC1, PC2, colour = cluster)) + geom_point(alpha = .7, size = 2) + scale_colour_manual(values = c(PASS_COL, RUSH_COL, ACCENT, "#7B4F9D", GREY)[1:K]) +
  labs(title = sprintf("Team play-calling styles: k-means (k = %d) on neutral-situation profiles", K), colour = "Cluster") + theme_proj(12)
save_fig(p, "q2_clusters", 7.5, 5.2)
cl_long <- cent %>% select(cluster, all_of(cv)) %>% pivot_longer(-cluster)
p <- ggplot(cl_long, aes(name, value, fill = cluster)) + geom_col(position = "dodge") + scale_fill_manual(values = c(PASS_COL, RUSH_COL, ACCENT, "#7B4F9D", GREY)[1:K]) +
  labs(x = NULL, y = "Cluster mean", title = "Cluster centers") + theme_proj(11) + theme(axis.text.x = element_text(angle = 30, hjust = 1))
save_fig(p, "q2_cluster_centers", 8.5, 4.5)
saveRDS(list(tsq = tsq, prof = prof), "output/q2_objects.rds")
sink(); cat("done\n")
