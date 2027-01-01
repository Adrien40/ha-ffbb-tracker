import { describe, it, expect } from "vitest";
import { DEFAULT_CONFIG } from "./config-defaults.js";

// This file is the single source of truth ha-ffbb-tracker-card.js,
// card-editor.js and getStubConfig() all read from (see the comment at
// the top of config-defaults.js). Locking its exact shape here means a
// typo'd key, an accidentally dropped option, or a flipped boolean
// default gets caught as a one-line diff in a failing test instead of
// silently changing behavior for every install.
describe("DEFAULT_CONFIG", () => {
  it("does not include entity (no sensible default -- setConfig() must require it explicitly)", () => {
    expect(DEFAULT_CONFIG).not.toHaveProperty("entity");
  });

  it("matches the exact documented default shape", () => {
    expect(DEFAULT_CONFIG).toEqual({
      custom_team_name: "",
      logo_size: "medium",
      logo_click_action: "team_url",
      default_match_view: "auto",
      accent_color: "default",
      custom_accent_color: "",
      show_title: true,
      title: "",
      icon: "mdi:basketball",
      show_header: true,
      show_rank: true,
      rank_badge_style: "outline",
      show_match_card: true,
      match_card_layout: "full",
      compact_info_bar: false,
      show_stats_card: false,
      show_standings_card: false,
      stats_title: "",
      stats_icon: "mdi:chart-donut",
      show_stats_details: true,
      colored_stats: false,
      standings_title: "",
      standings_icon: "mdi:format-list-numbered",
      standings_popup_detailed: false,
      show_form: true,
      colored_form: false,
      show_venue: true,
      show_watermark: true,
      show_calendar_logos: true,
      show_standings_logos: true,
      disable_external_links: false,
    });
  });

  // Extra sub-cards (Datas and Standings) are opt-in (false) so existing
  // dashboards show only the match card after an upgrade.
  it("card visibility defaults to match card only (stats and standings opt-in)", () => {
    expect(DEFAULT_CONFIG.show_match_card).toBe(true);
    expect(DEFAULT_CONFIG.show_stats_card).toBe(false);
    expect(DEFAULT_CONFIG.show_standings_card).toBe(false);
  });

  it("every element/detail show_* toggle defaults to true", () => {
    const subCardKeys = new Set(["show_stats_card", "show_standings_card"]);
    const showKeys = Object.keys(DEFAULT_CONFIG).filter((k) => k.startsWith("show_") && !subCardKeys.has(k));
    expect(showKeys.length).toBeGreaterThan(0);
    for (const key of showKeys) {
      expect(DEFAULT_CONFIG[key]).toBe(true);
    }
  });
});