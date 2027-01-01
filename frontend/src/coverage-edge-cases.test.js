import { describe, it, expect } from "vitest";
import { Window } from "happy-dom";
import {
  computeViewModel,
  findCalendarIndex,
  findNextMatchIndex,
  findRecentUnplayedIndex,
  findStubEntity,
  formatDate,
  formResultOf,
  localizeFormSequence,
  localizeFormStreak,
  resolveEntities,
  sensorScoreToHomeAway,
  DEFAULT_FALLBACK_LOGO,
} from "./pure.js";

describe("100% coverage edge cases (pure helpers)", () => {
  it("formResultOf handles null, empty input, and 'L' without instanceLanguage", () => {
    expect(formResultOf(null)).toBe("draw");
    expect(formResultOf("")).toBe("draw");
    expect(formResultOf("L")).toBe("loss");
  });

  it("localizeFormSequence and localizeFormStreak fall back to original token when cardLetter is empty", () => {
    expect(localizeFormSequence("V-D", "fr", { win: "", loss: "L", draw: "D" })).toBe("V-L");
    expect(localizeFormStreak("2V", "fr", { win: "", loss: "L", draw: "D" })).toBe("2V");
  });

  it("findStubEntity handles hass without states", () => {
    expect(
      findStubEntity({ entities: { "sensor.a": { platform: "ffbb_tracker" } } }),
    ).toBe("");
  });

  it("resolveEntities falls back to slug when registry has no matching translation_key", () => {
    const states = { "sensor.my_team_poule": { entity_id: "sensor.my_team_poule", state: "Poule A" } };
    const registry = {
      "sensor.my_team_poule": { device_id: "dev1", platform: "ffbb_tracker", translation_key: "unmapped" },
    };
    const res = resolveEntities("sensor.my_team_poule", states, registry);
    expect(res?.poule?.state).toBe("Poule A");
  });

  it("sensorScoreToHomeAway returns non-string state unchanged", () => {
    expect(sensorScoreToHomeAway(null, {}, true)).toBeNull();
  });

  it("findRecentUnplayedIndex returns -1 for non-array input", () => {
    expect(findRecentUnplayedIndex(null)).toBe(-1);
  });

  it("findNextMatchIndex handles undated unplayed match", () => {
    expect(findNextMatchIndex([{ is_played: false }])).toBe(0);
  });

  it("findCalendarIndex handles row with null match_number", () => {
    expect(findCalendarIndex([{ match_number: null }], { matchNumber: "42" })).toBe(-1);
  });

  it("formatDate handles empty lang and invalid timeZone fallback", () => {
    expect(formatDate("2026-04-12T15:00:00Z", "")).not.toBeNull();
    expect(formatDate("2026-04-12T15:00:00Z", "", { timeZone: "Invalid/Zone" })).not.toBeNull();
  });

  it("computeViewModel handles home bye, away preview bye, and missing calendar team names", () => {
    const vmHomeBye = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "My Club", engagement_id: "100" } },
        nextOpponent: { state: "Exempt", attributes: { is_home: true, opponent_url: "https://example.com/opp" } },
        nextVenue: { state: "home", attributes: {} },
        nextDate: { state: "2026-04-12T15:00:00Z", attributes: { is_exempt: true } },
      },
      config: { entity: "sensor.my_club_poule" },
    });
    expect(vmHomeBye.isExempt).toBe(true);
    expect(vmHomeBye.rightUrl).toBeNull();

    const vmAwayPreviewBye = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "My Club", engagement_id: "100" } },
        nextOpponent: { state: "Exempt", attributes: { is_home: false } },
        nextVenue: { state: "away", attributes: {} },
        nextDate: { state: "2026-04-12T15:00:00Z", attributes: { is_exempt: true } },
      },
      config: { entity: "sensor.my_club_poule" },
      isPreview: true,
    });
    expect(vmAwayPreviewBye.rightRank).toBeTruthy();

    const vmMissingNames = computeViewModel({
      entities: {
        poule: {
          state: "Poule A",
          attributes: {
            team: "My Club",
            engagement_id: "100",
            calendar: [{ round: "1", date: "2026-04-12T15:00:00Z", is_home: true }],
          },
        },
      },
      config: { entity: "sensor.my_club_poule" },
      matchIndex: 0,
    });
    expect(vmMissingNames.opponentName).toBe("");
  });
});

describe("100% coverage edge cases (card, editor, standings-block)", () => {
  it("covers modal empty states, logo fallback idempotency, display toggles, and editor helpers", async () => {
    const win = new Window();
    globalThis.window = win;
    globalThis.document = win.document;
    globalThis.customElements = win.customElements;
    globalThis.HTMLElement = win.HTMLElement;
    globalThis.CustomEvent = win.CustomEvent;

    await import("./ha-ffbb-tracker-card.js");

    // 1. Card with minimal data, empty modals, hidden chrome, preview form, city-only venue
    const card = document.createElement("ffbb-tracker-card");
    card._selectCalendarMatch(0, false); // _config unset branch
    card.setConfig({
      entity: "sensor.test_poule",
      show_title: false,
      icon: "",
      show_watermark: false,
      show_header: false,
      logo_click_action: "",
      custom_accent_color: null,
    });
    card.preview = true;
    card.hass = {
      locale: { language: "en" },
      states: {
        "sensor.test_poule": {
          entity_id: "sensor.test_poule",
          state: "unknown",
          attributes: {
            team: "My Club",
            engagement_id: "100",
            calendar: [
              {
                home_team: "Exempt",
                away_team: "Other Team",
                is_exempt: true,
              },
              {
                home_team: "Other Team",
                away_team: "Exempt",
                is_exempt: true,
              },
              {
                round: "3",
                is_home: true,
              },
            ],
          },
        },
        "sensor.test_forme": {
          entity_id: "sensor.test_forme",
          state: "unknown",
          attributes: {},
        },
        "sensor.test_prochain_adversaire": {
          entity_id: "sensor.test_prochain_adversaire",
          state: "Rival",
          attributes: { gym_city: "Lyon" },
        },
        "sensor.test_classement": {
          entity_id: "sensor.test_classement",
          state: "1",
          attributes: { standings: [] },
        },
      },
    };
    document.body.appendChild(card);
    await card.updateComplete;

    // Click rank badges when hasStandingsData is false
    card.shadowRoot.querySelectorAll(".rank-badge").forEach((b) => b.click());
    expect(card._activeModal).toBeNull();

    // Logo @error when src already ends with DEFAULT_FALLBACK_LOGO
    const logoImg = card.shadowRoot.querySelector(".logo");
    if (logoImg) {
      logoImg.src = DEFAULT_FALLBACK_LOGO;
      logoImg.dispatchEvent(new win.Event("error"));
    }

    // Empty standings modal
    card._openModal("standings");
    await card.updateComplete;
    expect(card.shadowRoot.textContent).toContain("No standings");

    // Empty form modal
    card._openModal("form");
    await card.updateComplete;
    expect(card.shadowRoot.querySelector(".modal-empty-text")).not.toBeNull();

    // Calendar modal with unowned bye rows (home & away) + undated/unnamed row + logo @error
    card._openModal("calendar");
    await card.updateComplete;
    expect(card.shadowRoot.textContent).toContain("Bye");
    card.shadowRoot.querySelectorAll(".cal-mini-logo").forEach((img) => {
      img.src = DEFAULT_FALLBACK_LOGO;
      img.dispatchEvent(new win.Event("error"));
    });

    // Populated standings modal with rank fallback, empty rank, Exempt row, and standings logo @error
    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        "sensor.test_poule": {
          entity_id: "sensor.test_poule",
          state: "Poule A",
          attributes: { team: "My Club", engagement_id: "100", calendar: [] },
        },
        "sensor.test_classement": {
          entity_id: "sensor.test_classement",
          state: "1",
          attributes: {
            standings: [
              { rank: 1, team_name: "My Club", engagement_id: "100", points: 10 },
              { team_name: "Exempt", points: 0 },
            ],
          },
        },
      },
    };
    card.setConfig({ entity: "sensor.test_poule", show_title: true, icon: "", display_mode: "both" });
    card._openModal("standings");
    await card.updateComplete;
    expect(card.shadowRoot.textContent).toContain("Bye");
    card.shadowRoot.querySelectorAll(".col-team-logo").forEach((img) => {
      img.src = DEFAULT_FALLBACK_LOGO;
      img.dispatchEvent(new win.Event("error"));
    });

    // Empty calendar modal
    card._openModal("calendar");
    await card.updateComplete;
    expect(card.shadowRoot.textContent).toContain("No schedule");

    card.remove();

    // 2. Editor edge cases
    const editor = document.createElement("ffbb-tracker-card-editor");
    expect(editor._normalizeHex(null)).toBe("");
    expect(editor._schemaFieldNames(null).size).toBe(0);
    editor.hass = card.hass;
    editor.setConfig({ entity: "sensor.test_poule", custom_team_name: null });
    document.body.appendChild(editor);
    await editor.updateComplete;

    editor._valueChanged({ detail: { value: { title: null } } }, [{ name: "title" }]);
    editor._onSwitchChange("show_venue", false);
    const bannerImg = editor.shadowRoot.querySelector(".banner-logo");
    if (bannerImg) {
      bannerImg.src = DEFAULT_FALLBACK_LOGO;
      bannerImg.dispatchEvent(new win.Event("error"));
    }
    editor.remove();
  });
});
