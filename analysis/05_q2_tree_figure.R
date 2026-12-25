# Readable depth-3 classification tree for the report (illustration only; the pruned tree used for prediction has 36 leaves)
source("00_common.R"); suppressPackageStartupMessages(library(rpart))
pl <- load_pbp_local() %>% filter(season_type == "REG", season %in% 2016:2023, down %in% 1:4, play_type %in% c("pass", "run"), pass == 1 | rush == 1,
  is.na(two_point_attempt) | two_point_attempt == 0, qb_kneel == 0, qb_spike == 0) %>% mutate(is_pass = factor(ifelse(pass == 1, "pass", "run"), levels = c("run", "pass")))
t3 <- rpart(is_pass ~ down + ydstogo + yardline_100 + shotgun + no_huddle + wp + score_differential + half_seconds_remaining, pl, method = "class", control = rpart.control(maxdepth = 3, cp = -1, minsplit = 100, xval = 0))
print(t3); png("figures/q2_tree.png", width = 2200, height = 1200, res = 230); rpart.plot::rpart.plot(t3, type = 2, extra = 107, box.palette = "BuOr", cex = .85); dev.off()
