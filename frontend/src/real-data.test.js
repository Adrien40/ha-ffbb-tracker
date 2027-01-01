// @vitest-environment happy-dom
//
// Runs the card on a REAL capture of the FFBB Tracker sensors (Wonderligue,
// Poule A, 28 Nov 2026): 12 teams, 22 rounds, no bye. In this pool the FFBB
// spells many teams differently in the standings and in the calendar
// ("CHARLEVILLE MEZIERES" / "FLAMMES CAROLO BASKET ARDENNES", "ANGERS" /
// "ANGERS - UNION FEMININE  BASKET 49", "LYON ASVEL FEMININ" / "... - 1"):
// only the engagement ids tie them together.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import "./ha-ffbb-tracker-card.js";
import { findOpponentRank } from "./pure.js";

const FX = JSON.parse(readFileSync(resolve(process.cwd(), "src/fixtures/real-wonderligue.json"), "utf8"));
const SUFFIX = {
  nextOpponent: "prochain_match_adversaire",
  nextDate: "prochain_match_date",
  nextVenue: "prochain_match_terrain",
  lastOpponent: "dernier_match_adversaire",
  lastDate: "dernier_match_date",
  poule: "poule",
  rank: "classement",
};
const ID = (n) => `200000005334${n}`;
const standings = FX.rank.attributes.standings;
const calendar = FX.poule.attributes.calendar;

function statesWith(overrides = {}) {
  const out = {};
  for (const [key, suffix] of Object.entries(SUFFIX)) {
    out[`sensor.basket_landes_sasp_${suffix}`] = structuredClone(overrides[key] ?? FX[key]);
  }
  return out;
}

async function mount(config = {}, overrides = {}) {
  const Card = customElements.get("ffbb-tracker-card");
  const el = new Card();
  el.setConfig({ entity: "sensor.basket_landes_sasp_prochain_match_adversaire", ...config });
  el.hass = { language: "fr", locale: { language: "fr" }, config: { language: "fr" }, states: statesWith(overrides) };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

const text = (n) => n.textContent.replace(/\s+/g, " ").trim();
const popupHighlighted = (el) => [...el.shadowRoot.querySelectorAll(".standings-table tr.highlight-row")].map(text);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-28T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("real FFBB capture (Wonderligue, Poule A)", () => {
  it("every standings row and every calendar side carries an engagement id", () => {
    expect(standings).toHaveLength(12);
    expect(standings.every((r) => /^\d+$/.test(r.engagement_id))).toBe(true);
    expect(calendar).toHaveLength(22);
    expect(calendar.every((m) => m.home_engagement_id && m.away_engagement_id)).toBe(true);
  });

  it("the opponent's rank is found by id for all 22 matches, even when the names differ completely", () => {
    for (const m of calendar) {
      const oppId = m.is_home ? m.away_engagement_id : m.home_engagement_id;
      const expected = standings.find((r) => r.engagement_id === oppId).position;
      expect(findOpponentRank(oppId, standings), `round ${m.round}`).toBe(expected);
    }
    // The three cases a name comparison can never solve or easily mixes up:
    expect(findOpponentRank(ID("724"), standings)).toBe(3); // FLAMMES CAROLO BASKET ARDENNES = CHARLEVILLE MEZIERES
    expect(findOpponentRank(ID("732"), standings)).toBe(9); // "ANGERS - UNION FEMININE  BASKET 49" = ANGERS
    expect(findOpponentRank(ID("730"), standings)).toBe(5); // "LYON ASVEL FEMININ - 1" = LYON ASVEL FEMININ
  });

  it("match view: BLMA (home, tomorrow) is shown with both ranks, mine 2nd and theirs 1st", async () => {
    const el = await mount();
    const badges = [...el.shadowRoot.querySelectorAll(".rank-badge")].map(text);
    expect(el.shadowRoot.innerHTML).toContain("BLMA");
    expect(badges).toHaveLength(2);
    expect(badges.join("|")).toMatch(/1/);
    expect(badges.join("|")).toMatch(/2/);
  });

  it("standings popup highlights my row and the opponent's (BLMA), nobody else", async () => {
    const el = await mount();
    el.shadowRoot.querySelector(".rank-badge.clickable-badge").click();
    await el.updateComplete;
    const hl = popupHighlighted(el);
    expect(hl).toHaveLength(2);
    expect(hl.join("|")).toContain("BASKET LANDES SASP");
    expect(hl.join("|")).toContain("BLMA");
  });

  it("standings popup finds an opponent spelled differently in the calendar (FLAMMES CAROLO = CHARLEVILLE MEZIERES)", async () => {
    // The card takes the next match from the pool calendar, so the upcoming
    // match (round 10) must be moved to FLAMMES CAROLO there as well as in the
    // next-opponent sensor; overriding the sensor alone leaves BLMA as the
    // shown match.
    const poule = structuredClone(FX.poule);
    const next = poule.attributes.calendar.find((m) => !m.is_played);
    Object.assign(next, { away_team: "FLAMMES CAROLO BASKET ARDENNES", away_engagement_id: ID("724") });
    const el = await mount(
      {},
      {
        poule,
        nextOpponent: {
          state: "FLAMMES CAROLO BASKET ARDENNES",
          attributes: { ...FX.nextOpponent.attributes, opponent_engagement_id: ID("724") },
        },
      },
    );
    el.shadowRoot.querySelector(".rank-badge.clickable-badge").click();
    await el.updateComplete;
    const hl = popupHighlighted(el);
    expect(hl).toHaveLength(2);
    expect(hl.join("|")).toContain("CHARLEVILLE MEZIERES");
  });

  it("standings card highlights only my team", async () => {
    const el = await mount({ display_mode: "standings" });
    const hl = [...el.shadowRoot.querySelectorAll("tr.highlight-row")].map(text);
    expect(hl).toHaveLength(1);
    expect(hl[0]).toContain("BASKET LANDES SASP");
  });

  it("calendar popup: my 22 matches are highlighted, none is a bye, each opponent has a crest", async () => {
    const el = await mount();
    el.shadowRoot.querySelector(".header-round.clickable-round").click();
    await el.updateComplete;
    const rows = [...el.shadowRoot.querySelectorAll(".calendar-row")];
    expect(rows).toHaveLength(22);
    expect(rows.every((r) => r.classList.contains("highlight-row"))).toBe(true);
    expect(rows.some((r) => r.classList.contains("bye-row"))).toBe(false);
    for (const r of rows) {
      expect(r.querySelectorAll("img").length, text(r)).toBe(2);
    }
  });
});
