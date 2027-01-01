// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FALLBACK_LOGO,
  COMPACT_MATCH_LAYOUTS,
  estimateCardSize,
  isCompactMatchLayout,
  resolveMatchCardLayout,
} from "./pure.js";
import "./ha-ffbb-tracker-card.js";

function makeStates({
  isHome = true,
  isLive = false,
  isExempt = false,
  isStale = false,
  withCalendar = true,
  withLastMatch = true,
  withPlayedDefault = false,
  playedResult = "win",
  rank = "3",
  withStandings = true,
  gymName = "Espace Mitterrand",
  gymCity = "Mont-de-Marsan",
  formState = "V-V-D-V-V",
  matchDate = "2099-12-13T19:00:00Z",
  round = 12,
  withScore = true,
} = {}) {
  const calendar = withCalendar
    ? [
        {
          round: 11,
          match_number: "101",
          home_team: "Basket Landes SASP",
          away_team: "Flammes Carolo",
          home_engagement_id: "200000005334722",
          away_engagement_id: "200000009999999",
          home_logo: "https://api.ffbb.app/assets/my.png",
          away_logo: "https://api.ffbb.app/assets/opp1.png",
          date: "2025-12-07T15:00:00Z",
          score: withScore ? (playedResult === "win" ? "82 - 68" : playedResult === "loss" ? "68 - 82" : "70 - 70") : null,
          is_played: true,
          result: playedResult,
          is_home: true,
          is_exempt: false,
          gym_name: "Espace Mitterrand",
          gym_city: "Mont-de-Marsan",
          formatted_address: "Espace Mitterrand 40000 Mont-de-Marsan",
        },
        {
          round,
          match_number: "102",
          home_team: isHome ? "Basket Landes SASP" : "Charnay BBS",
          away_team: isHome ? (isExempt ? "Exempt" : "Charnay BBS") : "Basket Landes SASP",
          home_engagement_id: isHome ? "200000005334722" : "200000008888888",
          away_engagement_id: isHome ? (isExempt ? "" : "200000008888888") : "200000005334722",
          home_logo: "https://api.ffbb.app/assets/h.png",
          away_logo: "https://api.ffbb.app/assets/a.png",
          date: matchDate,
          score: withPlayedDefault && withScore ? (playedResult === "win" ? "80 - 70" : playedResult === "loss" ? "70 - 80" : "75 - 75") : null,
          is_played: withPlayedDefault,
          result: withPlayedDefault ? playedResult : null,
          is_home: isHome,
          is_exempt: isExempt,
          is_stale: isStale,
          gym_name: gymName,
          gym_city: gymCity,
          formatted_address: gymName ? `${gymName} ${gymCity}` : "",
        },
      ]
    : [];

  const states = {
    "sensor.basket_landes_poule": {
      entity_id: "sensor.basket_landes_poule",
      state: "Ligue Féminine",
      attributes: {
        competition: "La Boulangère Wonderligue",
        team: "Basket Landes SASP",
        engagement_id: "200000005334722",
        calendar,
      },
    },
    "sensor.basket_landes_classement": {
      entity_id: "sensor.basket_landes_classement",
      state: rank || "unknown",
      attributes: {
        standings: withStandings && rank
          ? [
              { position: 1, engagement_id: "200000008888888", team_name: "Charnay BBS", points: 20, played: 11, won: 9, lost: 2 },
              { position: Number(rank), engagement_id: "200000005334722", team_name: "Basket Landes SASP", points: 19, played: 11, won: 8, lost: 3 },
            ]
          : [],
      },
    },
    "sensor.basket_landes_prochain_match_adversaire": {
      entity_id: "sensor.basket_landes_prochain_match_adversaire",
      state: isExempt ? "Exempt" : "Charnay BBS",
      attributes: {
        opponent_engagement_id: isExempt ? "" : "200000008888888",
        is_home: isHome,
        is_exempt: isExempt,
        team_logo_url: "https://api.ffbb.app/assets/my.png",
        opponent_logo_url: "https://api.ffbb.app/assets/opp.png",
        team_url: "https://competitions.ffbb.com/clubs/bl/equipes/200000005334722",
        opponent_url: "https://competitions.ffbb.com/clubs/charnay/equipes/200000008888888",
        gym_name: gymName,
        gym_city: gymCity,
        formatted_address: gymName ? `${gymName} ${gymCity}` : "",
      },
    },
    "sensor.basket_landes_prochain_match_date": {
      entity_id: "sensor.basket_landes_prochain_match_date",
      state: matchDate || "unknown",
      attributes: { round, match_number: "102", is_stale: isStale, is_exempt: isExempt },
    },
    "sensor.basket_landes_prochain_match_lieu": {
      entity_id: "sensor.basket_landes_prochain_match_lieu",
      state: gymName ? `${gymName} (${gymCity})` : gymCity || "unknown",
      attributes: { gym_name: gymName, gym_city: gymCity, formatted_address: gymName ? `${gymName} ${gymCity}` : "" },
    },
    "sensor.basket_landes_prochain_match_terrain": {
      entity_id: "sensor.basket_landes_prochain_match_terrain",
      state: isHome ? "home" : "away",
      attributes: {},
    },
    "sensor.basket_landes_forme_recente": {
      entity_id: "sensor.basket_landes_forme_recente",
      state: formState,
      attributes: { current_streak: "2V" },
    },
    "binary_sensor.basket_landes_match_en_cours": {
      entity_id: "binary_sensor.basket_landes_match_en_cours",
      state: isLive ? "on" : "off",
      attributes: {},
    },
  };

  if (withLastMatch) {
    states["sensor.basket_landes_dernier_match_adversaire"] = {
      entity_id: "sensor.basket_landes_dernier_match_adversaire",
      state: "Flammes Carolo",
      attributes: {
        opponent_engagement_id: "200000009999999",
        team_logo_url: "https://api.ffbb.app/assets/my.png",
        opponent_logo_url: "https://api.ffbb.app/assets/opp1.png",
      },
    };
    states["sensor.basket_landes_dernier_match_date"] = {
      entity_id: "sensor.basket_landes_dernier_match_date",
      state: withScore ? "2025-12-07T15:00:00Z" : "unknown",
      attributes: { round: withScore ? 11 : null, match_number: "101" },
    };
    states["sensor.basket_landes_dernier_match_score"] = {
      entity_id: "sensor.basket_landes_dernier_match_score",
      state: withScore ? "82 - 68" : "unknown",
      attributes: withScore ? { team_score: 82, opponent_score: 68, is_home: true } : {},
    };
    states["sensor.basket_landes_dernier_match_resultat"] = {
      entity_id: "sensor.basket_landes_dernier_match_resultat",
      state: playedResult || "unknown",
      attributes: {},
    };
  }

  return states;
}

async function mountCard(configOverrides = {}, stateOpts = {}) {
  const Card = customElements.get("ffbb-tracker-card");
  const el = new Card();
  el.setConfig({
    entity: "sensor.basket_landes_prochain_match_adversaire",
    match_card_layout: "compact_symmetric",
    default_match_view: "next",
    ...configOverrides,
  });
  el.hass = {
    language: "fr",
    locale: { language: "fr", time_format: "24" },
    config: { language: "fr", time_zone: "Europe/Paris" },
    states: makeStates(stateOpts),
  };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function pressEnter(el) {
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("pure helpers for compact layouts", () => {
  it("recognizes valid compact layouts and defaults unknown values to full", () => {
    expect(COMPACT_MATCH_LAYOUTS).toEqual(["compact_symmetric", "compact_aligned"]);
    expect(resolveMatchCardLayout({ match_card_layout: "compact_aligned" })).toBe("compact_aligned");
    expect(resolveMatchCardLayout({ match_card_layout: "bogus" })).toBe("full");
    expect(isCompactMatchLayout({ match_card_layout: "compact_symmetric" })).toBe(true);
    expect(isCompactMatchLayout({ match_card_layout: "full" })).toBe(false);
  });

  it("estimates compact card size as 1 without footer and 2 with footer", () => {
    expect(estimateCardSize({ config: { match_card_layout: "compact_symmetric", compact_info_bar: false } })).toBe(1);
    expect(estimateCardSize({ config: { match_card_layout: "compact_symmetric", compact_info_bar: true } })).toBe(2);
  });
});

describe("FFBBCard compact layouts", () => {
  it("reports min_rows 1 in getGridOptions() only when compact match card is shown alone", () => {
    const Card = customElements.get("ffbb-tracker-card");
    const el = new Card();
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_aligned",
      show_match_card: true,
      show_stats_card: false,
      show_standings_card: false,
    });
    expect(el.getGridOptions()).toEqual({ columns: 12, min_columns: 6, min_rows: 1 });

    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_aligned",
      show_stats_card: true,
    });
    expect(el.getGridOptions()).toEqual({ columns: 12, min_columns: 9, min_rows: 3 });
  });

  it.each(["compact_symmetric", "compact_aligned"])(
    "renders %s cleanly across upcoming, live, played, away, exempt, postponed and pending states",
    async (layout) => {
      const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

      const el = await mountCard({ match_card_layout: layout, logo_click_action: "team_url" });
      expect(el.shadowRoot.querySelector(".compact-match-card")).not.toBeNull();

      // Logo clicks & keyboard Enter work on both sides; broken image swaps to fallback once
      const logos = el.shadowRoot.querySelectorAll(".compact-logo-box");
      expect(logos.length).toBe(2);
      logos[0].click();
      pressEnter(logos[1]);
      expect(openSpy).toHaveBeenCalledTimes(2);
      const img = logos[0].querySelector("img");
      img.dispatchEvent(new Event("error"));
      expect(img.src).toContain(DEFAULT_FALLBACK_LOGO);
      img.dispatchEvent(new Event("error"));

      // Live state: shows live label, never redundant "En cours" subtitle
      el.hass = { ...el.hass, states: makeStates({ isLive: true, isHome: false, round: null, matchDate: null }) };
      await el.updateComplete;
      const liveText = el.shadowRoot.querySelector(".badge-live")?.textContent || "";
      expect(liveText).toContain("En direct");
      expect(el.shadowRoot.textContent).not.toContain("En cours");

      // Played states: win (draw & missing score) & loss
      el.hass = { ...el.hass, states: makeStates({ isHome: true, withPlayedDefault: true, playedResult: "win" }) };
      el.setConfig({ entity: "sensor.basket_landes_prochain_match_adversaire", match_card_layout: layout, default_match_view: "last" });
      await el.updateComplete;
      expect(el.shadowRoot.querySelector(".badge-win")).not.toBeNull();

      el.hass = { ...el.hass, states: makeStates({ isHome: false, withPlayedDefault: true, playedResult: "loss" }) };
      await el.updateComplete;
      expect(el.shadowRoot.querySelector(".badge-loss")).not.toBeNull();

      el.hass = {
        ...el.hass,
        states: makeStates({
          withCalendar: false,
          withPlayedDefault: false,
          playedResult: null,
          withScore: false,
          round: null,
          matchDate: null,
        }),
      };
      await el.updateComplete;

      // Exempt state (home and away)
      el.hass = { ...el.hass, states: makeStates({ isExempt: true, isHome: true }) };
      el.setConfig({ entity: "sensor.basket_landes_prochain_match_adversaire", match_card_layout: layout, default_match_view: "next" });
      await el.updateComplete;
      expect(el.shadowRoot.textContent).toContain("Exempt");

      el.hass = { ...el.hass, states: makeStates({ isExempt: true, isHome: false }) };
      await el.updateComplete;
      expect(el.shadowRoot.textContent).toContain("Exempt");

      // Postponed (stale) & Pending states
      el.hass = { ...el.hass, states: makeStates({ isStale: true }) };
      await el.updateComplete;
      expect(el.shadowRoot.textContent).toContain("Reporté");

      el.hass = { ...el.hass, states: makeStates({ matchDate: "2025-11-01T19:00:00Z" }) };
      await el.updateComplete;
      expect(el.shadowRoot.textContent).toContain("En attente");
    },
  );

  it("handles game day, chevrons prev/next, keyboard activation, aligned body click, and non-clickable variants", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const nowIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const el = await mountCard(
      { match_card_layout: "compact_symmetric" },
      { matchDate: nowIso },
    );
    expect(el.shadowRoot.textContent).toContain("Jour de match");

    // Click and Enter on '<' chevron -> J11 played, then click and Enter on '>' chevron -> J12 upcoming
    const chevrons = el.shadowRoot.querySelectorAll(".compact-chevron");
    chevrons[0].click();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".badge-win")).not.toBeNull();

    el.shadowRoot.querySelectorAll(".compact-chevron")[1].click();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".compact-date-accent")).not.toBeNull();

    pressEnter(el.shadowRoot.querySelectorAll(".compact-chevron")[0]);
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".badge-win")).not.toBeNull();

    pressEnter(el.shadowRoot.querySelectorAll(".compact-chevron")[1]);
    await el.updateComplete;

    // Keyboard Enter on center meta opens calendar modal
    pressEnter(el.shadowRoot.querySelector(".compact-center-meta"));
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".compact-modal-root .modal-backdrop")).not.toBeNull();
    el.shadowRoot.querySelector(".modal-close-btn").click();
    await el.updateComplete;

    // Non-clickable logos and center meta when disabled / no calendar
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_symmetric",
      logo_click_action: "none",
      disable_external_links: true,
    });
    el.hass = { ...el.hass, states: makeStates({ withCalendar: false, withLastMatch: false, isHome: false }) };
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".compact-chevron")).toBeNull();
    el.shadowRoot.querySelector(".compact-logo-box").click();
    el.shadowRoot.querySelector(".compact-center-meta").click();
    expect(openSpy).not.toHaveBeenCalled();

    // compact_aligned has '<' '>' chevrons and no-calendar Google Calendar click
    const aligned = await mountCard(
      { match_card_layout: "compact_aligned", default_match_view: "next" },
      { withCalendar: false },
    );
    aligned.shadowRoot.querySelector(".compact-aligned-right").click();
    expect(openSpy).toHaveBeenCalledTimes(1);
    pressEnter(aligned.shadowRoot.querySelector(".compact-aligned-right"));
    expect(openSpy).toHaveBeenCalledTimes(2);

    aligned.shadowRoot.querySelectorAll(".compact-chevron")[0].click();
    await aligned.updateComplete;
    expect(aligned.shadowRoot.querySelector(".badge-win")).not.toBeNull();
    // Click & Enter on right block when post-match with calendar fallback disabled still hits handler
    aligned.shadowRoot.querySelector(".compact-aligned-right").click();
    pressEnter(aligned.shadowRoot.querySelector(".compact-aligned-right"));

    aligned.shadowRoot.querySelectorAll(".compact-chevron")[1].click();
    await aligned.updateComplete;
    expect(aligned.shadowRoot.querySelector(".compact-date-accent")).not.toBeNull();

    // With calendar enabled, clicking / pressing Enter on compact_aligned right block opens calendar modal
    const alignedCal = await mountCard(
      { match_card_layout: "compact_aligned", default_match_view: "last" },
      { withCalendar: true, withPlayedDefault: true },
    );
    alignedCal.shadowRoot.querySelector(".compact-aligned-right").click();
    await alignedCal.updateComplete;
    alignedCal.shadowRoot.querySelector(".modal-close-btn").click();
    await alignedCal.updateComplete;
    pressEnter(alignedCal.shadowRoot.querySelector(".compact-aligned-right"));
    await alignedCal.updateComplete;
    alignedCal.shadowRoot.querySelector(".modal-close-btn").click();
    await alignedCal.updateComplete;

    // Non-toggleable & disable_external_links in compact_aligned (missing calendar & last match)
    aligned.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_aligned",
      disable_external_links: true,
    });
    aligned.hass = { ...aligned.hass, states: makeStates({ withCalendar: false, withLastMatch: false, matchDate: null }) };
    await aligned.updateComplete;
    aligned.shadowRoot.querySelector(".compact-aligned").click();
    aligned.shadowRoot.querySelector(".compact-aligned-right").click();
  });

  it("renders optional compact footer (plain, colored, keyboard, non-clickable states) and hides empty footer", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const el = await mountCard({
      match_card_layout: "compact_symmetric",
      compact_info_bar: true,
      colored_form: false,
      rank_badge_style: "solid",
    });

    const footer = el.shadowRoot.querySelector(".compact-footer");
    expect(footer).not.toBeNull();
    expect(footer.querySelectorAll(".compact-form-chip.form-char-plain").length).toBe(5);

    // Click & Enter on rank, form, venue
    footer.querySelector(".rank-badge").click();
    await el.updateComplete;
    el.shadowRoot.querySelector(".modal-close-btn").click();
    await el.updateComplete;
    pressEnter(footer.querySelector(".rank-badge"));
    await el.updateComplete;
    el.shadowRoot.querySelector(".modal-close-btn").click();
    await el.updateComplete;

    footer.querySelector(".compact-form-pill").click();
    await el.updateComplete;
    el.shadowRoot.querySelector(".modal-close-btn").click();
    await el.updateComplete;
    pressEnter(footer.querySelector(".compact-form-pill"));
    await el.updateComplete;
    el.shadowRoot.querySelector(".modal-close-btn").click();
    await el.updateComplete;

    footer.querySelector(".compact-venue").click();
    pressEnter(footer.querySelector(".compact-venue"));
    expect(openSpy).toHaveBeenCalledTimes(2);

    // Colored form + venue variants (gymName only, gymCity only) + non-clickable states
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_symmetric",
      compact_info_bar: true,
      colored_form: true,
      disable_external_links: true,
    });
    el.hass = { ...el.hass, states: makeStates({ withStandings: false, gymCity: "" }) };
    await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll(".compact-form-chip").length).toBe(5);
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "full",
      colored_form: true,
    });
    await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll(".form-badge-chip").length).toBe(5);
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "full",
      colored_form: false,
    });
    await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll(".form-badge-chip.form-char-plain").length).toBe(5);
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_symmetric",
      compact_info_bar: true,
      colored_form: true,
      disable_external_links: true,
    });
    await el.updateComplete;
    el.shadowRoot.querySelector(".rank-badge").click();
    el.shadowRoot.querySelector(".compact-venue").click();
    expect(openSpy).toHaveBeenCalledTimes(2);

    el.hass = { ...el.hass, states: makeStates({ gymName: "", gymCity: "Pau" }) };
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".compact-venue-text").textContent).toBe("Pau");

    // Empty footer when all items hidden/missing
    el.hass = { ...el.hass, states: makeStates({ rank: "", gymName: "", gymCity: "", formState: "unknown" }) };
    el.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_symmetric",
      compact_info_bar: true,
      show_rank: false,
      show_form: false,
      show_venue: false,
    });
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".compact-footer")).toBeNull();
  });

  it("adapts visual editor schema & switches cleanly for compact layout", async () => {
    const Editor = customElements.get("ffbb-tracker-card-editor");
    const ed = new Editor();
    ed.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_symmetric",
      compact_info_bar: false,
    });
    ed.hass = { locale: { language: "fr-FR" }, states: makeStates() };
    document.body.appendChild(ed);
    await ed.updateComplete;

    const matchViewForm = ed.shadowRoot.querySelector('ha-form[data-form="match_view"]');
    expect(matchViewForm.schema.map((f) => f.name)).toContain("match_card_layout");
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="compact_info_bar"]')).not.toBeNull();
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="show_title"]')).toBeNull();
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="show_form"]')).toBeNull();

    ed.setConfig({
      entity: "sensor.basket_landes_prochain_match_adversaire",
      match_card_layout: "compact_symmetric",
      compact_info_bar: true,
    });
    await ed.updateComplete;
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="show_form"]')).not.toBeNull();
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="show_venue"]')).not.toBeNull();

    ed._activeTab = "appearance";
    await ed.updateComplete;
    expect(ed.shadowRoot.querySelector('ha-form[data-form="logo"]')).toBeNull();
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="show_watermark"]')).not.toBeNull();
    expect(ed.shadowRoot.querySelector('ha-switch[data-config-key="colored_form"]')).not.toBeNull();
  });
});
