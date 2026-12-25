source("00_common.R")
bys <- read.csv("output/q3_by_season.csv")
gl <- bys %>% select(season, `Went for it when model clearly says go` = go_when_clear_go, `Model (WP) says go` = wp_go, `Actual go rate, all neutral 4th downs` = actual_go) %>% pivot_longer(-season)
p <- ggplot(gl, aes(season, value, colour = name, linetype = name)) + geom_line(linewidth = 1.2) + geom_point(size = 2) +
  scale_colour_manual(values = c(GREY, RUSH_COL, PASS_COL), name = NULL) + scale_linetype_manual(values = c("dashed", "solid", "solid"), name = NULL) +
  scale_y_continuous(labels = scales::percent, limits = c(0, .65)) + scale_x_continuous(breaks = 2015:2025) + guides(colour = guide_legend(nrow = 2)) +
  labs(x = NULL, y = "Share of neutral 4th downs", title = "Teams follow the model more often, but still only about 1 time in 3") + theme_proj(12)
save_fig(p, "q3_go_trend", 8.5, 5)
pbp <- load_pbp_local() %>% filter(season_type == "REG")
lt <- pbp %>% filter(down %in% 1:3, play_type %in% c("pass", "run"), qtr <= 3, wp >= .2, wp <= .8) %>% group_by(season) %>% summarise(`Neutral pass rate (downs 1-3)` = mean(pass == 1), .groups = "drop") %>%
  left_join(pbp %>% filter(down == 4, play_type %in% c("pass", "run", "punt", "field_goal")) %>% group_by(season) %>% summarise(`4th-down go-for-it rate` = mean(play_type %in% c("pass", "run")), .groups = "drop"), by = "season") %>%
  pivot_longer(-season)
p <- ggplot(lt, aes(season, value, colour = name)) + geom_line(linewidth = 1.2) + geom_point(size = 2) + scale_colour_manual(values = c(RUSH_COL, PASS_COL), name = NULL) +
  scale_y_continuous(labels = scales::percent, limits = c(0, .7)) + scale_x_continuous(breaks = 2015:2025) + labs(x = NULL, y = NULL, title = "Go-for-it rates nearly doubled; neutral pass rates stayed flat") + theme_proj(12)
save_fig(p, "data_trends", 8, 4.5)
print(lt %>% pivot_wider())
# larger-type versions of two dense figures for slides
imp <- c(down = .1001, ydstogo = .0798, shotgun = .0699, wp = .0348, half_seconds_remaining = .0163, game_seconds_remaining = .0105, yardline_100 = .0100, spread = .0023, total_line = .0017, no_huddle = .0015)
p <- ggplot(data.frame(var = names(imp), v = imp), aes(reorder(var, v), v)) + geom_col(fill = PASS_COL, width = .7) + coord_flip() +
  labs(x = NULL, y = "Increase in test log loss when shuffled", title = "Top 10 features (permutation importance)") + theme_proj(16)
save_fig(p, "q2_importance", 7.5, 5.5)
nd <- readRDS("output/q3_valued.rds") %>% filter(neutral, !is.na(chosen_wp))
heat <- nd %>% mutate(yb = cut(yardline_100, seq(0, 100, 10), labels = paste0(seq(0, 90, 10), "-", seq(10, 100, 10)))) %>% group_by(ydstogo, yb) %>%
  summarise(gain = mean(go_gain_wp), n = n(), actual = mean(choice == "go"), .groups = "drop") %>% filter(n >= 15)
p <- ggplot(heat, aes(yb, factor(ydstogo), fill = pmax(pmin(gain, 4), -4))) + geom_tile(colour = "white") + geom_text(aes(label = sprintf("%.0f%%", 100 * actual)), size = 4) +
  scale_fill_gradient2(low = RUSH_COL, mid = "white", high = PASS_COL, midpoint = 0, name = "WP gain from\ngoing (pp)") +
  labs(x = "Yards from opponent end zone", y = "Yards to go", title = "Colour: model's WP gain from going  |  Labels: how often teams went") + theme_proj(15)
save_fig(p, "q3_heatmap", 10, 5.8)
