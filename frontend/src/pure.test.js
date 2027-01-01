import { describe, it, expect, vi } from "vitest";
import {
  validStateOrEmpty,
  localizeFormStreak,
  localizeFormSequence,
  formResultOf,
  FORM_LETTERS,
  isByeTeamName,
  engagementId,
  findStandingById,
  calendarRowSides,
  sortCalendarByRound,
  findOpponentRank,
  formatRank,
  extractCalendarMatches,
  sanitizeUrl,
  isToday,
  isWithinDPlusOne,
  isAtOrAfterDMinusOne,
  computeIsPostMatch,
  findRecentUnplayedIndex,
  findUrlInStandings,
  resolveEntities,
  sortStandings,
  resolveAccentColor,
  formatDate,
  findTeamUrl,
  computeViewModel,
  resolveHour12,
  isValidCssColor,
  resolveCalendarTeamLogo,
  DEFAULT_FALLBACK_LOGO,
  EMBEDDED_FALLBACK_LOGO,
  resolveFallbackLogo,
  applyLegacyDisplayMode,
  resolveDisplayMode,
  resolveVisibleCards,
  estimateCardSize,
  splitScore,
  sensorScoreToHomeAway,
} from "./pure.js";
import { getTranslations, translate } from "./translations.js";

describe("resolveEntities", () => {
  it("returns null without a selected entity or without states", () => {
    expect(resolveEntities(null, { "sensor.x_next_match_date": {} })).toBeNull();
    expect(resolveEntities("sensor.x_next_match_date", null)).toBeNull();
  });

  it("derives the prefix from a recognized French suffix and resolves siblings", () => {
    const states = {
      "sensor.basket_landes_prochain_match_adversaire": { state: "US Mont-de-Marsan" },
      "sensor.basket_landes_classement": { state: "3" },
      "binary_sensor.basket_landes_match_en_cours": { state: "off" },
    };
    const entities = resolveEntities("sensor.basket_landes_prochain_match_adversaire", states);
    expect(entities.nextOpponent.state).toBe("US Mont-de-Marsan");
    expect(entities.rank.state).toBe("3");
    expect(entities.matchInProgress.state).toBe("off");
  });

  it("derives the prefix from a recognized English suffix", () => {
    const states = {
      "sensor.basket_landes_next_match_opponent": { state: "US Mont-de-Marsan" },
      "sensor.basket_landes_rank": { state: "3" },
    };
    const entities = resolveEntities("sensor.basket_landes_next_match_opponent", states);
    expect(entities.nextOpponent.state).toBe("US Mont-de-Marsan");
    expect(entities.rank.state).toBe("3");
  });

  it("returns nulls for sensors that don't exist in states, without throwing", () => {
    const entities = resolveEntities("sensor.basket_landes_next_match_opponent", {});
    expect(entities.nextOpponent).toBeNull();
    expect(entities.poule).toBeNull();
  });

  it("falls back to a generic last-underscore split for an unrecognized suffix", () => {
    const states = {
      "sensor.basket_landes_something_weird": {},
      "sensor.basket_landes_classement": { state: "5" },
    };
    const entities = resolveEntities("sensor.basket_landes_something_weird", states);
    expect(entities.rank).toBeNull();
  });
});

describe("formatRank", () => {
  it("returns null for missing, empty, or non-numeric input", () => {
    expect(formatRank(null, "en")).toBeNull();
    expect(formatRank(undefined, "en")).toBeNull();
    expect(formatRank("", "en")).toBeNull();
    expect(formatRank("abc", "en")).toBeNull();
  });

  it("returns null for zero or negative ranks", () => {
    expect(formatRank(0, "en")).toBeNull();
    expect(formatRank(-3, "en")).toBeNull();
  });

  it("returns null for whitespace-only strings and booleans", () => {
    expect(formatRank("   ", "fr")).toBeNull();
    expect(formatRank("   ", "en")).toBeNull();
    expect(formatRank(true, "en")).toBeNull();
    expect(formatRank(false, "fr")).toBeNull();
  });

  it("formats French ordinals", () => {
    expect(formatRank(1, "fr")).toBe("1er");
    expect(formatRank(2, "fr")).toBe("2e");
    expect(formatRank(11, "fr")).toBe("11e");
    expect(formatRank(21, "fr")).toBe("21e");
  });

  it("formats English ordinals, including 11th/12th/13th exceptions", () => {
    expect(formatRank(1, "en")).toBe("1st");
    expect(formatRank(2, "en")).toBe("2nd");
    expect(formatRank(3, "en")).toBe("3rd");
    expect(formatRank(4, "en")).toBe("4th");
    expect(formatRank(11, "en")).toBe("11th");
    expect(formatRank(12, "en")).toBe("12th");
    expect(formatRank(13, "en")).toBe("13th");
    expect(formatRank(21, "en")).toBe("21st");
    expect(formatRank(22, "en")).toBe("22nd");
    expect(formatRank(23, "en")).toBe("23rd");
    expect(formatRank(111, "en")).toBe("111th");
  });

  it("accepts numeric strings, same as sensor state", () => {
    expect(formatRank("5", "en")).toBe("5th");
  });
});

describe("splitScore", () => {
  it("puts the home number first as 'my' when isHome is true", () => {
    expect(splitScore("51 - 46", true)).toEqual({ my: "51", opponent: "46", mineFirst: true });
  });

  it("puts the away number first as 'my' when isHome is false (the home number is the opponent's)", () => {
    expect(splitScore("51 - 46", false)).toEqual({ my: "46", opponent: "51", mineFirst: false });
  });

  it("tolerates extra/missing whitespace around the dash", () => {
    expect(splitScore("80-75", true)).toEqual({ my: "80", opponent: "75", mineFirst: true });
    expect(splitScore("80   -   75", true)).toEqual({ my: "80", opponent: "75", mineFirst: true });
  });

  it("returns null for anything that isn't a clean 'NN - NN' score (walkover, missing score, non-string)", () => {
    expect(splitScore("-", true)).toBeNull();
    expect(splitScore("", true)).toBeNull();
    expect(splitScore(undefined, true)).toBeNull();
    expect(splitScore(null, true)).toBeNull();
    expect(splitScore("Forfeit", true)).toBeNull();
    expect(splitScore("20 - 0 (forfait)", true)).toBeNull();
  });
});

describe("extractCalendarMatches", () => {
  const match1 = { round: 1 };
  const match2 = { round: 2 };

  it("prefers the poule sensor's calendar attribute", () => {
    const entities = { poule: { attributes: { calendar: [match1] } } };
    expect(extractCalendarMatches(entities, null)).toEqual([match1]);
  });

  it("falls back to the next-match sensor", () => {
    const entities = { poule: {}, nextDate: { attributes: { matches: [match2] } } };
    expect(extractCalendarMatches(entities, null)).toEqual([match2]);
  });

  it("falls back to the rank sensor", () => {
    const entities = { rank: { attributes: { calendar: [match1] } } };
    expect(extractCalendarMatches(entities, null)).toEqual([match1]);
  });

  it("falls back to the configured entity itself as a last resort", () => {
    const configuredEntity = { attributes: { calendar: [match1, match2] } };
    expect(extractCalendarMatches({}, configuredEntity)).toEqual([match1, match2]);
  });

  it("skips empty arrays and keeps looking", () => {
    const entities = { poule: { attributes: { calendar: [] } }, rank: { attributes: { matches: [match1] } } };
    expect(extractCalendarMatches(entities, null)).toEqual([match1]);
  });

  it("returns an empty array when nothing has calendar data", () => {
    expect(extractCalendarMatches({}, null)).toEqual([]);
  });
});

describe("sanitizeUrl", () => {
  it("accepts absolute http(s) URLs", () => {
    expect(sanitizeUrl("https://competitions.ffbb.com/equipes/123")).toBe(
      "https://competitions.ffbb.com/equipes/123"
    );
    expect(sanitizeUrl("http://example.com")).toBe("http://example.com");
  });

  it("resolves site-relative paths against competitions.ffbb.com", () => {
    expect(sanitizeUrl("/equipes/123")).toBe("https://competitions.ffbb.com/equipes/123");
  });

  it("trims surrounding whitespace", () => {
    expect(sanitizeUrl("  https://example.com  ")).toBe("https://example.com");
  });

  it("rejects unsafe or unrecognized schemes", () => {
    expect(sanitizeUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeUrl("ftp://example.com")).toBeNull();
  });

  it("rejects non-string or empty input", () => {
    expect(sanitizeUrl(null)).toBeNull();
    expect(sanitizeUrl(undefined)).toBeNull();
    expect(sanitizeUrl("")).toBeNull();
    expect(sanitizeUrl(42)).toBeNull();
  });
});

describe("isToday", () => {
  it("returns true when date is today in local time", () => {
    const now = new Date("2026-09-18T14:30:00");
    expect(isToday("2026-09-18T20:00:00", now)).toBe(true);
  });

  it("returns false for yesterday or tomorrow", () => {
    const now = new Date("2026-09-18T14:30:00");
    expect(isToday("2026-09-17T20:00:00", now)).toBe(false);
    expect(isToday("2026-09-19T20:00:00", now)).toBe(false);
  });

  it("returns false for missing, invalid, or unavailable dates", () => {
    expect(isToday(null)).toBe(false);
    expect(isToday("unavailable")).toBe(false);
    expect(isToday("not-a-real-date")).toBe(false);
  });
});

describe("isWithinDPlusOne", () => {
  const matchDate = "2026-09-12T20:00:00";

  it("returns true on game day after start", () => {
    const now = new Date("2026-09-12T22:30:00");
    expect(isWithinDPlusOne(matchDate, now)).toBe(true);
  });

  it("returns true throughout D+1", () => {
    const nowMid = new Date("2026-09-13T14:00:00");
    const nowEnd = new Date("2026-09-13T23:59:59");
    expect(isWithinDPlusOne(matchDate, nowMid)).toBe(true);
    expect(isWithinDPlusOne(matchDate, nowEnd)).toBe(true);
  });

  it("returns false as soon as D+2 starts at midnight", () => {
    const nowD2 = new Date("2026-09-14T00:00:00");
    expect(isWithinDPlusOne(matchDate, nowD2)).toBe(false);
  });

  it("returns false for invalid or missing dates", () => {
    expect(isWithinDPlusOne(null)).toBe(false);
    expect(isWithinDPlusOne("unavailable")).toBe(false);
    expect(isWithinDPlusOne("not-a-real-date")).toBe(false);
  });
});

describe("isAtOrAfterDMinusOne", () => {
  const nextMatchDate = "2026-09-19T20:00:00";

  it("returns false prior to D-1 midnight", () => {
    const nowThu = new Date("2026-09-17T23:59:59");
    expect(isAtOrAfterDMinusOne(nextMatchDate, nowThu)).toBe(false);
  });

  it("returns true from D-1 midnight onward", () => {
    const nowFriStart = new Date("2026-09-18T00:00:00");
    const nowFriNoon = new Date("2026-09-18T12:00:00");
    const nowSatGame = new Date("2026-09-19T18:00:00");
    expect(isAtOrAfterDMinusOne(nextMatchDate, nowFriStart)).toBe(true);
    expect(isAtOrAfterDMinusOne(nextMatchDate, nowFriNoon)).toBe(true);
    expect(isAtOrAfterDMinusOne(nextMatchDate, nowSatGame)).toBe(true);
  });

  it("returns false for a truthy but unparseable date, same guard as isWithinDPlusOne", () => {
    expect(isAtOrAfterDMinusOne("not-a-real-date")).toBe(false);
  });
});

describe("computeIsPostMatch", () => {
  it("auto: a stale (postponed) next match does not hide the last played match", () => {
    expect(
      computeIsPostMatch({
        defaultView: "auto",
        lastDate: "2026-11-07T18:00:00Z",
        hasLastScore: true,
        hasLastMatch: true,
        nextDate: "2026-10-17T18:00:00Z",
        hasNextMatch: true,
        nextIsStale: true,
        now: new Date("2026-11-21T10:00:00Z"),
      }),
    ).toBe(true);
  });

  it("last: a stale next match is not treated as imminent", () => {
    expect(
      computeIsPostMatch({
        defaultView: "last",
        lastDate: "2026-11-07T18:00:00Z",
        hasLastScore: true,
        hasLastMatch: true,
        nextDate: "2026-10-17T18:00:00Z",
        hasNextMatch: true,
        nextIsStale: true,
        now: new Date("2026-11-21T10:00:00Z"),
      }),
    ).toBe(true);
  });

  const lastDate = "2026-09-12T20:00:00";
  const nextDate = "2026-09-19T20:00:00";

  it("returns false if match is in progress regardless of mode", () => {
    expect(
      computeIsPostMatch({
        isLive: true,
        defaultView: "last",
        hasLastScore: true,
      })
    ).toBe(false);
  });

  it("returns false if hasLastMatch is explicitly false", () => {
    expect(
      computeIsPostMatch({
        defaultView: "last",
        hasLastScore: true,
        hasLastMatch: false,
      })
    ).toBe(false);
  });

  it("returns false for defaultView = 'last' when there's no last score to show", () => {
    expect(
      computeIsPostMatch({
        defaultView: "last",
        hasLastScore: false,
        lastDate,
      })
    ).toBe(false);
  });

  it("prioritizes manualView when provided", () => {
    expect(computeIsPostMatch({ manualView: "last" })).toBe(true);
    expect(computeIsPostMatch({ manualView: "next" })).toBe(false);
  });

  it("handles defaultView = 'next'", () => {
    expect(
      computeIsPostMatch({
        defaultView: "next",
        hasLastScore: true,
        lastDate,
        now: new Date("2026-09-13T10:00:00"),
      })
    ).toBe(false);
  });

  it("handles defaultView = 'auto' across D+1 boundary", () => {
    expect(
      computeIsPostMatch({
        defaultView: "auto",
        hasLastScore: true,
        lastDate,
        now: new Date("2026-09-13T18:00:00"),
      })
    ).toBe(true);

    expect(
      computeIsPostMatch({
        defaultView: "auto",
        hasLastScore: true,
        lastDate,
        now: new Date("2026-09-14T08:00:00"),
      })
    ).toBe(false);
  });

  it("handles defaultView = 'last' with switch at D-1", () => {
    expect(
      computeIsPostMatch({
        defaultView: "last",
        hasLastScore: true,
        lastDate,
        nextDate,
        hasNextMatch: true,
        now: new Date("2026-09-16T15:00:00"),
      })
    ).toBe(true);

    expect(
      computeIsPostMatch({
        defaultView: "last",
        hasLastScore: true,
        lastDate,
        nextDate,
        hasNextMatch: true,
        now: new Date("2026-09-18T00:05:00"),
      })
    ).toBe(false);

    expect(
      computeIsPostMatch({
        defaultView: "last",
        hasLastScore: true,
        lastDate,
        nextDate: null,
        hasNextMatch: false,
        now: new Date("2026-09-18T10:00:00"),
      })
    ).toBe(true);
  });
});

describe("sortStandings", () => {
  it("sorts string positions numerically rather than alphabetically", () => {
    const raw = [
      { position: "1", team_name: "Team A" },
      { position: "10", team_name: "Team J" },
      { position: "11", team_name: "Team K" },
      { position: "12", team_name: "Team L" },
      { position: "2", team_name: "Team B" },
      { position: "3", team_name: "Team C" },
    ];

    const sorted = sortStandings(raw);

    expect(sorted.map((item) => item.position)).toEqual(["1", "2", "3", "10", "11", "12"]);
  });

  it("falls back to the rank property when position is absent", () => {
    const raw = [
      { rank: "9", team_name: "Team 9" },
      { rank: "2", team_name: "Team 2" },
      { rank: "10", team_name: "Team 10" },
    ];

    const sorted = sortStandings(raw);
    expect(sorted.map((item) => item.rank)).toEqual(["2", "9", "10"]);
  });

  it("pushes unranked or invalid rows to the bottom", () => {
    const raw = [
      { position: "5", team_name: "Team 5" },
      { team_name: "Unranked Team" },
      { position: "1", team_name: "Team 1" },
      { position: "invalid", team_name: "Invalid Pos" },
    ];

    const sorted = sortStandings(raw);
    expect(sorted[0].team_name).toBe("Team 1");
    expect(sorted[1].team_name).toBe("Team 5");
  });

  it("returns an empty array when given null, undefined or non-array", () => {
    expect(sortStandings(null)).toEqual([]);
    expect(sortStandings(undefined)).toEqual([]);
    expect(sortStandings([])).toEqual([]);
  });
});

describe("resolveAccentColor", () => {
  it("returns default basketball orange when mode is default or missing", () => {
    expect(resolveAccentColor({})).toBe("#ff6b00");
    expect(resolveAccentColor({ accent_color: "default" })).toBe("#ff6b00");
  });

  it("returns theme CSS variable when mode is theme", () => {
    expect(resolveAccentColor({ accent_color: "theme" })).toBe("var(--primary-color)");
  });

  it("returns custom color when mode is custom and color is provided", () => {
    expect(resolveAccentColor({ accent_color: "custom", custom_accent_color: " #03a9f4 " })).toBe("#03a9f4");
  });

  it("falls back to orange if custom mode has empty string", () => {
    expect(resolveAccentColor({ accent_color: "custom", custom_accent_color: "   " })).toBe("#ff6b00");
  });
});

describe("formatDate", () => {
  it("returns null for missing, unknown or unavailable date", () => {
    expect(formatDate(null)).toBeNull();
    expect(formatDate("unknown")).toBeNull();
    expect(formatDate("unavailable")).toBeNull();
    expect(formatDate("not-a-real-date")).toBeNull();
  });

  it("formats valid ISO dates", () => {
    const formatted = formatDate("2026-09-12T20:00:00", "fr");
    expect(formatted).not.toBeNull();
    expect(formatted.weekday).toBeDefined();
    expect(formatted.day).toBeDefined();
    expect(formatted.time).toBeDefined();
  });
});

describe("findTeamUrl", () => {
  const selectedEntity = {
    attributes: { team_url: "https://ffbb.com/selected-team" },
  };
  const opponentSensor = {
    attributes: {
      team_url: "https://ffbb.com/my-club-team",
      opponent_url: "https://ffbb.com/opponent-team",
    },
  };
  const pouleEntity = {
    attributes: { url: "https://competitions.ffbb.com/poule/200000003060032" },
  };

  it("resolves home team url from opponent sensor first", () => {
    const url = findTeamUrl({
      isHome: true,
      opponentSensor,
      entities: { poule: pouleEntity },
    });
    expect(url).toBe("https://ffbb.com/my-club-team");
  });

  it("never returns poule url for my team even if opponent sensor lacks team_url", () => {
    const url = findTeamUrl({
      isHome: true,
      entities: { poule: pouleEntity },
    });
    expect(url).toBeNull();
  });

  it("resolves home team url from selected entity when opponent sensor lacks it", () => {
    const url = findTeamUrl({ isHome: true, selectedEntity });
    expect(url).toBe("https://ffbb.com/selected-team");
  });

  it("resolves away team url from opponent sensor", () => {
    const url = findTeamUrl({ isHome: false, opponentSensor });
    expect(url).toBe("https://ffbb.com/opponent-team");
  });

  it("falls back to the standings row (by engagement id) for the home team when no direct attribute has a url", () => {
    const standings = [{ team_name: "Basket Landes", engagement_id: "e1", team_url: "https://ffbb.com/from-standings-home" }];
    const url = findTeamUrl({
      isHome: true,
      teamId: "e1",
      entities: { rank: { attributes: { standings } } },
    });
    expect(url).toBe("https://ffbb.com/from-standings-home");
  });

  it("falls back to the standings row (by engagement id) for the away team when no direct attribute has a url", () => {
    const standings = [{ team_name: "AS Dax", engagement_id: "e2", url: "https://ffbb.com/from-standings-away" }];
    const url = findTeamUrl({
      isHome: false,
      teamId: "e2",
      entities: { rank: { attributes: { standings } } },
    });
    expect(url).toBe("https://ffbb.com/from-standings-away");
  });
});

describe("computeViewModel", () => {
  const baseEntities = {
    nextOpponent: { state: "US Mont-de-Marsan", attributes: { team_logo_url: "/logo1.png", opponent_logo_url: "/logo2.png" } },
    nextDate: { state: "2026-09-19T20:00:00", attributes: { round: "2" } },
    nextLocation: { attributes: { gym_name: "Gymnase A", gym_city: "Dax" } },
    nextVenue: { state: "home" },
    lastScore: { state: "80 - 75" },
    lastResult: { state: "win" },
    lastOpponent: { state: "AS Dax" },
    lastDate: { state: "2026-09-12T20:00:00", attributes: { round: "1" } },
    poule: { state: "Poule B", attributes: { team: "Basket Landes", competition: "Wonderligue" } },
    rank: { state: "1", attributes: { standings: [{ team_name: "Basket Landes", position: 1 }] } },
    form: { state: "V-V-D-V-N", attributes: { current_streak: "2V" } },
    matchInProgress: { state: "off" },
  };

  const baseConfig = {
    entity: "sensor.basket_landes_prochain_match_adversaire",
    show_title: true,
    show_header: true,
    show_rank: true,
    show_form: true,
    show_venue: true,
    show_watermark: true,
    default_match_view: "next",
  };

  it("computes pre-match view model accurately", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: baseConfig,
      lang: "fr",
      now: new Date("2026-09-15T10:00:00"),
    });

    expect(vm.isPostMatch).toBe(false);
    expect(vm.isLive).toBe(false);
    expect(vm.isGameDay).toBe(false);
    expect(vm.teamName).toBe("Basket Landes");
    expect(vm.opponentName).toBe("US Mont-de-Marsan");
    expect(vm.leftName).toBe("Basket Landes");
    expect(vm.rightName).toBe("US Mont-de-Marsan");
    expect(vm.roundNumber).toBe("2");
    expect(vm.leftRank).toBe("1er");
  });

  it("flags isGameDay as true when upcoming match is scheduled today", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: baseConfig,
      lang: "fr",
      now: new Date("2026-09-19T08:00:00"),
    });

    expect(vm.isGameDay).toBe(true);
  });

  it("computes post-match score and outcome when forced or active", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: { ...baseConfig, default_match_view: "last" },
      lang: "fr",
      now: new Date("2026-09-13T10:00:00"),
    });

    expect(vm.isPostMatch).toBe(true);
    expect(vm.roundNumber).toBe("1");
    expect(vm.canToggleView).toBe(true);
  });

  it("handles live match state overriding other views", () => {
    const liveEntities = {
      ...baseEntities,
      matchInProgress: { state: "on" },
    };

    const vm = computeViewModel({
      entities: liveEntities,
      config: baseConfig,
      lang: "fr",
    });

    expect(vm.isLive).toBe(true);
    expect(vm.isPostMatch).toBe(false);
    expect(vm.canToggleView).toBe(true);
  });

  it("applies preview fallbacks when isPreview is enabled", () => {
    const minimalEntities = {
      poule: { attributes: { team: "Custom Team" } },
      nextVenue: { state: "home" },
    };

    const vm = computeViewModel({
      entities: minimalEntities,
      config: baseConfig,
      isPreview: true,
      lang: "fr",
      // The preview's form uses the card's own letters (French here).
      t: (key, fallback) => translate(getTranslations("fr"), key, fallback),
    });

    expect(vm.displayFormSequence).toBe("V-V-D-V-N");
    expect(vm.leftRank).toBe("2e");
    expect(vm.rightRank).toBe("5e");
  });

  it("preview fallbacks are mirrored for an away fixture (isHome: false)", () => {
    const minimalEntities = {
      poule: { attributes: { team: "Custom Team" } },
      nextVenue: { state: "away" }, // not "home" -> isHome resolves to false
    };

    const vm = computeViewModel({
      entities: minimalEntities,
      config: baseConfig,
      isPreview: true,
      lang: "fr",
    });

    expect(vm.leftRank).toBe("5e");
    expect(vm.rightRank).toBe("2e");
  });

  it("preview mode does not override a rank that real entity data already provides", () => {
    const entitiesWithRealRank = {
      poule: { attributes: { team: "Custom Team" } },
      nextVenue: { state: "home" },
      rank: { state: "7", attributes: {} },
    };

    const vm = computeViewModel({
      entities: entitiesWithRealRank,
      config: baseConfig,
      isPreview: true,
      lang: "fr",
    });

    // The real rank ("7e") is used, not the preview placeholder ("2e").
    expect(vm.leftRank).toBe("7e");
  });

  it("respects custom team name override", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: { ...baseConfig, custom_team_name: "Équipe 1" },
      lang: "fr",
    });

    expect(vm.teamName).toBe("Équipe 1");
  });
});


// ---------------------------------------------------------------------------
// Regression tests added with the v0.1.5 fixes. Everything above this line is
// the original v0.1.0 suite, kept intact.
// ---------------------------------------------------------------------------

describe("computeViewModel default title", () => {
  const entities = {
    nextOpponent: { state: "US Mont-de-Marsan", attributes: {} },
    nextDate: { state: "2099-01-10T20:00:00", attributes: {} },
    lastScore: { state: "80 - 75", attributes: {} },
    lastOpponent: { state: "AS Dax", attributes: {} },
    lastDate: { state: "2026-09-12T20:00:00", attributes: {} },
    poule: { state: "Poule B", attributes: { team: "Basket Landes" } },
    matchInProgress: { state: "off" },
  };
  const now = new Date("2026-09-19T10:00:00");
  const run = (over = {}, t = undefined) =>
    computeViewModel({ entities, config: { entity: "sensor.x" }, lang: "en", now, ...(t ? { t } : {}), ...over });

  it("is 'Next match' on the upcoming-match view", () => {
    expect(run({ manualView: "next" }).titleText).toBe("Next match");
  });

  it("is 'Last match' on the last-match view", () => {
    expect(run({ manualView: "last" }).titleText).toBe("Last match");
  });

  it("is 'Live match' when a match is in progress", () => {
    const live = { ...entities, matchInProgress: { state: "on" } };
    expect(run({ entities: live }).titleText).toBe("Live match");
  });

  it("a configured title is shown as a prefix in front of the dynamic status, in every view", () => {
    expect(run({ manualView: "last", config: { entity: "sensor.x", title: "  Mon titre " } }).titleText).toBe("Mon titre • Last match");
    expect(run({ manualView: "next", config: { entity: "sensor.x", title: "Mon titre" } }).titleText).toBe("Mon titre • Next match");
    const live = { ...entities, matchInProgress: { state: "on" } };
    expect(run({ entities: live, config: { entity: "sensor.x", title: "Mon titre" } }).titleText).toBe("Mon titre • Live match");
  });

  it("with no configured title, is just the dynamic status (unchanged, no dangling separator)", () => {
    expect(run({ manualView: "last" }).titleText).toBe("Last match");
  });

  it("uses real translations: fr.json defines live_title / last_title", () => {
    const fr = getTranslations("fr");
    const t = (k, f = "") => translate(fr, k, f);
    expect(run({ manualView: "last", lang: "fr" }, t).titleText).toBe("Dernier match");
    const live = { ...entities, matchInProgress: { state: "on" } };
    expect(run({ entities: live, lang: "fr" }, t).titleText).toBe("Match en direct");
  });
});

describe("resolveHour12 (follows the Home Assistant profile setting)", () => {
  it('"12" and "24" force the format whatever the language', () => {
    expect(resolveHour12("12", "fr")).toBe(true);
    expect(resolveHour12("24", "en-US")).toBe(false);
  });

  it("accepts the enum-style aliases am_pm / twenty_four", () => {
    expect(resolveHour12("am_pm", "fr")).toBe(true);
    expect(resolveHour12("twenty_four", "en-US")).toBe(false);
  });

  it('"language" (and a missing setting) follow the convention of the language', () => {
    expect(resolveHour12("language", "en-US")).toBe(true);
    expect(resolveHour12("language", "en-GB")).toBe(false);
    expect(resolveHour12("language", "fr")).toBe(false);
    expect(resolveHour12(undefined, "en")).toBe(true);
    expect(resolveHour12(undefined, "fr")).toBe(false);
  });

  it('"system" returns a boolean without throwing', () => {
    expect(typeof resolveHour12("system", "fr")).toBe("boolean");
  });

  it("never throws on an invalid language tag", () => {
    expect(typeof resolveHour12("language", "not a locale!!")).toBe("boolean");
  });
});

describe("formatDate with an explicit 12/24h choice", () => {
  const evening = "2026-09-19T20:00:00"; // no offset: local time, so the test is timezone-proof

  it("hour12: false gives 24-hour time even in English", () => {
    expect(formatDate(evening, "en", { hour12: false }).time).toBe("20:00");
  });

  it("hour12: true gives 12-hour time with AM/PM", () => {
    expect(formatDate(evening, "en", { hour12: true }).time).toMatch(/^8:00\s?PM$/);
  });

  it("prints just after midnight as 00:30, never 24:30", () => {
    expect(formatDate("2026-09-19T00:30:00", "en", { hour12: false }).time).toBe("00:30");
  });

  it("without options the locale default is unchanged (French stays 24-hour)", () => {
    expect(formatDate(evening, "fr").time).toBe("20:00");
  });

  it("computeViewModel formats dates with the full locale and the 12/24h choice", () => {
    const vm = computeViewModel({
      entities: {
        nextOpponent: { state: "US Dax", attributes: {} },
        nextDate: { state: evening, attributes: {} },
        matchInProgress: { state: "off" },
      },
      config: { entity: "sensor.x" },
      lang: "en",
      locale: "en-GB",
      hour12: false,
      now: new Date("2026-09-10T10:00:00"),
    });
    expect(vm.dateFormatted.time).toBe("20:00");
  });
});

describe("isValidCssColor / custom accent color", () => {
  it("accepts hex and rgb()/hsl() colors when no CSS engine is available", () => {
    for (const ok of ["#1e88e5", "#FFF", "#ff6b00cc", "rgb(30, 136, 229)", "rgba(30,136,229,0.5)", "hsl(207 90% 54%)", " #03a9f4 "]) {
      expect(isValidCssColor(ok), ok).toBe(true);
    }
  });

  it("rejects text that is not a color, and non-strings", () => {
    for (const bad of ["bleu", "1e88e5", "#12", "#gggggg", "", "   ", null, undefined, 42]) {
      expect(isValidCssColor(bad), String(bad)).toBe(false);
    }
  });

  it("defers to the browser's CSS parser when one is available (named colors, var())", () => {
    const supports = (prop, value) => prop === "color" && ["red", "var(--primary-color)"].includes(value);
    expect(isValidCssColor("red", supports)).toBe(true);
    expect(isValidCssColor("var(--primary-color)", supports)).toBe(true);
    expect(isValidCssColor("bleu", supports)).toBe(false);
  });

  it("always rejects anything that could break out of the style declaration", () => {
    const yesToEverything = () => true;
    for (const evil of ["red; background:url(x)", "#fff}", "red\\", 'red"', "red'", "<red>"]) {
      expect(isValidCssColor(evil, yesToEverything), evil).toBe(false);
    }
  });

  it("resolveAccentColor falls back to the default orange for an invalid custom color", () => {
    expect(resolveAccentColor({ accent_color: "custom", custom_accent_color: "bleu" })).toBe("#ff6b00");
    expect(resolveAccentColor({ accent_color: "custom", custom_accent_color: "red; x:y" })).toBe("#ff6b00");
  });

  it("resolveAccentColor keeps a valid custom color (trimmed)", () => {
    expect(resolveAccentColor({ accent_color: "custom", custom_accent_color: " #1e88e5 " })).toBe("#1e88e5");
    expect(resolveAccentColor({ accent_color: "custom", custom_accent_color: "rgb(30, 136, 229)" })).toBe("rgb(30, 136, 229)");
  });
});

describe("computeViewModel carousel logos", () => {
  const entities = {
    nextOpponent: { state: "US Dax", attributes: { opponent_engagement_id: "dax", team_logo_url: "https://x.test/my.png", opponent_logo_url: "https://x.test/dax.png" } },
    nextDate: { state: "2099-01-10T20:00:00", attributes: {} },
    lastOpponent: { state: "AS Pau", attributes: { opponent_engagement_id: "pau", opponent_logo_url: "https://x.test/pau.png" } },
    poule: {
      state: "Poule B",
      attributes: {
        team: "Basket Landes",
        engagement_id: "me",
        calendar: [
          { home_team: "Basket Landes", away_team: "BC Orthez", home_engagement_id: "me", away_engagement_id: "orthez", is_home: true, date: "2099-01-03T20:00:00" },
          { home_team: "US Dax", away_team: "Basket Landes", home_engagement_id: "dax", away_engagement_id: "me", is_home: false, date: "2099-01-10T20:00:00" },
        ],
      },
    },
    rank: { state: "1", attributes: { standings: [{ team_name: "BC Orthez", engagement_id: "orthez", team_logo_url: "https://x.test/orthez.png" }] } },
    matchInProgress: { state: "off" },
  };
  const run = (matchIndex) =>
    computeViewModel({ entities, config: { entity: "sensor.x" }, lang: "en", now: new Date("2098-12-01T10:00:00"), matchIndex });

  it("does not reuse the next-opponent sensor logo for another opponent", () => {
    const vm = run(0);
    expect(vm.leftLogo).toBe("https://x.test/my.png");
    expect(vm.rightLogo).toBe("https://x.test/orthez.png");
  });

  it("uses the sensor opponent logo when the opponent engagement id matches", () => {
    const vm = run(1);
    expect(vm.leftLogo).toBe("https://x.test/dax.png");
    expect(vm.rightLogo).toBe("https://x.test/my.png");
  });
});

describe("computeViewModel carousel logos: robustness", () => {
  const base = {
    nextOpponent: { state: "Dax", attributes: { team_logo_url: "https://x.test/my.png", opponent_logo_url: "https://x.test/dax.png" } },
    nextDate: { state: "2099-01-10T20:00:00", attributes: {} },
    poule: { state: "Poule B", attributes: { team: "Basket Landes" } },
    matchInProgress: { state: "off" },
  };
  const run = (calendar) =>
    computeViewModel({
      entities: { ...base, poule: { ...base.poule, attributes: { ...base.poule.attributes, calendar } } },
      config: { entity: "sensor.x" },
      lang: "en",
      now: new Date("2098-12-01T10:00:00"),
      matchIndex: 0,
    });

  it("keeps the sensor logo for the next match when names are spelled differently", () => {
    const vm = run([{ home_team: "Basket Landes", away_team: "Union Sportive Dax Gamarde", is_home: true, date: "2099-01-10T20:00:00" }]);
    expect(vm.rightLogo).toBe("https://x.test/dax.png");
  });
});

describe("computeViewModel carousel team URLs", () => {
  const T = "Basket Landes";
  const entities = {
    nextOpponent: { state: "US Dax", attributes: { opponent_engagement_id: "dax", team_url: "https://x.test/me", opponent_url: "https://x.test/dax" } },
    nextDate: { state: "2099-01-10T20:00:00", attributes: {} },
    poule: {
      state: "Poule B",
      attributes: {
        team: T,
        engagement_id: "me",
        calendar: [
          { home_team: T, away_team: "US Dax", home_engagement_id: "me", away_engagement_id: "dax", is_home: true, date: "2099-01-10T20:00:00" },
          { home_team: "BC Orthez - 1", away_team: T, home_engagement_id: "orthez", away_engagement_id: "me", is_home: false, date: "2099-01-17T20:00:00" },
        ],
      },
    },
    rank: { state: "1", attributes: { standings: [{ team_name: "BC Orthez", engagement_id: "orthez", team_url: "https://x.test/orthez" }] } },
    matchInProgress: { state: "off" },
  };
  const run = (matchIndex) =>
    computeViewModel({ entities, config: { entity: "sensor.x" }, lang: "en", now: new Date("2098-12-01T10:00:00"), matchIndex });

  it("resolves both URLs for the match the opponent sensor describes", () => {
    const vm = run(0);
    expect(vm.leftUrl).toBe("https://x.test/me");
    expect(vm.rightUrl).toBe("https://x.test/dax");
  });

  it("looks other opponents up in the standings instead of reusing the sensor URL", () => {
    const vm = run(1);
    expect(vm.leftUrl).toBe("https://x.test/orthez");
    expect(vm.rightUrl).toBe("https://x.test/me");
  });
});

describe("carousel with a real FFBB dataset (UJSBP U13M)", () => {
  const T = "UNION JEUN SP BUGLOSE PONTONX";
  const asset = (id) => `https://api.ffbb.app/assets/${id}?height=220&fit=contain&format=avif`;
  const MY = asset("c6d1d2fc");
  const MAGESCQ = asset("4777cdef");
  const BIAUDOS = asset("3b1c5eb8");
  const team = (n) => `https://competitions.ffbb.com/equipes/${n}`;

  const entities = {
    nextOpponent: {
      state: "BASKET BIAUDOS ST MARTIN DE SEIG",
      attributes: { is_home: false, opponent_engagement_id: "bia", team_url: team(1), opponent_url: team(5), team_logo_url: MY, opponent_logo_url: BIAUDOS },
    },
    nextDate: { state: "2026-09-26T14:00:00+00:00", attributes: { round: 2, team_logo_url: MY, opponent_logo_url: BIAUDOS } },
    nextVenue: { state: "away", attributes: { is_home: false } },
    lastOpponent: {
      state: "MAGESCQ BASKET",
      attributes: { opponent_engagement_id: "mag", team_url: team(1), opponent_url: team(4), team_logo_url: MY, opponent_logo_url: MAGESCQ },
    },
    lastDate: { state: "2026-09-19T11:00:00+00:00", attributes: { round: 1, is_home: true } },
    lastScore: { state: "51 - 46", attributes: { is_home: true } },
    poule: {
      state: "D2 Poule B",
      attributes: {
        team: T,
        engagement_id: "t",
        competition: "Départementale masculine U13 - Division 2",
        calendar: [
          { round: 1, home_team: T, away_team: "MAGESCQ BASKET", home_engagement_id: "t", away_engagement_id: "mag", date: "2026-09-19T11:00:00+00:00", score: "51 - 46", is_played: true },
          { round: 2, home_team: "BASKET BIAUDOS ST MARTIN DE SEIG", away_team: T, home_engagement_id: "bia", away_engagement_id: "t", date: "2026-09-26T14:00:00+00:00", score: null, is_played: false },
          { round: 3, home_team: "BISCARROSSE OLYMPIQUE BASKET - 1", away_team: T, home_engagement_id: "bis", away_engagement_id: "t", date: "2026-10-10T11:30:00+00:00", score: null, is_played: false },
          { round: 5, home_team: T, away_team: "BASKET OCEAN COTE SUD - 1", home_engagement_id: "t", away_engagement_id: "oce", date: "2026-11-07T12:30:00+00:00", score: null, is_played: false },
        ],
      },
    },
    rank: {
      state: "1",
      attributes: {
        standings: [
          { position: 1, team_name: T, engagement_id: "t", team_url: team(1), url: team(1) },
          { position: 2, team_name: "BISCARROSSE OLYMPIQUE BASKET", engagement_id: "bis", team_url: team(2), url: team(2) },
          { position: 3, team_name: "BASKET OCEAN COTE SUD", engagement_id: "oce", team_url: team(3), url: team(3) },
          { position: 4, team_name: "MAGESCQ BASKET", engagement_id: "mag", team_url: team(4), url: team(4) },
          { position: 5, team_name: "BASKET BIAUDOS ST MARTIN DE SEIG", engagement_id: "bia", team_url: team(5), url: team(5) },
        ],
      },
    },
    matchInProgress: { state: "off" },
  };

  const at = (matchIndex) =>
    computeViewModel({
      entities,
      config: { entity: "sensor.ujsbp_u13m_poule" },
      lang: "fr",
      now: new Date("2026-09-21T10:00:00"),
      matchIndex,
    });

  it("J1 (played, home): both crests and both links resolve", () => {
    const vm = at(0);
    expect([vm.leftName, vm.rightName]).toEqual([T, "MAGESCQ BASKET"]);
    expect([vm.leftLogo, vm.rightLogo]).toEqual([MY, MAGESCQ]);
    expect([vm.leftUrl, vm.rightUrl]).toEqual([team(1), team(4)]);
    expect(vm.isPostMatch).toBe(true);
  });

  it("J1: scoreParts puts our own 51 first (home) as 'my', MAGESCQ's 46 as 'opponent'", () => {
    const vm = at(0);
    expect(vm.displayedScore).toBe("51 - 46");
    expect(vm.scoreParts).toEqual({ my: "51", opponent: "46", mineFirst: true });
  });

  it("J2 (next match, away): the opponent sits on the left with its own crest", () => {
    const vm = at(1);
    expect([vm.leftName, vm.rightName]).toEqual(["BASKET BIAUDOS ST MARTIN DE SEIG", T]);
    expect([vm.leftLogo, vm.rightLogo]).toEqual([BIAUDOS, MY]);
    expect([vm.leftUrl, vm.rightUrl]).toEqual([team(5), team(1)]);
    expect(vm.isPostMatch).toBe(false);
  });

  it("J3: never shows the next opponent's crest for a different club, but still links to it", () => {
    const vm = at(2);
    expect(vm.leftLogo).not.toBe(BIAUDOS);
    expect(vm.leftLogo).toBe(DEFAULT_FALLBACK_LOGO);
    expect(vm.rightLogo).toBe(MY);
    expect(vm.leftUrl).toBe(team(2));
    expect(vm.rightUrl).toBe(team(1));
  });

  it("J5 (later home match): my crest on the left, default crest and standings link for the opponent", () => {
    const vm = at(3);
    expect(vm.leftLogo).toBe(MY);
    expect(vm.rightLogo).toBe(DEFAULT_FALLBACK_LOGO);
    expect([vm.leftUrl, vm.rightUrl]).toEqual([team(1), team(3)]);
  });

  it("never returns a nullish crest or an empty href on any match", () => {
    for (let i = 0; i < 4; i++) {
      const vm = at(i);
      expect(vm.leftLogo).toBeTruthy();
      expect(vm.rightLogo).toBeTruthy();
      expect(vm.leftUrl).toBeTruthy();
      expect(vm.rightUrl).toBeTruthy();
    }
  });

  it("keeps the round and venue consistent with the match shown", () => {
    expect(at(0).roundNumber).toBe("1");
    expect(at(2).roundNumber).toBe("3");
    expect(at(1).isHome).toBe(false);
    expect(at(3).isHome).toBe(true);
  });

  it("clamps an out-of-range index instead of crashing", () => {
    expect(at(99).leftName).toBe(T);
    expect(at(-5).rightName).toBe("MAGESCQ BASKET");
  });

  it("without an index (no carousel), falls back to the sensors' own crests", () => {
    const vm = computeViewModel({
      entities,
      config: { entity: "sensor.ujsbp_u13m_poule" },
      lang: "fr",
      now: new Date("2026-09-21T10:00:00"),
      manualView: "next",
    });
    expect([vm.leftLogo, vm.rightLogo]).toEqual([BIAUDOS, MY]);
  });

  it("a row-level logo or link, when the integration provides one, wins over every fallback", () => {
    const withLogos = {
      ...entities,
      poule: {
        ...entities.poule,
        attributes: {
          ...entities.poule.attributes,
          calendar: entities.poule.attributes.calendar.map((m) =>
            m.round === 3
              ? { ...m, home_logo: "https://x.test/bisc.png", home_url: "https://x.test/bisc" }
              : m
          ),
        },
      },
    };
    const vm = computeViewModel({
      entities: withLogos,
      config: { entity: "sensor.ujsbp_u13m_poule" },
      lang: "fr",
      now: new Date("2026-09-21T10:00:00"),
      matchIndex: 2,
    });
    expect(vm.leftLogo).toBe("https://x.test/bisc.png");
    expect(vm.leftUrl).toBe("https://x.test/bisc");
  });
});

describe("findTeamUrl: opponent and own-team resolution", () => {
  const entities = {
    rank: {
      attributes: {
        standings: [
          { team_name: "US Dax", engagement_id: "dax", team_url: "https://x.test/dax" },
          { team_name: "Basket Landes", engagement_id: "landes", url: "https://x.test/landes" },
        ],
      },
    },
  };

  it("uses the opponent sensor's opponent_url for the opponent side", () => {
    const url = findTeamUrl({
      isHome: false,
      teamId: "dax",
      entities,
      opponentSensor: { attributes: { opponent_url: "https://x.test/sensor-dax" } },
    });
    expect(url).toBe("https://x.test/sensor-dax");
  });

  it("uses the sensor's team_url for my own side, then the standings", () => {
    expect(
      findTeamUrl({ isHome: true, teamId: "landes", entities, opponentSensor: { attributes: { team_url: "https://x.test/me" } } })
    ).toBe("https://x.test/me");
    expect(findTeamUrl({ isHome: true, teamId: "landes", entities, opponentSensor: null })).toBe("https://x.test/landes");
  });

  it("falls back to the standings by engagement id for the opponent", () => {
    expect(findTeamUrl({ isHome: false, teamId: "dax", entities, opponentSensor: null })).toBe("https://x.test/dax");
  });

  it("returns null rather than a competition URL when nothing matches", () => {
    expect(findTeamUrl({ isHome: false, teamId: "nobody", entities, opponentSensor: null })).toBeNull();
    expect(findTeamUrl()).toBeNull();
  });

  it("rejects an unsafe URL coming from a sensor", () => {
    const url = findTeamUrl({
      isHome: false,
      teamId: "nobody",
      entities: {},
      opponentSensor: { attributes: { opponent_url: "javascript:alert(1)" } },
    });
    expect(url).toBeNull();
  });
});

describe("carousel with the calendar rows as the integration really sends them (UJSBP U13M)", () => {
  const T = "UNION JEUN SP BUGLOSE PONTONX";
  const logo = (id) => `https://api.ffbb.app/assets/${id}?height=220&fit=contain&format=avif`;
  const url = (club, team) => `https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/${club}/equipes/${team}`;
  const L = {
    me: logo("c6d1d2fc-e612-42ae-a1bd-2474cc12fbc8"),
    magescq: logo("4777cdef-c834-4f79-92c4-176e99247033"),
    biaudos: logo("3b1c5eb8-88c2-4654-b3d3-536de26120a2"),
    biscarrosse: logo("38eaa9cb-9fba-4ded-b473-81e143170dcc"),
    ocean: logo("a9ef59d4-7cdf-4393-af36-230c2703eb8b"),
  };
  const U = {
    me: url("naq0040116", "200000005374157"),
    magescq: url("naq0040061", "200000005374156"),
    biaudos: url("naq0040127", "200000005374154"),
    biscarrosse: url("naq0040013", "200000005374158"),
    ocean: url("naq0040135", "200000005374155"),
  };
  const row = (round, home, away, homeKey, awayKey, isHome, played) => ({
    round,
    home_team: home,
    away_team: away,
    home_logo: L[homeKey],
    away_logo: L[awayKey],
    home_url: U[homeKey],
    away_url: U[awayKey],
    date: "2026-09-19T11:00:00+00:00",
    score: played ? "51 - 46" : null,
    is_played: played,
    is_home: isHome,
  });
  const entities = {
    nextOpponent: { state: "BASKET BIAUDOS ST MARTIN DE SEIG", attributes: { is_home: false, team_logo_url: L.me, opponent_logo_url: L.biaudos } },
    nextDate: { state: "2026-09-26T14:00:00+00:00", attributes: { round: 2 } },
    lastOpponent: { state: "MAGESCQ BASKET", attributes: { team_logo_url: L.me, opponent_logo_url: L.magescq } },
    poule: {
      state: "D2 Poule B",
      attributes: {
        team: T,
        calendar: [
          row(1, T, "MAGESCQ BASKET", "me", "magescq", true, true),
          row(2, "BASKET BIAUDOS ST MARTIN DE SEIG", T, "biaudos", "me", false, false),
          row(3, "BISCARROSSE OLYMPIQUE BASKET - 1", T, "biscarrosse", "me", false, false),
          row(5, T, "BASKET OCEAN COTE SUD - 1", "me", "ocean", true, false),
        ],
      },
    },
    matchInProgress: { state: "off" },
  };
  const at = (matchIndex) =>
    computeViewModel({ entities, config: { entity: "sensor.ujsbp_u13m_poule" }, lang: "fr", now: new Date("2026-09-21T10:00:00"), matchIndex });

  it.each([
    [0, "me", "magescq"],
    [1, "biaudos", "me"],
    [2, "biscarrosse", "me"],
    [3, "me", "ocean"],
  ])("match %i shows the crest and link carried by its own row on each side", (i, left, right) => {
    const vm = at(i);
    expect([vm.leftLogo, vm.rightLogo]).toEqual([L[left], L[right]]);
    expect([vm.leftUrl, vm.rightUrl]).toEqual([U[left], U[right]]);
  });

  it("never falls back to the default crest when every row carries its logos", () => {
    for (let i = 0; i < 4; i++) {
      const vm = at(i);
      expect(vm.leftLogo).not.toBe(DEFAULT_FALLBACK_LOGO);
      expect(vm.rightLogo).not.toBe(DEFAULT_FALLBACK_LOGO);
    }
  });
});

describe("resolveDisplayMode()", () => {
  it.each([
    [{ display_mode: "match" }, "match"],
    [{ display_mode: "standings" }, "standings"],
    [{ display_mode: "both" }, "both"],
  ])("keeps a valid display_mode: %o -> %s", (config, expected) => {
    expect(resolveDisplayMode(config)).toBe(expected);
  });

  it.each([undefined, {}, { display_mode: undefined }, { display_mode: "bogus" }, { display_mode: 3 }])(
    "falls back to \"match\" for anything else: %o",
    (config) => {
      expect(resolveDisplayMode(config)).toBe("match");
    }
  );
});

describe("estimateCardSize() -- getCardSize() units for the masonry view (1 unit = 50px)", () => {
  it("match mode always returns the flat estimate, regardless of standings data", () => {
    expect(estimateCardSize({ config: { display_mode: "match" }, standings: Array(20).fill({}) })).toBe(3);
    expect(estimateCardSize({ config: { display_mode: "match" } })).toBe(3);
    expect(estimateCardSize({})).toBe(3);
    expect(estimateCardSize()).toBe(3);
  });

  it("standings mode grows with the pool size, and shrinks back down with it", () => {
    const sizeFor = (teamCount) =>
      estimateCardSize({ config: { display_mode: "standings" }, standings: Array(teamCount).fill({}) });
    expect(sizeFor(0)).toBe(3);
    expect(sizeFor(8)).toBe(7);
    expect(sizeFor(14)).toBe(10);
    expect(sizeFor(20)).toBe(13);
    // never gets smaller as more teams are added
    const sizes = [0, 4, 8, 12, 16, 20].map(sizeFor);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });

  it("missing or malformed standings data counts as an empty pool, not a crash", () => {
    const size = (standings) => estimateCardSize({ config: { display_mode: "standings" }, standings });
    expect(size(undefined)).toBe(3);
    expect(size(null)).toBe(3);
    expect(size("not an array")).toBe(3);
    expect(size([])).toBe(3);
  });

  it("both mode is the match card size plus the standings card size, not a separate flat guess", () => {
    const teamCount = 12;
    const standings = Array(teamCount).fill({});
    const matchOnly = estimateCardSize({ config: { display_mode: "match" }, standings });
    const standingsOnly = estimateCardSize({ config: { display_mode: "standings" }, standings });
    const both = estimateCardSize({ config: { display_mode: "both" }, standings });
    expect(both).toBe(matchOnly + standingsOnly);
  });

  it("an invalid display_mode is estimated exactly like \"match\"", () => {
    expect(estimateCardSize({ config: { display_mode: "nope" }, standings: Array(20).fill({}) })).toBe(3);
  });

  it("adds stats card height and falls back to 1 when all cards are disabled", () => {
    const standings = Array(8).fill({});
    expect(estimateCardSize({ config: { show_match_card: false, show_stats_card: true, show_standings_card: false }, standings })).toBe(3);
    expect(estimateCardSize({ config: { show_match_card: true, show_stats_card: true, show_standings_card: true }, standings })).toBe(13);
    expect(estimateCardSize({ config: { show_match_card: false, show_stats_card: false, show_standings_card: false }, standings })).toBe(1);
  });
});

describe("resolveVisibleCards() & applyLegacyDisplayMode()", () => {
  it("resolves explicit show_*_card booleans when present", () => {
    expect(resolveVisibleCards({ show_match_card: false, show_stats_card: true })).toEqual({
      match: false,
      stats: true,
      standings: false,
    });
    expect(resolveVisibleCards({ show_stats_card: true, show_standings_card: true })).toEqual({
      match: true,
      stats: true,
      standings: true,
    });
  });

  it("migrates legacy display_mode via applyLegacyDisplayMode() only when explicit toggles are absent", () => {
    expect(applyLegacyDisplayMode(null)).toEqual({});
    expect(applyLegacyDisplayMode({ entity: "sensor.x" })).toEqual({ entity: "sensor.x" });
    expect(applyLegacyDisplayMode({ entity: "sensor.x", display_mode: "standings" })).toEqual({
      entity: "sensor.x",
      display_mode: "standings",
      show_match_card: false,
      show_stats_card: false,
      show_standings_card: true,
    });
    expect(applyLegacyDisplayMode({ entity: "sensor.x", display_mode: "both" })).toEqual({
      entity: "sensor.x",
      display_mode: "both",
      show_match_card: true,
      show_stats_card: false,
      show_standings_card: true,
    });
    const explicit = { entity: "sensor.x", display_mode: "standings", show_match_card: true };
    expect(applyLegacyDisplayMode(explicit)).toBe(explicit);
  });
});

describe("targeted coverage: rare branches", () => {
  it("sanitizeUrl(): keeps a same-origin /local/ or /api/ path as-is, without prefixing the FFBB domain", () => {
    expect(sanitizeUrl("/local/community/logo.png")).toBe("/local/community/logo.png");
    expect(sanitizeUrl("/api/image_proxy/camera.front_door")).toBe("/api/image_proxy/camera.front_door");
  });

  it("isAtOrAfterDMinusOne(): a missing/unknown/unavailable/empty date is never at or after D-1", () => {
    expect(isAtOrAfterDMinusOne(null)).toBe(false);
    expect(isAtOrAfterDMinusOne(undefined)).toBe(false);
    expect(isAtOrAfterDMinusOne("")).toBe(false);
    expect(isAtOrAfterDMinusOne("unknown")).toBe(false);
    expect(isAtOrAfterDMinusOne("unavailable")).toBe(false);
  });

  it("resolveHour12(): an invalid locale tag falls back to false via the catch branch", () => {
    // Intl.DateTimeFormat throws a RangeError for a malformed BCP-47 tag.
    expect(resolveHour12(undefined, "not a valid locale!!")).toBe(false);
  });

  it("resolveHour12(): falls back to hourCycle when the runtime's Intl does not expose hour12", () => {
    const RealDateTimeFormat = Intl.DateTimeFormat;
    class FakeDateTimeFormat {
      resolvedOptions() {
        // A hypothetical Intl implementation that only reports hourCycle,
        // not the newer hour12 boolean.
        return { hourCycle: "h12" };
      }
    }
    vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: FakeDateTimeFormat });
    try {
      expect(resolveHour12(undefined, "en-US")).toBe(true);
    } finally {
      vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: RealDateTimeFormat });
    }
  });

  it("resolveHour12(): \"h11\" (used by locales like ja/am for a 0-11 12-hour clock) also resolves to 12-hour", () => {
    const RealDateTimeFormat = Intl.DateTimeFormat;
    class FakeDateTimeFormat {
      resolvedOptions() {
        return { hourCycle: "h11" };
      }
    }
    vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: FakeDateTimeFormat });
    try {
      expect(resolveHour12(undefined, "ja-JP")).toBe(true);
    } finally {
      vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: RealDateTimeFormat });
    }
  });

  it("resolveHour12(): \"h23\"/\"h24\" (24-hour clocks) resolve to false via the same hourCycle fallback", () => {
    const RealDateTimeFormat = Intl.DateTimeFormat;
    class FakeDateTimeFormat {
      resolvedOptions() {
        return { hourCycle: "h23" };
      }
    }
    vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: FakeDateTimeFormat });
    try {
      expect(resolveHour12(undefined, "fr-FR")).toBe(false);
    } finally {
      vi.stubGlobal("Intl", { ...Intl, DateTimeFormat: RealDateTimeFormat });
    }
  });

  it("computeViewModel(): resolves an opponent's URL from the OTHER sensor (lastOpponent) when its engagement id matches a different calendar row", () => {
    const T = "Basket Landes";
    const entities = {
      nextOpponent: { state: "US Dax", attributes: { opponent_engagement_id: "dax", team_url: "https://x.test/me", opponent_url: "https://x.test/dax" } },
      lastOpponent: { state: "AS Pau", attributes: { opponent_engagement_id: "pau", opponent_url: "https://x.test/pau-sensor" } },
      nextDate: { state: "2099-01-10T20:00:00", attributes: {} },
      poule: {
        state: "Poule B",
        attributes: {
          team: T,
          engagement_id: "me",
          calendar: [
            { home_team: T, away_team: "US Dax", home_engagement_id: "me", away_engagement_id: "dax", is_home: true, date: "2099-01-10T20:00:00" },
            { home_team: T, away_team: "AS Pau", home_engagement_id: "me", away_engagement_id: "pau", is_home: true, date: "2099-01-24T20:00:00" },
          ],
        },
      },
      rank: {
        state: "1",
        attributes: {
          standings: [{ team_name: "AS Pau", engagement_id: "pau", team_url: "https://x.test/pau-standings" }],
        },
      },
      matchInProgress: { state: "off" },
    };
    const vm = computeViewModel({
      entities,
      config: { entity: "sensor.x" },
      lang: "en",
      now: new Date("2098-12-01T10:00:00"),
      matchIndex: 1,
    });
    // Proves the sensor loop (nextOpponent/lastOpponent) won, not the
    // standings fallback -- the two would disagree if it had used standings.
    expect(vm.rightUrl).toBe("https://x.test/pau-sensor");
  });
});

describe("sensorScoreToHomeAway", () => {
  it("keeps 'ours - theirs' for a home match", () => {
    expect(sensorScoreToHomeAway("43 - 42", { is_home: true }, true)).toBe("43 - 42");
  });

  it("puts the opponent first for an away match (home - away order)", () => {
    expect(sensorScoreToHomeAway("43 - 42", { is_home: false }, false)).toBe("42 - 43");
  });

  it("prefers the team_score / opponent_score attributes over the state", () => {
    expect(sensorScoreToHomeAway("junk", { team_score: 43, opponent_score: 42 }, false)).toBe("42 - 43");
  });

  it("returns anything that is not a clean pair unchanged", () => {
    expect(sensorScoreToHomeAway("-", {}, false)).toBe("-");
    expect(sensorScoreToHomeAway("20 - 0 (forfait)", {}, false)).toBe("20 - 0 (forfait)");
  });
});

describe("computeViewModel: last score of an away match (default view, no calendar)", () => {
  // Regression: the sensor reads "ours - theirs"; the card used to read it as
  // "home - away", so an away win 43-42 showed 43 - 42 with our 42 highlighted.
  const entities = {
    lastScore: { state: "43 - 42", attributes: { team_score: 43, opponent_score: 42, is_home: false } },
    lastOpponent: { state: "Adversaire", attributes: {} },
    lastDate: { state: "2026-10-10T12:00:00+00:00", attributes: { is_home: false } },
    nextDate: { state: "unknown", attributes: {} },
    nextOpponent: { state: "unknown", attributes: {} },
    poule: { state: "Poule", attributes: { team: "Mon equipe" } },
    matchInProgress: { state: "off" },
  };
  const run = (over = {}) =>
    computeViewModel({
      entities,
      config: { entity: "sensor.x" },
      lang: "fr",
      now: new Date("2026-10-10T16:00:00+00:00"),
      ...over,
    });

  it("shows the opponent's score first and highlights our 43 on the right", () => {
    const vm = run();
    expect(vm.isHome).toBe(false);
    expect(vm.displayedScore).toBe("42 - 43");
    expect(vm.scoreParts).toEqual({ my: "43", opponent: "42", mineFirst: false });
  });

  it("is unchanged for a home match", () => {
    const home = {
      ...entities,
      lastScore: { state: "43 - 42", attributes: { team_score: 43, opponent_score: 42, is_home: true } },
      lastDate: { state: "2026-10-10T12:00:00+00:00", attributes: { is_home: true } },
    };
    const vm = run({ entities: home });
    expect(vm.displayedScore).toBe("43 - 42");
    expect(vm.scoreParts).toEqual({ my: "43", opponent: "42", mineFirst: true });
  });
});

describe("computeViewModel: the venue belongs to the match on screen", () => {
  const entities = {
    lastScore: { state: "91 - 51", attributes: { team_score: 91, opponent_score: 51, is_home: true } },
    lastOpponent: { state: "La Tronche", attributes: {} },
    lastDate: {
      state: "2026-10-10T12:00:00+00:00",
      attributes: {
        is_home: true,
        gym_name: "SALLE LANDES",
        gym_city: "DAX",
        formatted_address: "SALLE LANDES, 1 rue A, 40100, DAX",
      },
    },
    nextDate: { state: "2026-10-17T12:00:00+00:00", attributes: {} },
    nextOpponent: { state: "Autre", attributes: { is_home: false } },
    nextLocation: {
      state: "x",
      attributes: {
        gym_name: "SALLE CHARNAY",
        gym_city: "CHARNAY",
        formatted_address: "SALLE CHARNAY, 2 rue B, 71850, CHARNAY",
      },
    },
    poule: { state: "P", attributes: { team: "Basket Landes SASP" } },
    matchInProgress: { state: "off" },
  };
  const run = (over = {}) =>
    computeViewModel({
      entities,
      config: { entity: "sensor.x" },
      lang: "fr",
      now: new Date("2026-10-11T14:00:00+00:00"),
      ...over,
    });

  it("a last-match card shows the venue of the last match, not of the next one", () => {
    const vm = run();
    expect(vm.isPostMatch).toBe(true);
    expect(vm.gymName).toBe("SALLE LANDES");
    expect(vm.gymCity).toBe("DAX");
    expect(vm.gymAddress).toBe("SALLE LANDES, 1 rue A, 40100, DAX");
  });

  it("a last-match card never borrows the next match's venue when its own is missing", () => {
    const noGym = { ...entities, lastDate: { ...entities.lastDate, attributes: { is_home: true } } };
    const vm = run({ entities: noGym });
    expect(vm.gymName).toBe("");
    expect(vm.gymAddress).toBe("");
  });

  it("a next-match card shows the next match's venue and full address", () => {
    const vm = run({ now: new Date("2026-10-09T14:00:00+00:00") });
    expect(vm.isPostMatch).toBe(false);
    expect(vm.gymName).toBe("SALLE CHARNAY");
    expect(vm.gymAddress).toBe("SALLE CHARNAY, 2 rue B, 71850, CHARNAY");
  });
});

describe("findRecentUnplayedIndex", () => {
  const rows = [
    { date: "2026-10-10T11:30:00Z", score: "60-50", is_played: true },
    { date: "2026-10-17T11:30:00Z" },
    { date: "2026-11-07T12:00:00Z" },
  ];

  it("keeps an unplayed match for the two days after its planned date", () => {
    expect(findRecentUnplayedIndex(rows, new Date("2026-10-17T18:00:00Z"))).toBe(1);
    expect(findRecentUnplayedIndex(rows, new Date("2026-10-18T20:00:00Z"))).toBe(1);
  });

  it("drops it after those two days", () => {
    expect(findRecentUnplayedIndex(rows, new Date("2026-10-20T08:00:00Z"))).toBe(-1);
  });

  it("ignores a match that has not started yet or already has a result", () => {
    expect(findRecentUnplayedIndex(rows, new Date("2026-10-12T08:00:00Z"))).toBe(-1);
    expect(findRecentUnplayedIndex(rows, new Date("2026-10-11T08:00:00Z"))).toBe(-1);
  });
});

describe("v0.6.9 -- calendarRowSides reads the side from is_home", () => {
  it("is_home true: we are the home side, whatever the names say", () => {
    expect(calendarRowSides({ is_home: true, home_team: "X", away_team: "Y" })).toEqual({
      isHomeMyTeam: true,
      isAwayMyTeam: false,
    });
  });

  it("is_home false: we are the away side, whatever the names say", () => {
    expect(calendarRowSides({ is_home: false, home_team: "X", away_team: "Y" })).toEqual({
      isHomeMyTeam: false,
      isAwayMyTeam: true,
    });
  });

  it("works on a bye round (is_home gives our side even though the other one is 'Exempt')", () => {
    expect(
      calendarRowSides({ is_home: false, home_team: "Exempt", away_team: "ETOILE ANGERS BASKET - 1" }),
    ).toEqual({ isHomeMyTeam: false, isAwayMyTeam: true });
  });
});

describe("v0.6.10 -- form letters follow the card's language, read with the instance's table", () => {
  const EN = { win: "W", loss: "L", draw: "D" };
  const FR = { win: "V", loss: "D", draw: "N" };

  it("a French instance seen from an English card: D-V-V-V (1D) becomes L-W-W-W (1L)", () => {
    expect(localizeFormSequence("D-V-V-V", "fr", EN)).toBe("L-W-W-W");
    expect(localizeFormStreak("1D", "fr", EN)).toBe("1L");
  });

  it("an English instance seen from a French card: W-D-L becomes V-N-D", () => {
    expect(localizeFormSequence("W-D-L", "en", FR)).toBe("V-N-D");
    expect(localizeFormStreak("3W", "en", FR)).toBe("3V");
  });

  it("the same letter 'D' is a loss in French and a draw in English", () => {
    expect(formResultOf("D", "fr")).toBe("loss");
    expect(formResultOf("D", "en")).toBe("draw");
  });

  it("an instance language without a table reads like English (as the integration writes it)", () => {
    expect(formResultOf("D", "de")).toBe("draw");
    expect(formResultOf("L", "de")).toBe("loss");
  });

  it("without the instance language nothing is rewritten, and D keeps its historical meaning (loss)", () => {
    expect(localizeFormSequence("D-V-V-V", "", EN)).toBe("D-V-V-V");
    expect(localizeFormStreak("1D", undefined, EN)).toBe("1D");
    expect(formResultOf("D", "")).toBe("loss");
    expect(formResultOf("V", "")).toBe("win");
    expect(formResultOf("N", "")).toBe("draw");
  });

  it("leaves what it does not understand alone", () => {
    expect(localizeFormSequence("D-?-V", "fr", EN)).toBe("L-?-W");
    expect(localizeFormStreak("-", "fr", EN)).toBe("-");
    expect(localizeFormStreak("", "fr", EN)).toBe("");
  });

  it("computeViewModel gives the sequence and the streak in the card's letters", () => {
    const vm = computeViewModel({
      entities: {
        poule: { attributes: { team: "Custom Team" } },
        nextVenue: { state: "home" },
        form: { state: "D-V-V-V", attributes: { current_streak: "1D" } },
      },
      config: {
        entity: "sensor.basket_landes_prochain_match_adversaire",
        show_title: true,
        show_header: true,
        show_rank: true,
        show_form: true,
        show_venue: true,
      },
      lang: "en",
      instanceLanguage: "fr",
      t: (key, fallback) => translate(getTranslations("en"), key, fallback),
    });

    expect(vm.displayFormSequence).toBe("L-W-W-W");
    expect(vm.displayFormStreak).toBe("1L");
  });

  it("the card's translations define one letter per result, in both languages", () => {
    for (const lang of ["fr", "en"]) {
      const t = getTranslations(lang);
      expect(translate(t, "card.form_letter_win", "")).toBe(FORM_LETTERS[lang].win);
      expect(translate(t, "card.form_letter_loss", "")).toBe(FORM_LETTERS[lang].loss);
      expect(translate(t, "card.form_letter_draw", "")).toBe(FORM_LETTERS[lang].draw);
    }
  });
});

describe("computeViewModel -- the opponent's rank follows its engagement id", () => {
  const url = (id) => `https://competitions.ffbb.com/ligues/ara/comites/0069/clubs/ara0069098/equipes/${id}`;
  const entities = {
    poule: { attributes: { team: "Mon Equipe", engagement_id: "me" } },
    nextVenue: { state: "home" },
    nextOpponent: { state: "BC LYON - 2", attributes: { opponent_engagement_id: "e111", opponent_url: url("111") } },
    rank: {
      state: "4",
      attributes: {
        standings: [
          { team_name: "BC LYON", engagement_id: "e111", position: 2, team_url: url("111") },
          { team_name: "BC LYON - 3", engagement_id: "e333", position: 6, team_url: url("333") },
        ],
      },
    },
  };

  it("shows the rank of the right team of a club that has several teams in the standings", () => {
    const vm = computeViewModel({ entities, config: {}, lang: "fr" });
    expect(vm.rightRank).toBe("2e");
  });
});

describe("v0.6.24 -- the card follows the live match, the end of the season, and ignores unknown states", () => {
  const NOW = new Date("2026-11-25T12:00:00Z");
  const ROWS = [
    { home_team: "Mon équipe", away_team: "A", score: "80 - 60", is_played: true, result: "win", is_home: true, date: "2026-11-10T18:00:00+00:00", round: 1, match_number: "1" },
    { home_team: "B", away_team: "Mon équipe", score: "50 - 55", is_played: true, result: "win", is_home: false, date: "2026-11-17T18:00:00+00:00", round: 2, match_number: "2" },
    { home_team: "Mon équipe", away_team: "C", score: null, is_played: false, is_home: true, date: "2026-11-25T11:00:00+00:00", round: 3, match_number: "3" },
  ];
  const CONFIG = {
    entity: "sensor.x",
    show_title: true,
    show_header: true,
    show_form: true,
    show_venue: true,
  };
  const fr = (key, fallback) => translate(getTranslations("fr"), key, fallback);

  function build({ calendar = ROWS, entities = {}, config = {}, matchIndex = null, manualView = null, t = fr } = {}) {
    return computeViewModel({
      entities: {
        poule: { state: "Poule B", attributes: { team: "Mon équipe", competition: "Nationale", calendar } },
        nextDate: { state: "2026-11-25T11:00:00+00:00", attributes: { match_number: "3" } },
        lastDate: { state: "2026-11-17T18:00:00+00:00", attributes: { match_number: "2" } },
        lastScore: { state: "55 - 50", attributes: {} },
        lastResult: { state: "win", attributes: {} },
        nextOpponent: { state: "C", attributes: {} },
        matchInProgress: { state: "off", attributes: {} },
        ...entities,
      },
      config: { ...CONFIG, ...config },
      matchIndex,
      manualView,
      now: NOW,
      lang: "fr",
      t,
    });
  }

  it("a match selected during a live match replaces it, and live comes back on the live match", () => {
    const live = { matchInProgress: { state: "on", attributes: {} } };

    const untouched = build({ entities: live });
    const selected = build({ entities: live, matchIndex: 0 });
    const back = build({ entities: live, matchIndex: untouched.currentIndex });

    expect(untouched.isLive).toBe(true);
    expect(untouched.canToggleView).toBe(true);
    expect(selected.isLive).toBe(false);
    expect(selected.currentIndex).toBe(0);
    expect(selected.titleText).not.toBe("Match en direct");
    expect(back.isLive).toBe(true);
    expect(back.titleText).toBe("Match en direct");
  });

  it("outside a live match a selected match is still shown", () => {
    const vm = build({ matchIndex: 0 });

    expect(vm.isLive).toBe(false);
    expect(vm.currentIndex).toBe(0);
    expect(vm.titleText).toBe("Match joué");
  });

  it("end of season with default_match_view next: stays at the end, 'previous' still works", () => {
    const allPlayed = ROWS.map((r, i) => (i === 2 ? { ...r, score: "70 - 60", is_played: true, result: "win" } : r));
    const gone = { nextDate: { state: "unknown", attributes: {} }, nextOpponent: { state: "unknown", attributes: {} } };

    const vm = build({ calendar: allPlayed, entities: gone, config: { default_match_view: "next" } });
    const toggled = build({ calendar: allPlayed, entities: gone, manualView: "next" });

    expect(vm.currentIndex).toBe(2);
    expect(vm.currentIndex).toBe(toggled.currentIndex);
    expect(vm.canGoPrev).toBe(true);
  });

  it("'unknown' and 'unavailable' are never shown as the competition or the pool", () => {
    const vm = build({
      entities: { poule: { state: "unavailable", attributes: { competition: "unknown", team: "Mon équipe", calendar: ROWS } } },
    });

    expect(vm.competition).toBe("");
    expect(vm.pouleName).toBe("");
  });

  it("a real pool without a competition keeps its name", () => {
    const vm = build({
      entities: { poule: { state: "Poule B", attributes: { team: "Mon équipe", calendar: ROWS } } },
    });

    expect(vm.competition).toBe("");
    expect(vm.pouleName).toBe("Poule B");
  });

  it("validStateOrEmpty keeps real values and drops empty or unavailable ones", () => {
    expect(validStateOrEmpty("Poule B")).toBe("Poule B");
    expect(validStateOrEmpty("unknown")).toBe("");
    expect(validStateOrEmpty("unavailable")).toBe("");
    expect(validStateOrEmpty("")).toBe("");
    expect(validStateOrEmpty(undefined)).toBe("");
  });

  it("only the most recent played match is the 'Last match'; an older one is a 'Played match'", () => {
    // Index 1 (round 2, 17 Nov) is the most recent played match; index 0 is older.
    const last = build({ matchIndex: 1 });
    const older = build({ matchIndex: 0 });

    expect(last.titleText).toBe("Dernier match");
    expect(older.titleText).toBe("Match joué");
  });

  it("without any navigation the card still says 'Last match' for the last played match", () => {
    const afterTheSeason = build({
      calendar: ROWS.map((r, i) => (i === 2 ? { ...r, score: "70 - 60", is_played: true, result: "win" } : r)),
      entities: {
        nextDate: { state: "unknown", attributes: {} },
        nextOpponent: { state: "unknown", attributes: {} },
        lastDate: { state: "2026-11-25T11:00:00+00:00", attributes: { match_number: "3" } },
      },
    });

    expect(afterTheSeason.titleText).toBe("Dernier match");
  });

  it("the English title for an older played match", () => {
    const en = (key, fallback) => translate(getTranslations("en"), key, fallback);

    expect(build({ matchIndex: 0, t: en }).titleText).toBe("Played match");
  });
});

describe("v0.7.0 -- comprehensive regression suite", () => {
  const EN = { win: "W", loss: "L", draw: "D" };
  const FR = { win: "V", loss: "D", draw: "N" };

  it("normalizes regional and uppercase language tags to their primary BCP-47 subtag like ha-ffbb-tracker v1.1.0+", () => {
    for (const tag of ["fr", "FR", " fr ", "fr-FR", "fr-BE", "fr-CA", "fr_CH"]) {
      expect(formResultOf("D", tag)).toBe("loss");
      expect(localizeFormSequence("D-V-V-V", tag, FR)).toBe("D-V-V-V");
      expect(localizeFormStreak("1D", tag, FR)).toBe("1D");
      expect(localizeFormSequence("D-V-V-V", tag, EN)).toBe("L-W-W-W");
      expect(localizeFormStreak("1D", tag, EN)).toBe("1L");
    }
    // Codes outside FORM_LETTERS fall back to FORM_LETTERS.en just like the integration does.
    for (const tag of ["en", "EN", "en-GB", "en-US", "de-DE"]) {
      expect(formResultOf("D", tag)).toBe("draw");
      expect(localizeFormSequence("W-D-L", tag, FR)).toBe("V-N-D");
      expect(localizeFormStreak("2D", tag, FR)).toBe("2N");
    }
  });

  it("a bye round never shows a rank badge or opponent id from the 'Exempt' standings row", () => {
    const vm = computeViewModel({
      entities: {
        poule: {
          state: "Poule A",
          attributes: {
            team: "ANGERS",
            engagement_id: "ang",
            calendar: [
              {
                round: 10,
                date: "2026-11-28T19:00:00Z",
                home_team: "Exempt",
                away_team: "ETOILE ANGERS BASKET - 1",
                home_engagement_id: null,
                away_engagement_id: "ang",
                is_home: false,
                is_exempt: true,
                is_played: false,
              },
            ],
          },
        },
        nextOpponent: { state: "Exempt", attributes: { is_home: false, opponent_url: "https://x.test/exempt" } },
        nextDate: { state: "2026-11-28T19:00:00Z", attributes: { round: 10, is_exempt: true } },
        rank: {
          state: "2",
          attributes: {
            standings: [
              { position: 2, team_name: "ETOILE ANGERS BASKET - 1", engagement_id: "ang" },
              { position: 12, team_name: "Exempt", engagement_id: null, logo_url: "https://competitions.ffbb.com/ffbb.png" },
            ],
          },
        },
      },
      config: { entity: "sensor.x", show_rank: true },
      lang: "fr",
      now: new Date("2026-11-27T12:00:00Z"),
    });

    expect(vm.isExempt).toBe(true);
    expect(vm.leftRank).toBeNull();
    expect(vm.rightRank).toBe("2e");
    expect(vm.opponentId).toBe("");
    expect(vm.leftUrl).toBeNull();
    expect(vm.leftEntityId).toBeNull();
    for (const byeName of ["Exempt", "EXEMPT", "Exempt 1", "Exempt 2", "Exempt - 2"]) {
      expect(isByeTeamName(byeName)).toBe(true);
    }
    for (const teamName of ["Exemption", "BC Exempt", "N/A", "", null]) {
      expect(isByeTeamName(teamName)).toBe(false);
    }
  });

  it("end of season with a postponed early round played last lands on the chronologically latest match", () => {
    const cal = [
      { round: 1, date: "2026-10-01T18:00:00Z", home_team: "ANGERS", away_team: "A", score: "70 - 60", is_played: true, is_home: true },
      { round: 3, date: "2026-11-01T18:00:00Z", home_team: "ANGERS", away_team: "C", score: "80 - 70", is_played: true, is_home: true },
      { round: 2, date: "2026-11-20T18:00:00Z", home_team: "B", away_team: "ANGERS", score: "65 - 75", is_played: true, is_home: false },
    ];
    const vm = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS", calendar: cal } },
        nextDate: { state: "unknown", attributes: {} },
        nextOpponent: { state: "unknown", attributes: {} },
        lastDate: { state: "2026-11-20T18:00:00Z", attributes: { round: 2 } },
        lastScore: { state: "75 - 65", attributes: { is_home: false } },
      },
      config: { entity: "sensor.x", default_match_view: "next" },
      lang: "fr",
      now: new Date("2026-11-27T12:00:00Z"),
    });

    // Sorted by round: [J1, J2 (Nov 20), J3 (Nov 1)] -> index 1 is chronologically last
    expect(vm.calendarMatches.map((m) => m.round)).toEqual([1, 2, 3]);
    expect(vm.currentIndex).toBe(1);
    expect(vm.canGoNext).toBe(false);
    expect(vm.canGoPrev).toBe(true);
  });

  it("findRecentUnplayedIndex picks the latest by date (including datetime), and respects default_match_view: 'next'", () => {
    const sorted = sortCalendarByRound([
      { round: 4, datetime: "2026-11-22T15:00:00Z", home_team: "ANGERS", away_team: "X", is_played: false },
      { round: 10, date: "2026-11-21T20:00:00Z", home_team: "ANGERS", away_team: "Y", is_played: false },
    ]);
    expect(findRecentUnplayedIndex(sorted, new Date("2026-11-22T20:00:00Z"))).toBe(0); // J4 (Nov 22) over J10 (Nov 21)

    const cal = [
      { round: 1, date: "2026-11-21T18:00:00Z", home_team: "ANGERS", away_team: "X", is_home: true, is_played: false },
      { round: 2, date: "2026-11-28T18:00:00Z", home_team: "ANGERS", away_team: "Y", is_home: true, is_played: false },
    ];
    const vmNext = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS", calendar: cal } },
        nextDate: { state: "2026-11-28T18:00:00Z", attributes: { round: 2 } },
        nextOpponent: { state: "Y", attributes: { is_home: true } },
      },
      config: { entity: "sensor.x", default_match_view: "next" },
      lang: "fr",
      now: new Date("2026-11-22T10:00:00Z"),
    });
    expect(vmNext.opponentName).toBe("Y");
    expect(vmNext.currentIndex).toBe(1);
  });

  it("keeps isResultPending true past D+2 even before any carousel navigation", () => {
    const pendingRow = {
      round: 1,
      date: "2026-11-20T18:00:00Z",
      home_team: "ANGERS",
      away_team: "X",
      is_home: true,
      is_played: false,
    };
    const vm = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS", calendar: [pendingRow] } },
        nextDate: { state: "2026-11-20T18:00:00Z", attributes: { round: 1 } },
        nextOpponent: { state: "X", attributes: { is_home: true } },
      },
      config: { entity: "sensor.x" },
      lang: "fr",
      now: new Date("2026-11-25T12:00:00Z"), // D+5
    });
    expect(vm.isResultPending).toBe(true);
    expect(vm.isCalendarClickable).toBe(false);

    const upcomingRow = {
      round: 2,
      date: "2026-11-28T18:00:00Z",
      home_team: "ANGERS",
      away_team: "Y",
      is_home: true,
      is_played: false,
    };
    const vmMovedOn = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS", calendar: [pendingRow, upcomingRow] } },
        nextDate: { state: "2026-11-28T18:00:00Z", attributes: { round: 2 } },
        nextOpponent: { state: "Y", attributes: { is_home: true } },
      },
      config: { entity: "sensor.x" },
      lang: "fr",
      now: new Date("2026-11-25T12:00:00Z"),
    });
    expect(vmMovedOn.isResultPending).toBe(false);
    expect(vmMovedOn.isCalendarClickable).toBe(true);
  });

  it("disables calendar click on stale postponed matches and uses datetime fallback for isGameDay", () => {
    const staleRow = {
      round: 1,
      datetime: "2026-11-25T18:00:00Z",
      home_team: "ANGERS",
      away_team: "X",
      is_home: true,
      is_played: false,
      is_stale: true,
    };
    const vmStale = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS", calendar: [staleRow] } },
        nextDate: { state: "2026-11-25T18:00:00Z", attributes: { round: 1, is_stale: true } },
        nextOpponent: { state: "X", attributes: { is_home: true } },
      },
      config: { entity: "sensor.x" },
      matchIndex: 0,
      lang: "fr",
      now: new Date("2026-11-25T12:00:00Z"),
    });
    expect(vmStale.isStale).toBe(true);
    expect(vmStale.isCalendarClickable).toBe(false);
    expect(vmStale.isGameDay).toBe(true);
  });

  it("carousel detects isHome via calendarRowSides when is_home is missing or null, and reads home_score/away_score", () => {
    const vm = computeViewModel({
      entities: {
        poule: {
          state: "Poule A",
          attributes: {
            team: "ANGERS",
            engagement_id: "ang",
            calendar: [
              {
                round: 1,
                date: "2026-11-10T20:00:00Z",
                home_team: "ETOILE ANGERS BASKET - 1",
                away_team: "CHOLET",
                home_engagement_id: "ang",
                away_engagement_id: "cho",
                home_score: 75,
                away_score: 68,
                is_home: null,
              },
            ],
          },
        },
      },
      config: { entity: "sensor.x" },
      matchIndex: 0,
      lang: "fr",
    });
    expect(vm.isHome).toBe(true);
    expect(vm.isPostMatch).toBe(true);
    expect(vm.displayedScore).toBe("75 - 68");
  });

  it("sensorDescribesShownMatch trusts lastDate over a scoreless played row", () => {
    const cal = [
      { round: 1, match_number: "m1", date: "2026-11-01T18:00:00Z", home_team: "ANGERS", away_team: "A", score: "80 - 60", is_played: true, is_home: true },
      { round: 2, match_number: "m2", date: "2026-11-08T18:00:00Z", home_team: "B", away_team: "ANGERS", score: null, is_played: true, is_home: false },
    ];
    const vmForfeit = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS", calendar: cal } },
        lastDate: { state: "2026-11-01T18:00:00Z", attributes: { match_number: "m1" } },
        lastScore: { state: "80 - 60", attributes: { is_home: true } },
        lastResult: { state: "win", attributes: {} },
      },
      config: { entity: "sensor.x" },
      matchIndex: 1,
      lang: "fr",
    });
    expect(vmForfeit.displayedScore).toBe("-");
    expect(vmForfeit.displayedResult).toBeNull();
  });

  it("resolveEntities fallback handles binary_sensor.* with an unknown suffix", () => {
    const states = {
      "binary_sensor.my_team_custom": { state: "on", attributes: {} },
      "sensor.my_team_classement": { state: "3", attributes: {} },
      "binary_sensor.my_team_match_en_cours": { state: "on", attributes: {} },
    };
    const resolved = resolveEntities("binary_sensor.my_team_custom", states);
    expect(resolved.rank?.state).toBe("3");
    expect(resolved.matchInProgress?.state).toBe("on");
  });

  it("formatDate tolerates malformed locale tags, findOpponentRank reads rank, and resolveCalendarTeamLogo sanitizes myTeamLogo", () => {
    const formatted = formatDate("2026-11-20T20:00:00Z", "fr_FR", { hour12: false });
    expect(formatted).not.toBeNull();
    expect(formatted.time).toBeTruthy();

    expect(findOpponentRank("dax", [{ engagement_id: "dax", team_name: "AS Dax", rank: 4 }])).toBe(4);

    expect(
      resolveCalendarTeamLogo({ teamId: "me", isMyTeam: true, myTeamLogo: "javascript:alert(1)" }),
    ).toBe(DEFAULT_FALLBACK_LOGO);

    // Numeric YAML values (e.g. custom_team_name: 40, title: 2026) never throw TypeError
    const vmNumericYaml = computeViewModel({
      entities: {},
      config: { entity: "sensor.x", custom_team_name: 40, title: 2026, standings_title: 1 },
      lang: "fr",
    });
    expect(vmNumericYaml.teamName).toBe("40");
    expect(vmNumericYaml.titleText).toContain("2026");
    expect(vmNumericYaml.standingsTitle).toBe("1");
  });
});

describe("v0.8.0 -- teams are identified by engagement id, never by name", () => {
  const standings = [
    { position: 1, team_name: "BC LYON", engagement_id: "e1", team_url: "https://competitions.ffbb.com/equipes/1", logo_url: "https://api.ffbb.app/assets/lyon" },
    { position: 2, team_name: "BC LYON 2", engagement_id: "e2", team_url: "https://competitions.ffbb.com/equipes/2" },
    { position: 3, team_name: "ETOILE ANGERS BASKET - 1", engagement_id: 303 },
    { position: 4, team_name: "Exempt", engagement_id: null },
    null,
  ];

  it("engagementId trims strings, stringifies numbers and returns '' for anything else", () => {
    expect(engagementId(" e1 ")).toBe("e1");
    expect(engagementId(303)).toBe("303");
    expect(engagementId(null)).toBe("");
    expect(engagementId(undefined)).toBe("");
    expect(engagementId({})).toBe("");
    expect(engagementId(Number.NaN)).toBe("");
  });

  it("findStandingById finds the exact team, whatever the spelling of its name", () => {
    expect(findStandingById(standings, "e1").team_name).toBe("BC LYON");
    expect(findStandingById(standings, "e2").team_name).toBe("BC LYON 2");
    expect(findStandingById(standings, 303).team_name).toBe("ETOILE ANGERS BASKET - 1");
    expect(findStandingById(standings, "nope")).toBeNull();
    expect(findStandingById(standings, "")).toBeNull();
    expect(findStandingById(standings, null)).toBeNull();
    expect(findStandingById(null, "e1")).toBeNull();
    // The bye line has no id: it can never be found.
    expect(findStandingById(standings, undefined)).toBeNull();
  });

  it("findOpponentRank reads the rank (position, then rank) of the team with that id", () => {
    expect(findOpponentRank("e1", standings)).toBe(1);
    expect(findOpponentRank("e2", standings)).toBe(2);
    expect(findOpponentRank("e9", standings)).toBeNull();
    expect(findOpponentRank("", standings)).toBeNull();
    expect(findOpponentRank("e1", null)).toBeNull();
    expect(findOpponentRank("x", [{ engagement_id: "x", rank: 7 }])).toBe(7);
    expect(findOpponentRank("x", [{ engagement_id: "x" }])).toBeNull();
  });

  it("findUrlInStandings tries each key in order and only returns safe URLs", () => {
    expect(findUrlInStandings("e1", standings, ["team_url"])).toBe("https://competitions.ffbb.com/equipes/1");
    expect(findUrlInStandings("e2", standings, ["team_url"])).toBe("https://competitions.ffbb.com/equipes/2");
    expect(findUrlInStandings("e1", standings, ["missing", "logo_url"])).toBe("https://api.ffbb.app/assets/lyon");
    expect(findUrlInStandings("e1", [{ engagement_id: "e1", team_url: "javascript:alert(1)" }], ["team_url"])).toBeNull();
    expect(findUrlInStandings("e9", standings, ["team_url"])).toBeNull();
    expect(findUrlInStandings("", standings, ["team_url"])).toBeNull();
  });

  it("isByeTeamName only knows the 'Exempt' label (an 'N/A' name is a real team without a name)", () => {
    expect(isByeTeamName("Exempt")).toBe(true);
    expect(isByeTeamName("EXEMPT 2")).toBe(true);
    expect(isByeTeamName("N/A")).toBe(false);
    expect(isByeTeamName("")).toBe(false);
    expect(isByeTeamName(null)).toBe(false);
  });

  describe("calendarRowSides", () => {
    it("reads the side from is_home when the row has it", () => {
      expect(calendarRowSides({ is_home: true })).toEqual({ isHomeMyTeam: true, isAwayMyTeam: false });
      expect(calendarRowSides({ is_home: false })).toEqual({ isHomeMyTeam: false, isAwayMyTeam: true });
    });

    it("otherwise compares the engagement ids of the row with my team's", () => {
      const row = { home_engagement_id: "e1", away_engagement_id: "e2" };
      expect(calendarRowSides(row, "e1")).toEqual({ isHomeMyTeam: true, isAwayMyTeam: false });
      expect(calendarRowSides(row, "e2")).toEqual({ isHomeMyTeam: false, isAwayMyTeam: true });
      expect(calendarRowSides(row, "e3")).toEqual({ isHomeMyTeam: false, isAwayMyTeam: false });
      expect(calendarRowSides(row, "")).toEqual({ isHomeMyTeam: false, isAwayMyTeam: false });
      expect(calendarRowSides(null, "e1")).toEqual({ isHomeMyTeam: false, isAwayMyTeam: false });
    });
  });

  describe("resolveCalendarTeamLogo", () => {
    const LYON = "https://api.ffbb.app/assets/lyon";
    const OPP = "https://api.ffbb.app/assets/opp";
    const ME = "https://api.ffbb.app/assets/me";

    it("prefers the logo written on the match row", () => {
      expect(resolveCalendarTeamLogo({ teamId: "e1", matchLogo: OPP, standings })).toBe(OPP);
    });

    it("uses my team's sensor logo for my side", () => {
      expect(resolveCalendarTeamLogo({ teamId: "e9", isMyTeam: true, myTeamLogo: ME })).toBe(ME);
    });

    it("uses a next/last opponent sensor logo only when its engagement id is the team's", () => {
      expect(resolveCalendarTeamLogo({ teamId: "e2", nextOpponentId: "e2", nextOpponentLogo: OPP })).toBe(OPP);
      expect(resolveCalendarTeamLogo({ teamId: "e2", lastOpponentId: "e2", lastOpponentLogo: OPP })).toBe(OPP);
      expect(resolveCalendarTeamLogo({ teamId: "e2", nextOpponentId: "e3", nextOpponentLogo: OPP })).toBe(DEFAULT_FALLBACK_LOGO);
    });

    it("falls back to the standings row of the team, then to the default crest", () => {
      expect(resolveCalendarTeamLogo({ teamId: "e1", standings })).toBe(LYON);
      expect(resolveCalendarTeamLogo({ teamId: "e2", standings })).toBe(DEFAULT_FALLBACK_LOGO);
    });

    it("never resolves a logo for a slot without id (a bye) but keeps my own team's crest", () => {
      expect(resolveCalendarTeamLogo({ teamId: "", nextOpponentId: "", nextOpponentLogo: OPP, standings })).toBe(DEFAULT_FALLBACK_LOGO);
      expect(resolveCalendarTeamLogo({ teamId: "", isMyTeam: true, myTeamLogo: ME })).toBe(ME);
    });

    it("sanitizes unsafe URLs", () => {
      expect(resolveCalendarTeamLogo({ teamId: "e2", matchLogo: "javascript:alert(1)" })).toBe(DEFAULT_FALLBACK_LOGO);
      expect(resolveCalendarTeamLogo({ teamId: "e2", isMyTeam: true, myTeamLogo: "javascript:alert(1)" })).toBe(DEFAULT_FALLBACK_LOGO);
    });
  });
});

describe("v0.8.0 -- sensors only (no calendar): the opponent is identified by its sensor's engagement id", () => {
  const url = (id) => `https://competitions.ffbb.com/equipes/${id}`;
  const entities = {
    poule: { state: "Poule A", attributes: { team: "ANGERS", engagement_id: "ang" } },
    nextVenue: { state: "home" },
    nextOpponent: { state: "BC LYON - 2", attributes: { opponent_engagement_id: "lyon2" } },
    rank: {
      state: "2",
      attributes: {
        standings: [
          { team_name: "BC LYON", engagement_id: "lyon", position: 1, team_url: url("lyon") },
          { team_name: "BC LYON - 2", engagement_id: "lyon2", position: 6, team_url: url("lyon2") },
          { team_name: "ETOILE ANGERS BASKET - 1", engagement_id: "ang", position: 2, team_url: url("ang") },
        ],
      },
    },
  };

  it("ranks and links the right team of a club that has several teams in the pool", () => {
    const vm = computeViewModel({ entities, config: {}, lang: "fr" });
    expect(vm.teamId).toBe("ang");
    expect(vm.opponentId).toBe("lyon2");
    expect(vm.rightRank).toBe("6e");
    expect(vm.leftRank).toBe("2e");
    expect(vm.rightUrl).toBe(url("lyon2"));
    expect(vm.leftUrl).toBe(url("ang"));
  });

  it("shows no rank and no link for an opponent whose sensor has no engagement id", () => {
    const withoutId = { ...entities, nextOpponent: { state: "BC LYON - 2", attributes: {} } };
    const vm = computeViewModel({ entities: withoutId, config: {}, lang: "fr" });
    expect(vm.opponentId).toBe("");
    expect(vm.rightRank).toBeNull();
    expect(vm.rightUrl).toBeNull();
  });
});

describe("disable_external_links (kiosk mode) in buildCardViewModel", () => {
  const baseEntities = {
    poule: { state: "Poule A", attributes: { team: "ANGERS", engagement_id: "ang" } },
    nextDate: { state: "2099-01-10T20:00:00Z", attributes: { round: 1 } },
    nextOpponent: { state: "CHOLET", attributes: { is_home: true } },
    nextVenue: { state: "Salle Jean Bouin", attributes: { gym_name: "Salle Jean Bouin", gym_city: "Angers" } },
  };

  it("keeps calendar, venue, and team_url logos clickable by default", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: { entity: "sensor.x", logo_click_action: "team_url" },
      lang: "fr",
      now: new Date("2026-11-01T12:00:00Z"),
    });
    expect(vm.isCalendarClickable).toBe(true);
    expect(vm.isVenueClickable).toBe(true);
    expect(vm.isLogoClickable).toBe(true);
  });

  it("disables calendar, venue, and team_url logo clickability when disable_external_links is true", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: { entity: "sensor.x", logo_click_action: "team_url", disable_external_links: true },
      lang: "fr",
      now: new Date("2026-11-01T12:00:00Z"),
    });
    expect(vm.isCalendarClickable).toBe(false);
    expect(vm.isVenueClickable).toBe(false);
    expect(vm.isLogoClickable).toBe(false);
  });

  it("keeps logo clickability when logo_click_action is 'more-info' even with disable_external_links", () => {
    const vm = computeViewModel({
      entities: baseEntities,
      config: { entity: "sensor.x", logo_click_action: "more-info", disable_external_links: true },
      lang: "fr",
      now: new Date("2026-11-01T12:00:00Z"),
    });
    expect(vm.isCalendarClickable).toBe(false);
    expect(vm.isVenueClickable).toBe(false);
    expect(vm.isLogoClickable).toBe(true);
  });
});

describe("colored_form & displayFormTokens in computeViewModel", () => {
  const tFr = (key, fallback) => translate(getTranslations("fr"), key, fallback);
  const tEn = (key, fallback) => translate(getTranslations("en"), key, fallback);

  it("resolves displayFormTokens using instance language (so French D = loss while English D = draw) and respects colored_form flag", () => {
    const vmFr = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS" } },
        form: { state: "V-D-N", attributes: { current_streak: "1V" } },
      },
      config: { entity: "sensor.x", show_form: true, colored_form: true },
      lang: "en",
      instanceLanguage: "fr",
      t: tEn,
    });
    expect(vmFr.coloredForm).toBe(true);
    expect(vmFr.displayFormTokens).toEqual([
      { result: "win", label: "W" },
      { result: "loss", label: "L" },
      { result: "draw", label: "D" },
    ]);

    const vmEn = computeViewModel({
      entities: {
        poule: { state: "Poule A", attributes: { team: "ANGERS" } },
        form: { state: "W-L-D", attributes: {} },
      },
      config: { entity: "sensor.x", show_form: true, colored_form: false },
      lang: "fr",
      instanceLanguage: "en",
      t: tFr,
    });
    expect(vmEn.coloredForm).toBe(false);
    expect(vmEn.displayFormTokens).toEqual([
      { result: "win", label: "V" },
      { result: "loss", label: "D" },
      { result: "draw", label: "N" },
    ]);
  });

  it("uses French preview tokens when in preview mode without form sensor", () => {
    const vm = computeViewModel({
      entities: { poule: { state: "Poule A", attributes: { team: "ANGERS" } } },
      config: { entity: "sensor.x", show_form: true, colored_form: true },
      isPreview: true,
      lang: "fr",
      t: tFr,
    });
    expect(vm.displayFormTokens).toEqual([
      { result: "win", label: "V" },
      { result: "win", label: "V" },
      { result: "loss", label: "D" },
      { result: "win", label: "V" },
      { result: "draw", label: "N" },
    ]);
  });
});

describe("resolveFallbackLogo", () => {
  it("resolves brand/icon.png next to the module when served over HTTP(S)", () => {
    expect(resolveFallbackLogo("https://ha.local/ffbb_tracker/ha-ffbb-tracker-card.js?v=1.2.0")).toBe(
      "/ffbb_tracker/brand/icon.png",
    );
    expect(resolveFallbackLogo("http://localhost:8123/local/custom/ha-ffbb-tracker-card.js")).toBe(
      "/local/custom/brand/icon.png",
    );
  });

  it("falls back to the embedded path for non-HTTP or missing module URLs", () => {
    expect(resolveFallbackLogo("file:///C:/github/ha-ffbb-tracker/frontend/src/pure.js")).toBe(
      EMBEDDED_FALLBACK_LOGO,
    );
    expect(resolveFallbackLogo(undefined)).toBe(EMBEDDED_FALLBACK_LOGO);
  });
});
