# Q2 follow-up (presentation feedback): confidence intervals for the offensive EPA of each play-calling cluster,
# and for the pairwise differences between clusters. Uses the clusters saved by 02_q2_playcalling.R.
source("00_common.R")
prof <- readRDS("output/q2_objects.rds")$prof
lab <- c("1" = "Pass-first", "2" = "Tempo / shotgun", "3" = "Run-leaning")
prof <- prof %>% mutate(style = factor(lab[as.character(cluster)], levels = lab))
B <- 2000
sink("output/q2_cluster_ci.txt")

cat("Cluster EPA/play with 95% CIs (n = team-seasons)\n")
cat("Note: EPA was NOT one of the clustering variables, so testing EPA across clusters is not circular.\n\n")

## (1) per-cluster means: t-interval and team-level (cluster) bootstrap
# Team-seasons from the same franchise are correlated, so the bootstrap resamples whole teams (all their seasons).
teams <- unique(prof$posteam)
boot_means <- replicate(B, {
  tb <- sample(teams, length(teams), replace = TRUE)
  bd <- bind_rows(lapply(tb, function(t) prof[prof$posteam == t, ]))
  m <- tapply(bd$epa, bd$style, mean)
  c(m, m["Pass-first"] - m["Run-leaning"], m["Tempo / shotgun"] - m["Run-leaning"], m["Pass-first"] - m["Tempo / shotgun"])
})
rownames(boot_means) <- c(levels(prof$style), "Pass-first - Run-leaning", "Tempo/shotgun - Run-leaning", "Pass-first - Tempo/shotgun")

means <- prof %>% group_by(style) %>% summarise(n = n(), sd = sd(epa), epa = mean(epa), .groups = "drop") %>%
  mutate(se = sd / sqrt(n), t_lo = epa - qt(.975, n - 1) * se, t_hi = epa + qt(.975, n - 1) * se,
         b_lo = apply(boot_means[as.character(style), , drop = FALSE], 1, quantile, .025, na.rm = TRUE),
         b_hi = apply(boot_means[as.character(style), , drop = FALSE], 1, quantile, .975, na.rm = TRUE))
print(as.data.frame(means), digits = 3)
write.csv(means, "output/q2_cluster_ci.csv", row.names = FALSE)

## (2) pairwise differences
cat("\nTukey HSD (family-wise 95%):\n"); tk <- TukeyHSD(aov(epa ~ style, prof)); print(tk)
cat("\nWith season fixed effects (lm, 95% CI; baseline = Run-leaning):\n")
m_fe <- lm(epa ~ relevel(style, "Run-leaning") + factor(season), prof)
print(round(cbind(est = coef(m_fe), confint(m_fe))[2:3, ], 4))
diffs <- data.frame(contrast = rownames(boot_means)[4:6], est = c(
  means$epa[1] - means$epa[3], means$epa[2] - means$epa[3], means$epa[1] - means$epa[2]),
  b_lo = apply(boot_means[4:6, ], 1, quantile, .025, na.rm = TRUE), b_hi = apply(boot_means[4:6, ], 1, quantile, .975, na.rm = TRUE))
cat("\nPairwise differences, team-level bootstrap 95% CI (B =", B, "):\n"); print(diffs, digits = 3)
write.csv(diffs, "output/q2_cluster_diff_ci.csv", row.names = FALSE)

## (3) effect size in practical units: EPA/play difference x ~62 offensive plays per game
cat("\nPass-first minus run-leaning, in points per game (x 62 plays):", round(diffs$est[1] * 62, 2),
    " [", round(diffs$b_lo[1] * 62, 2), ",", round(diffs$b_hi[1] * 62, 2), "]\n")
sink()

## figure: cluster means with both CIs
pd <- means %>% mutate(lbl = sprintf("%s\n(n = %d)", style, n))
p <- ggplot(pd, aes(x = epa, y = reorder(lbl, epa))) +
  geom_vline(xintercept = 0, colour = GREY, linetype = 2) +
  geom_errorbar(aes(xmin = b_lo, xmax = b_hi), width = 0, orientation = "y", linewidth = 4, colour = "#C9D3E0") +
  geom_errorbar(aes(xmin = t_lo, xmax = t_hi), width = 0.18, orientation = "y", linewidth = 0.8, colour = PASS_COL) +
  geom_point(size = 3.2, colour = RUSH_COL) +
  geom_text(aes(label = sprintf("%+.3f", epa)), vjust = -1.1, size = 3.8) +
  labs(x = "Offensive EPA per play (neutral situations)", y = NULL,
       title = "Mean EPA per play by play-calling style, with 95% CIs",
       subtitle = "Dark bars: t-interval. Wide light bars: bootstrap resampling whole teams (B = 2,000).") +
  theme_proj(12)
save_fig(p, "q2_cluster_epa_ci", 8, 4.2)
cat("done\n")
