// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from "vitest";
import { render } from "lit";
import { computeTeamStats, renderStatsBlock } from "./stats-block.js";
import "./ha-ffbb-tracker-card.js";

const t = (_key, fallback) => fallback;

function renderStats(overrides = {}) {
  const host = document.createElement("div");
  const template = renderStatsBlock({
    standings: [
      {
        engagement_id: "e1",
        position: 2,
        played: 4,
        wins: 3,
        losses: 1,
        draws: 0,
        points_for: 280,
        points_against: 240,
        points_diff: 40,
      },
    ],
    calendarMatches: [
      { home_engagement_id: "e1", away_engagement_id: "e2", is_home: true, is_played: true, score: "75 - 60", result: "win" },
      { home_engagement_id: "e3", away_engagement_id: "e1", is_home: false, is_played: true, score: "65 - 70", result: "win" },
      { home_engagement_id: "e1", away_engagement_id: "e4", is_home: true, is_played: true, score: "68 - 55", result: "win" },
      { home_engagement_id: "e5", away_engagement_id: "e1", is_home: false, is_played: true, score: "70 - 67", result: "loss" },
    ],
    poule: "Poule A",
    competition: "DMU13-2",
    teamId: "e1",
    accentColor: "#ff6b00",
    lang: "fr",
    t,
    ...overrides,
  });
  render(template, host);
  return host;
}

async function mountCard(configOverrides = {}, statesOverrides = {}) {
  const Card = customElements.get("ffbb-tracker-card");
  const el = new Card();
  el.setConfig({ entity: "sensor.team_poule", ...configOverrides });
  el.hass = {
    locale: { language: "fr-FR" },
    states: {
      "sensor.team_poule": {
        entity_id: "sensor.team_poule",
        state: "Poule A",
        attributes: {
          competition: "DMU13-2",
          team: "EQUIPE TEST",
          engagement_id: "e1",
          calendar: [
            { home_engagement_id: "e1", away_engagement_id: "e2", is_home: true, is_played: true, score: "80 - 50", result: "win" },
            { home_engagement_id: "e3", away_engagement_id: "e1", is_home: false, is_played: true, score: "45 - 59", result: "loss" },
          ],
        },
      },
      "sensor.team_classement": {
        entity_id: "sensor.team_classement",
        state: "3",
        attributes: {
          standings: [
            {
              engagement_id: "e1",
              position: 3,
              team_name: "EQUIPE TEST",
              played: 2,
              wins: 1,
              losses: 1,
              draws: 0,
              points_for: 139,
              points_against: 95,
              points_diff: 44,
            },
          ],
        },
      },
      ...statesOverrides,
    },
  };
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("stats-block.js computeTeamStats()", () => {
  it("reads official metrics from standings and computes home/away splits from calendar", () => {
    const stats = computeTeamStats({
      standings: [
        {
          engagement_id: "e1",
          played: 2,
          wins: 1,
          losses: 1,
          draws: 0,
          points_for: 139,
          points_against: 95,
          points_diff: 44,
        },
      ],
      calendarMatches: [
        { home_engagement_id: "e1", away_engagement_id: "e2", is_home: true, is_played: true, score: "80 - 40", result: "win" },
        { home_engagement_id: "e3", away_engagement_id: "e1", is_home: false, is_played: true, score: "55 - 59", result: "loss" },
        { home_engagement_id: "e1", away_engagement_id: "", is_home: true, is_played: true, is_exempt: true },
        { home_engagement_id: "e1", away_engagement_id: "e4", is_home: true, is_played: false },
      ],
      teamId: "e1",
    });

    expect(stats.hasData).toBe(true);
    expect(stats.winRate).toBe(50);
    expect(stats.pointsFor).toBe(139);
    expect(stats.pointsAgainst).toBe(95);
    expect(stats.pointsDiff).toBe(44);
    expect(stats.avgFor).toBe(69.5);
    expect(stats.avgAgainst).toBe(47.5);
    expect(stats.scoredRatio).toBe(59);
    expect(stats.concededRatio).toBe(41);
    expect(stats.home).toEqual({ played: 1, wins: 1, losses: 0, draws: 0 });
    expect(stats.away).toEqual({ played: 1, wins: 0, losses: 1, draws: 0 });
  });

  it("falls back to rankAttributes and calendar scores when standings lack points or row", () => {
    const stats = computeTeamStats({
      standings: [],
      rankAttributes: { played: 3, won: 1, lost: 1 },
      calendarMatches: [
        null,
        { home_team: "Exempt", away_team: "Team", is_played: true },
        { home_engagement_id: "e1", away_engagement_id: "e2", is_home: true, is_played: true, score: "70 - 60" },
        { home_engagement_id: "e3", away_engagement_id: "e1", is_home: false, is_played: true, score: "65 - 50" },
        { home_engagement_id: "e1", away_engagement_id: "e4", is_home: true, is_played: true, score: "55 - 55" },
        { home_engagement_id: "e1", away_engagement_id: "e5", is_home: true, is_played: false, score: "Forfait" },
        { home_engagement_id: "e1", away_engagement_id: "e6", is_home: true, is_played: true, score: "invalid" },
      ],
      teamId: "e1",
    });

    expect(stats.played).toBe(3);
    expect(stats.pointsFor).toBe(175);
    expect(stats.pointsAgainst).toBe(180);
    expect(stats.pointsDiff).toBe(-5);
    expect(stats.draws).toBe(1);
    expect(stats.home).toEqual({ played: 3, wins: 1, losses: 0, draws: 1 });
    expect(stats.away).toEqual({ played: 1, wins: 0, losses: 1, draws: 0 });
  });

  it("derives played/wins/losses completely from calendar when standings & rank attributes are absent", () => {
    const stats = computeTeamStats({
      calendarMatches: [
        { home_engagement_id: "e1", away_engagement_id: "e2", is_home: true, is_played: true, result: "win" },
        { home_engagement_id: "e3", away_engagement_id: "e1", is_home: false, is_played: true, result: "loss" },
        { home_engagement_id: "e1", away_engagement_id: "e4", is_home: true, is_played: true, result: "draw" },
      ],
      teamId: "e1",
    });

    expect(stats.played).toBe(3);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.draws).toBe(1);
    expect(stats.winRate).toBe(33);
    expect(stats.pointsFor).toBeNull();
    expect(stats.pointsAgainst).toBeNull();
    expect(stats.pointsDiff).toBeNull();
  });

  it("handles zero points totals and partial scored/conceded values cleanly", () => {
    const zeroPts = computeTeamStats({
      standings: [
        { engagement_id: "e1", played: 1, won: 0, lost: 1, points_for: 0, points_against: 0, points_diff: "bad" },
      ],
      teamId: "e1",
    });
    expect(zeroPts.scoredRatio).toBe(0);
    expect(zeroPts.concededRatio).toBe(0);
    expect(zeroPts.pointsDiff).toBe(0);

    const onlyFor = computeTeamStats({
      standings: [{ engagement_id: "e1", played: "", points_for: 50, points_against: null }],
      teamId: "e1",
    });
    expect(onlyFor.scoredRatio).toBe(100);
    expect(onlyFor.concededRatio).toBe(0);

    const onlyAgainst = computeTeamStats({
      standings: [{ engagement_id: "e1", played: false, points_for: null, points_against: 60 }],
      teamId: "e1",
    });
    expect(onlyAgainst.scoredRatio).toBe(0);
    expect(onlyAgainst.concededRatio).toBe(100);
    expect(onlyAgainst.winRate).toBeNull();

    const empty = computeTeamStats();
    expect(empty.hasData).toBe(false);
    expect(empty.home).toBeNull();
    expect(empty.away).toBeNull();
  });
});

describe("stats-block.js renderStatsBlock()", () => {
  it("renders dynamic SVG rings (in true SVG namespace) with accent colors and French decimals", () => {
    const host = renderStats();
    const card = host.querySelector("ha-card");
    expect(card.classList.contains("stats-card")).toBe(true);
    expect(card.querySelector(".stats-card-header").textContent).toContain("Team stats • Poule A");
    expect(card.querySelector(".stats-card-subtitle").textContent).toBe("DMU13-2");

    const gauges = [...card.querySelectorAll(".stat-gauge")];
    expect(gauges).toHaveLength(3);
    // Monochrome accent by default (coloredStats: false)
    expect(gauges[0].classList.contains("stat-gauge-accent")).toBe(true);
    expect(gauges[1].classList.contains("stat-gauge-accent")).toBe(true);
    expect(gauges[2].classList.contains("stat-gauge-accent")).toBe(true);
    expect(gauges[0].querySelector(".stat-ring-value").textContent.trim()).toBe("75%");
    expect(gauges[0].querySelector(".stat-ring-value").classList.contains("stat-value-accent")).toBe(true);
    expect(gauges[1].querySelector(".stat-ring-value").textContent.trim()).toBe("280");
    expect(gauges[1].querySelector(".stat-ring-value").classList.contains("stat-value-accent")).toBe(true);
    expect(gauges[2].querySelector(".stat-ring-value").textContent.trim()).toBe("240");
    expect(gauges[2].querySelector(".stat-ring-value").classList.contains("stat-value-accent")).toBe(false);

    // Every <circle> must be in the SVG namespace (no nested html`<circle>`) and have dynamic stroke-dashoffset
    const fills = [...card.querySelectorAll(".stat-ring-fill")];
    expect(fills).toHaveLength(3);
    for (const circle of fills) {
      expect(circle.namespaceURI).toBe("http://www.w3.org/2000/svg");
      expect(circle.classList.contains("is-empty")).toBe(false);
    }
    const circumference = 2 * Math.PI * 42;
    expect(Number(fills[0].getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference * 0.25, 1);
    expect(Number(fills[1].getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference * 0.46, 1);
    expect(Number(fills[2].getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference * 0.54, 1);

    const sublabels = [...card.querySelectorAll(".stat-gauge-sublabel")].map((s) => s.textContent.trim());
    expect(sublabels).toEqual(["(3W-1L)", "(70,0 / Game)", "(60,0 / Game)"]);

    const detailsRow = card.querySelector(".stats-details-row");
    expect(detailsRow.classList.contains("stats-details-aligned")).toBe(true);
    const labels = [...detailsRow.querySelectorAll(".stat-detail-label")].map((l) => l.textContent);
    expect(labels).toEqual(["Home / Away\u00a0:", "Points diff\u00a0:"]);
    const detailsText = detailsRow.textContent;
    expect(detailsText).toContain("+40");
    expect(detailsText).toContain("2W-0L/1W-1L");
    expect(card.querySelector(".stat-detail-sep")?.textContent).toBe("/");
    expect(detailsText).not.toContain("HOME");
    expect(detailsText).not.toContain("AWAY");
    expect(card.querySelector(".diff-pos")).not.toBeNull();
  });

  it("renders custom title, hidden icon, draw records, compact/spaced classes, semantic win colors, and English decimals", () => {
    const host = renderStats({
      title: "Datas U13",
      icon: "",
      poule: "unavailable",
      competition: "unknown",
      lang: "en",
      compact: true,
      spaced: true,
      coloredStats: true,
      standings: [
        {
          engagement_id: "e1",
          played: 2,
          wins: 0,
          losses: 1,
          draws: 1,
          points_for: 90,
          points_against: 110,
          points_diff: -20,
        },
      ],
      calendarMatches: [],
    });

    const card = host.querySelector("ha-card");
    expect(card.classList.contains("stats-compact")).toBe(true);
    expect(card.classList.contains("stats-spaced")).toBe(true);
    expect(card.querySelector(".stats-card-header ha-icon")).toBeNull();
    expect(card.querySelector(".stats-card-subtitle")).toBeNull();
    const sublabels = [...card.querySelectorAll(".stat-gauge-sublabel")].map((s) => s.textContent.trim());
    expect(sublabels).toEqual(["(0W-1D-1L)", "(45.0 / Game)", "(55.0 / Game)"]);
    expect(card.querySelector(".stat-gauge")?.classList.contains("stat-gauge-win-neg")).toBe(true);
    expect(card.querySelectorAll(".stat-gauge")[2]?.classList.contains("stat-gauge-neutral")).toBe(true);
    expect(card.querySelector(".stats-details-row")?.classList.contains("stats-details-aligned")).toBe(false);
    expect(card.querySelector(".stat-detail-label")?.textContent).toBe("Points diff:");
    expect(card.querySelector(".diff-neg").textContent.trim()).toBe("-20");
    // 0% win rate marks the win ring empty while points rings stay filled
    const fills = [...card.querySelectorAll(".stat-ring-fill")];
    expect(fills[0].classList.contains("is-empty")).toBe(true);
    expect(fills[1].classList.contains("is-empty")).toBe(false);

    // >50% -> green, 50% -> accent orange when coloredStats is true
    const posHost = renderStats({ coloredStats: true });
    expect(posHost.querySelector(".stat-gauge")?.classList.contains("stat-gauge-win-pos")).toBe(true);

    const evenHost = renderStats({
      coloredStats: true,
      standings: [{ engagement_id: "e1", played: 2, wins: 1, losses: 1, points_for: 100, points_against: 90, points_diff: 10 }],
      calendarMatches: [],
    });
    expect(evenHost.querySelector(".stat-gauge")?.classList.contains("stat-gauge-accent")).toBe(true);
  });

  it("renders empty-state text when no stats are available and hides details when showDetails is false", () => {
    const emptyHost = renderStats({ standings: [], calendarMatches: [], accentColor: "" });
    expect(emptyHost.querySelector(".stats-empty-text")).not.toBeNull();

    const noDetailsHost = renderStats({ showDetails: false });
    expect(noDetailsHost.querySelector(".stats-details-row")).toBeNull();
    expect([...noDetailsHost.querySelectorAll(".stat-gauge-sublabel")].map((s) => s.textContent.trim())).toEqual([
      "(3W-1L)",
    ]);

    const zeroDiffHost = renderStats({
      standings: [{ engagement_id: "e1", played: 1, wins: 0, losses: 1, points_for: 0, points_against: 0, points_diff: 0 }],
      calendarMatches: [],
    });
    const diffVal = zeroDiffHost.querySelectorAll(".stats-details-row .stat-detail-value")[0];
    expect(diffVal.textContent.trim()).toBe("0");
    expect(diffVal.classList.contains("diff-pos")).toBe(false);
    expect(diffVal.classList.contains("diff-neg")).toBe(false);

    const partialDashHost = renderStats({
      standings: [],
      calendarMatches: [{ home_engagement_id: "e1", away_engagement_id: "e2", is_home: true, is_played: true, result: "win" }],
    });
    const values = [...partialDashHost.querySelectorAll(".stat-ring-value")].map((v) => v.textContent.trim());
    expect(values).toEqual(["100%", "-", "-"]);
    expect(partialDashHost.querySelectorAll(".stat-detail-chip")).toHaveLength(1);
    expect(partialDashHost.querySelector(".stat-detail-value").textContent.trim()).toBe("1W-0L/-");

    const awayOnlyHost = renderStats({
      standings: [],
      calendarMatches: [{ home_engagement_id: "e2", away_engagement_id: "e1", is_home: false, is_played: true, result: "loss" }],
    });
    expect(awayOnlyHost.querySelector(".stat-detail-value").textContent.trim()).toBe("-/0W-1L");
  });
});

describe("ffbb-tracker-card integration with 3 visible cards", () => {
  it("renders standalone stats card without compact/spaced classes when only show_stats_card is enabled", async () => {
    const el = await mountCard({
      show_match_card: false,
      show_stats_card: true,
      show_standings_card: false,
    });
    const cards = [...el.shadowRoot.querySelectorAll("ha-card")];
    expect(cards).toHaveLength(1);
    expect(cards[0].classList.contains("stats-card")).toBe(true);
    expect(cards[0].classList.contains("stats-compact")).toBe(false);
    expect(cards[0].classList.contains("stats-spaced")).toBe(false);
  });

  it("renders Match -> Datas -> Standings in order when all 3 cards are enabled", async () => {
    const el = await mountCard({
      show_match_card: true,
      show_stats_card: true,
      show_standings_card: true,
    });
    const cards = [...el.shadowRoot.querySelectorAll("ha-card")];
    expect(cards).toHaveLength(3);
    expect(cards[0].classList.contains("stats-card")).toBe(false);
    expect(cards[0].classList.contains("standings-card")).toBe(false);
    expect(cards[1].classList.contains("stats-card")).toBe(true);
    expect(cards[1].classList.contains("stats-spaced")).toBe(true);
    expect(cards[2].classList.contains("standings-card")).toBe(true);
    expect(cards[2].classList.contains("standings-compact")).toBe(true);
  });

  it("renders warning card when all 3 sub-cards are explicitly disabled", async () => {
    const el = await mountCard({
      show_match_card: false,
      show_stats_card: false,
      show_standings_card: false,
    });
    const warn = el.shadowRoot.querySelector("ha-card.card-warning");
    expect(warn).not.toBeNull();
    expect(warn.textContent).toContain("Aucune carte sélectionnée");
  });
});
