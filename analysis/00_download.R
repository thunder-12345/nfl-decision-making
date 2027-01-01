# Download nflverse play-by-play 2015-2025 and keep the columns we use
suppressPackageStartupMessages({library(nflreadr); library(dplyr)})
options(nflreadr.verbose = FALSE)
pbp <- load_pbp(2015:2025)
cat("rows:", nrow(pbp), " cols:", ncol(pbp), "\n")
keep <- c("game_id","season","week","season_type","posteam","defteam","home_team","away_team",
  "posteam_type","play_id","play_type","pass","rush","qb_kneel","qb_spike","two_point_attempt",
  "down","ydstogo","yardline_100","qtr","game_seconds_remaining","half_seconds_remaining",
  "score_differential","shotgun","no_huddle","posteam_timeouts_remaining","defteam_timeouts_remaining",
  "goal_to_go","spread_line","total_line","epa","ep","wp","wpa","vegas_wp","xpass","pass_oe",
  "interception","fumble_lost","sack","penalty","penalty_yards","penalty_team","first_down",
  "third_down_converted","third_down_failed","fourth_down_converted","fourth_down_failed",
  "home_score","away_score","result","field_goal_result","kick_distance","punt_blocked",
  "special_teams_play","qb_dropback","yards_gained","roof","temp","wind","play_type_nfl","desc","total_home_score","total_away_score","posteam_score","defteam_score","home_coach","away_coach")
keep <- intersect(keep, names(pbp))
pbp <- pbp[, keep]
dir.create("data", showWarnings = FALSE)   # data/ is not committed
saveRDS(pbp, "data/pbp_2015_2025.rds")
cat("saved", length(keep), "columns\n"); print(table(pbp$season, pbp$season_type))

# nfl4th's precomputed fourth-down values, the benchmark in 03_q3_fourthdown.R
nfl4th_url <- "https://github.com/nflverse/nfl4th/releases/download/nfl4th_infrastructure/pre_computed_go_boost.rds"
go_boost <- readRDS(url(nfl4th_url))
stopifnot(c("game_id", "play_id", "go_boost", "go_boost_lo", "go_boost_hi") %in% names(go_boost))
saveRDS(go_boost, "data/nfl4th_go_boost.rds")
cat("saved", nrow(go_boost), "nfl4th fourth downs\n")
