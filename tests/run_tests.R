# Run from the project folder: Rscript tests/run_tests.R
# Needs dplyr, tidyr and ggplot2, but no play-by-play download.
setwd("analysis")
source("00_common.R")

test <- function(name, code) {
  force(code)
  cat("ok -", name, "\n")
}
near <- function(a, b, tolerance = 1e-8) all(abs(a - b) <= tolerance)

# Takes one function out of an analysis script without running the script,
# which would need the full dataset and several minutes.
function_from <- function(script, name) {
  for (line in as.list(parse(script)))
    if (is.call(line) && identical(line[[1]], as.name("<-")) && identical(line[[2]], as.name(name)))
      return(eval(line[[3]], globalenv()))
  stop(name, " not found in ", script)
}
results <- function(name) read.csv(file.path("output", name), check.names = FALSE)

## ---- which plays count ----
play <- data.frame(season_type = "REG", epa = 0.1, play_type = "pass", two_point_attempt = 0,
                   qb_kneel = 0, qb_spike = 0, posteam = "CIN")

test("scrimmage keeps ordinary plays", {
  stopifnot(nrow(scrimmage(play)) == 1, nrow(scrimmage(transform(play, two_point_attempt = NA))) == 1)
})

test("scrimmage drops playoffs, penalties, kneels, spikes and two-point tries", {
  excluded <- rbind(transform(play, season_type = "POST"), transform(play, epa = NA), transform(play, play_type = "no_play"),
                    transform(play, two_point_attempt = 1), transform(play, qb_kneel = 1), transform(play, qb_spike = 1),
                    transform(play, posteam = NA))
  stopifnot(nrow(scrimmage(excluded)) == 0)
})

## ---- fourth-down model building blocks ----
base_cols <- function_from("03_q3_fourthdown.R", "base_cols")
mk <- function_from("03_q3_fourthdown.R", "mk")
best <- function_from("03_q3_fourthdown.R", "best")
llf <- function_from("03_q3_fourthdown.R", "llf")

state <- data.frame(rid = 1, season = 2024, home_team = "CIN", away_team = "PIT", roof = "outdoors", spread_line = 3,
  posteam = "CIN", open_rec = "PIT", qtr = 2, game_seconds_remaining = 2000, half_seconds_remaining = 200,
  posteam_timeouts_remaining = 3, defteam_timeouts_remaining = 1, score_differential = 4, yardline_100 = 40, ydstogo = 2, down = 4)

test("keeping the ball gives the same team a first down", {
  s <- mk(state, 6, FALSE, 35, 10, 0)
  stopifnot(s$posteam == "CIN", s$down == 1, s$ydstogo == 10, s$yardline_100 == 35,
            s$score_differential == 4, s$game_seconds_remaining == 1994)
})

test("a turnover on downs swaps every team-specific value", {
  s <- mk(state, 6, TRUE, 60, 10, 0)
  stopifnot(s$posteam == "PIT", s$score_differential == -4,
            s$posteam_timeouts_remaining == 1, s$defteam_timeouts_remaining == 3)
})

test("points scored count for the team that scored them", {
  s <- mk(state, 5, TRUE, 70, 10, 3)
  stopifnot(s$score_differential == -7)
})

test("the second-half kickoff goes to the team that kicked off", {
  stopifnot(mk(state, 6, FALSE, 35, 10, 0)$receive_2h_ko == 1, mk(state, 6, TRUE, 60, 10, 0)$receive_2h_ko == 0,
            mk(transform(state, qtr = 3), 6, FALSE, 35, 10, 0)$receive_2h_ko == 0)
})

test("the clock never reaches zero and goal-to-go distance is capped", {
  s <- mk(transform(state, half_seconds_remaining = 3), 6, FALSE, 4, 10, 0)
  stopifnot(s$half_seconds_remaining == 1, s$ydstogo == 4)
})

test("the best option ignores choices that are unavailable", {
  stopifnot(identical(unname(best(c(.5, .5, .4), c(.6, NA, NA), c(.4, .7, NA))), c("punt", "fg", "go")))
})

test("log loss matches hand-worked values and survives certain predictions", {
  stopifnot(near(llf(c(1, 0), c(.5, .5)), log(2)), llf(c(1, 0), c(1, 0)) < 1e-5, is.finite(llf(1, 0)))
})

## ---- the README's numbers match the committed results ----
test("Q1 pass/rush ratios", {
  r <- results("q1_ratio_table.csv"); rownames(r) <- r$spec
  columns <- c("off_ratio", "off_lo", "off_hi")
  stopifnot(near(unlist(r["perplay", columns]), c(2.22, 1.62, 3.47), .005),
            near(unlist(r["pergame", columns]), c(1.29, .95, 1.98), .005),
            near(unlist(r["neutral_game", columns]), c(.93, .68, 1.34), .005))
})

test("Q2 accuracy, and boosting beats every other model", {
  m <- results("q2_model_perf.csv"); rownames(m) <- m$Model
  stopifnot(near(m["Gradient boosting", "Accuracy"], .739, .0005), near(m["Gradient boosting", "AUC"], .815, .0005),
            m$Model[which.max(m$AUC)] == "Gradient boosting", m$Model[which.min(m$LogLoss)] == "Gradient boosting")
})

test("Q3 clear go-for-it calls, overall disagreement and the nfl4th benchmark", {
  s <- results("q3_by_season.csv")
  go <- setNames(s$go_when_clear_go, s$season)
  text <- readLines("output/q3_results.txt")
  stopifnot(identical(s$season, 2015:2025), near(go[c("2015", "2025")], c(.13, .37), .005),
            near(1 - weighted.mean(s$agree_wp, s$n), .43, .005),
            any(grepl("Same go/don't-go call: 0.748", text, fixed = TRUE)))
})
cat("All tests passed\n")
