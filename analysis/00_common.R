suppressPackageStartupMessages({library(dplyr); library(tidyr); library(ggplot2)})
set.seed(326)
PASS_COL <- "#1F3A5F"; RUSH_COL <- "#BF5700"; GREY <- "#8C8C8C"; ACCENT <- "#2E7D5B"
theme_proj <- function(base = 13) theme_minimal(base_size = base) +
  theme(plot.title = element_text(face = "bold", size = base + 1), panel.grid.minor = element_blank(),
        plot.title.position = "plot", legend.position = "top", strip.text = element_text(face = "bold"))
save_fig <- function(p, name, w = 8, h = 5) ggsave(file.path("figures", paste0(name, ".png")), p, width = w, height = h, dpi = 200, bg = "white")
load_pbp_local <- function() readRDS("data/pbp_2015_2025.rds")
# plays used for efficiency: regular season, valid EPA, real plays (no no-plays), no kneels/spikes/2pt
scrimmage <- function(pbp) pbp %>% filter(season_type == "REG", !is.na(epa), play_type != "no_play",
  is.na(two_point_attempt) | two_point_attempt == 0, qb_kneel == 0, qb_spike == 0, !is.na(posteam))
