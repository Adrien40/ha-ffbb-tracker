// Pure, side-effect-free helpers extracted from FFBBCard.
//
// These don't touch `this`, `hass`, or the DOM, so they're plain functions
// that can be unit-tested directly (see pure.test.js) instead of only being
// exercised indirectly through render(). Anything that needs `this.hass` or
// `this._config` takes it as an explicit argument instead.

import {
  BINARY_SENSOR_SUFFIXES,
  CARD_KEY_BY_TRANSLATION_KEY,
  ENTITY_ROOTS,
  INTEGRATION_PLATFORM,
  SENSOR_SUFFIXES,
} from "./entity-names.js";

// Crest shown when a team logo fails to load.
//
// `build.mjs` copies `brand/` next to the bundle in
// `custom_components/ffbb_tracker/www/brand/`. Resolving `./brand/icon.png`
// relative to `import.meta.url` makes the asset work regardless of the URL
// prefix Home Assistant serves the card from (`/ffbb_tracker/...`, or a
// custom `/local/...` path). In non-HTTP test environments (`file://`), it
// falls back to the integration's default static path.
const RESULT_VALUES = ["win", "loss", "draw"];

export const EMBEDDED_FALLBACK_LOGO = "/ffbb_tracker/brand/icon.png";

/**
 * Resolve the fallback crest path relative to the loaded ES module URL.
 *
 * @param {string | undefined} moduleUrl
 * @returns {string}
 */
export function resolveFallbackLogo(moduleUrl) {
  if (moduleUrl && /^https?:\/\//i.test(moduleUrl)) {
    return new URL("./brand/icon.png", moduleUrl).pathname;
  }
  return EMBEDDED_FALLBACK_LOGO;
}

export const DEFAULT_FALLBACK_LOGO = resolveFallbackLogo(import.meta.url);

/**
 * @param {any} s
 * @returns {string}
 */
function asText(s) {
  return typeof s === "string" ? s : typeof s === "number" ? String(s) : "";
}

/**
 * A team is identified by the FFBB "engagement id" the integration puts on the
 * pool sensor (my team), on every standings row, on every calendar row
 * (`home_engagement_id` / `away_engagement_id`) and on the opponent sensors
 * (`opponent_engagement_id`). Team NAMES are never compared: the FFBB spells
 * the same team differently from one endpoint to the next.
 * Returns the id as a trimmed string, or "" when there is none (a bye).
 * @param {any} value
 * @returns {string}
 */
export function engagementId(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return typeof value === "string" ? value.trim() : "";
}

/**
 * The standings row of the team with this engagement id, or null.
 * @param {any} standings
 * @param {any} id
 * @returns {Record<string, any> | null}
 */
export function findStandingById(standings, id) {
  const wanted = engagementId(id);
  if (!wanted || !Array.isArray(standings)) {
    return null;
  }
  return standings.find((item) => item && engagementId(item.engagement_id) === wanted) || null;
}

/**
 * Win / loss / draw letters of the form sensor, by the language of the Home
 * Assistant INSTANCE (the integration writes them with `hass.config.language`,
 * English for any language it has no table for). Mirrors `_FORM_LETTERS` in the
 * integration's sensor.py.
 *
 * The two languages differ ON PURPOSE, and this was checked on a real English
 * instance: a win is "W", a loss is "L" and a DRAW is "D" (in French a win is
 * "V", a loss is "D" for "défaite" and a draw is "N" for "nul"). So the letter
 * "D" means "loss" in French and "draw" in English: it can only be read with
 * the language of the instance, never on its own.
 */
/** @type {Record<string, Record<string, string>>} */
export const FORM_LETTERS = {
  fr: { win: "V", loss: "D", draw: "N" },
  en: { win: "W", loss: "L", draw: "D" },
};

/**
 * @param {any} instanceLanguage
 * @returns {string}
 */
function normalizeInstanceLang(instanceLanguage) {
  const raw = String(instanceLanguage ?? "").trim().toLowerCase();
  return raw ? raw.replace(/_/g, "-").split("-")[0] : "";
}

/**
 * @param {any} char
 * @param {any} instanceLanguage
 * @returns {string | null}
 */
function formResultOrNull(char, instanceLanguage) {
  const c = String(char ?? "").trim().toUpperCase();
  if (!c) {
    return null;
  }
  const lang = normalizeInstanceLang(instanceLanguage);
  if (lang) {
    // "D" is a loss in French but a draw in English: only the instance's own
    // table can tell. ha-ffbb-tracker v1.0.0+ normalizes `hass.config.language`
    // to its primary BCP-47 subtag (e.g. `fr-FR`, `fr-BE`, `fr-CA` -> `fr`), so
    // extracting the primary subtag here guarantees both sides pick the same table.
    const table = FORM_LETTERS[lang] || FORM_LETTERS.en;
    const hit = Object.keys(table).find((result) => table[result] === c);
    if (hit) {
      return hit;
    }
  }
  if (c === "V" || c === "W") {
    return "win";
  }
  if (c === "L") {
    return "loss";
  }
  if (c === "N") {
    return "draw";
  }
  if (c === "D") {
    // Instance language unknown: the card's historical reading.
    return lang ? null : "loss";
  }
  return null;
}

/**
 * "win" | "loss" | "draw" for one letter of the form sensor (draw if unknown).
 * @param {any} char
 * @param {any} [instanceLanguage]
 * @returns {string}
 */
export function formResultOf(char, instanceLanguage) {
  return formResultOrNull(char, instanceLanguage) ?? "draw";
}

/**
 * Rewrite the form sensor's sequence ("D-V-V-V") with the card's own letters,
 * so a card in English over a French instance shows "L-W-W-W". Without the
 * instance language the letters cannot be read reliably: left as they are.
 * @param {any} sequence
 * @param {any} instanceLanguage
 * @param {Record<string, string> | null | undefined} cardLetters
 * @returns {any}
 */
export function localizeFormSequence(sequence, instanceLanguage, cardLetters) {
  const lang = normalizeInstanceLang(instanceLanguage);
  if (!lang || typeof sequence !== "string" || !cardLetters) {
    return sequence;
  }
  return sequence
    .split("-")
    .map((token) => {
      const result = formResultOrNull(token, lang);
      return result ? cardLetters[result] || token : token;
    })
    .join("-");
}

/**
 * Same for the current streak: "1D" becomes "1L".
 * @param {any} streak
 * @param {any} instanceLanguage
 * @param {Record<string, string> | null | undefined} cardLetters
 * @returns {any}
 */
export function localizeFormStreak(streak, instanceLanguage, cardLetters) {
  const lang = normalizeInstanceLang(instanceLanguage);
  if (!lang || typeof streak !== "string" || !cardLetters) {
    return streak;
  }
  const match = /^(\d+)\s*([A-Za-z])$/.exec(streak.trim());
  if (!match) {
    return streak;
  }
  const result = formResultOrNull(match[2], lang);
  return result ? `${match[1]}${cardLetters[result] || match[2]}` : streak;
}

/**
 * Which side of a season-schedule row is our team.
 *
 * The integration tells it for every row (`is_home`). Without it, the row's
 * `home_engagement_id` / `away_engagement_id` are compared with `myId`.
 * @param {any} row
 * @param {any} [myId=""]
 * @returns {{ isHomeMyTeam: boolean, isAwayMyTeam: boolean }}
 */
export function calendarRowSides(row, myId = "") {
  if (typeof row?.is_home === "boolean") {
    return { isHomeMyTeam: row.is_home, isAwayMyTeam: !row.is_home };
  }
  const mine = engagementId(myId);
  const homeId = engagementId(row?.home_engagement_id);
  const awayId = engagementId(row?.away_engagement_id);
  return {
    isHomeMyTeam: Boolean(mine) && homeId === mine,
    isAwayMyTeam: Boolean(mine) && awayId === mine,
  };
}

/**
 * Resolve every FFBB Tracker entity belonging to one team from a single
 * configured entity_id. Two ways, the first one preferred:
 *
 * 1. The entity registry (`hass.entities`): every entity the integration
 *    created on the same device as the configured one, recognised by its
 *    translation key. It doesn't depend on what the entities are called, so
 *    renaming an entity, a team or competition name containing a word such as
 *    "poule", or the language Home Assistant runs in make no difference.
 * 2. The entity_id itself: derive the shared prefix and probe the French and
 *    English suffixes listed in entity-names.js. It fills in whatever the
 *    registry didn't give, and does all the work when no registry is available
 *    (an older Home Assistant, or an entity that isn't in it).
 *
 * Returns null if `selected` or `states` is falsy.
 *
 * `states` is `hass.states` and `registry` is `hass.entities`, both resolved by
 * the caller; this stays pure by taking them as plain objects instead of
 * reading `this.hass`.
 */
/**
 * @param {string | null | undefined} selected
 * @param {Record<string, any> | null | undefined} states
 * @param {Record<string, any> | null} [registry=null]
 * @returns {Record<string, any> | null}
 */
export function resolveEntities(selected, states, registry = null) {
  if (!selected || !states) {
    return null;
  }

  const bySlug = resolveBySlug(selected, states);
  const byRegistry = resolveByRegistry(selected, states, registry);
  if (!byRegistry || !bySlug) {
    return bySlug;
  }

  /** @type {Record<string, any>} */
  const resolved = {};
  for (const key of Object.keys(bySlug)) {
    resolved[key] = byRegistry[key] ?? bySlug[key];
  }
  return resolved;
}

/**
 * A FFBB Tracker sensor to put in a brand-new card, or "" when there is none.
 *
 * Home Assistant builds the preview of the card picker from `getStubConfig()`,
 * and a card without an entity is refused by setConfig(): the preview would
 * be an error. Any sensor of a team will do (the card finds the others from
 * it, like the editor's own "select any sensor belonging to the team"), so
 * this takes the first one by entity_id, which keeps the choice stable.
 * Only sensors whose state is loaded count, as in the editor.
 * @param {any} hass
 * @returns {string}
 */
export function findStubEntity(hass) {
  const registry = hass?.entities;
  if (!registry || typeof registry !== "object") {
    return "";
  }
  const states = hass?.states ?? {};
  return (
    Object.keys(registry)
      .filter(
        (entityId) =>
          entityId.startsWith("sensor.") &&
          registry[entityId]?.platform === INTEGRATION_PLATFORM &&
          Boolean(states[entityId]),
      )
      .sort()[0] ?? ""
  );
}

/**
 * The integration's entities on the same device as `selected`, by card key, or
 * null when the registry can't say (no registry, `selected` not in it or not
 * on a device, or an entity of another integration).
 * @param {string} selected
 * @param {Record<string, any>} states
 * @param {Record<string, any> | null} registry
 * @returns {Record<string, any> | null}
 */
function resolveByRegistry(selected, states, registry) {
  const own = registry?.[selected];
  if (!registry || !own?.device_id || (own.platform && own.platform !== INTEGRATION_PLATFORM)) {
    return null;
  }

  /** @type {Record<string, any>} */
  const resolved = {};
  let found = false;
  for (const [entityId, entry] of Object.entries(registry)) {
    if (entry?.device_id !== own.device_id) {
      continue;
    }
    if (entry.platform && entry.platform !== INTEGRATION_PLATFORM) {
      continue;
    }
    const key = CARD_KEY_BY_TRANSLATION_KEY.get(entry.translation_key);
    if (key && states[entityId]) {
      resolved[key] = states[entityId];
      found = true;
    }
  }
  return found ? resolved : null;
}

/**
 * Probe `<prefix><suffix>` for every entity of the card, French slug first.
 * @param {string} prefix
 * @param {string} binPrefix
 * @param {Record<string, any>} states
 * @returns {Record<string, any>}
 */
function resolveWithPrefixes(prefix, binPrefix, states) {
  /** @param {string[]} keys */
  const findState = (keys) => {
    for (const k of keys) {
      if (states[k]) {
        return states[k];
      }
    }
    return null;
  };

  /** @type {Record<string, any>} */
  const resolved = {};
  for (const [key, suffixes] of Object.entries(SENSOR_SUFFIXES)) {
    resolved[key] = findState(suffixes.map((suffix) => `${prefix}${suffix}`));
  }
  for (const [key, suffixes] of Object.entries(BINARY_SENSOR_SUFFIXES)) {
    resolved[key] = findState(suffixes.map((suffix) => `${binPrefix}${suffix}`));
  }
  return resolved;
}

/**
 * Resolve by name. The entity name is "<shared prefix>_<entity name>", and the
 * prefix (team and competition) can itself contain a word that starts an entity
 * name, such as "poule", "rank" or "form": splitting at the first one would cut
 * the prefix short and find nothing. Every possible split is tried, and the one
 * that finds the most entities wins (the first one on a tie, which is what a
 * plain left-to-right search would pick).
 * @param {string} selected
 * @param {Record<string, any>} states
 * @returns {Record<string, any> | null}
 */
function resolveBySlug(selected, states) {
  const objectId = selected.slice(selected.indexOf(".") + 1);

  const prefixes = [];
  for (let i = 1; i < objectId.length; i++) {
    if (objectId[i] === "_" && ENTITY_ROOTS.some((root) => objectId.startsWith(root, i + 1))) {
      const name = objectId.slice(0, i);
      prefixes.push([`sensor.${name}_`, `binary_sensor.${name}_`]);
    }
  }
  if (prefixes.length === 0) {
    // No known entity name in it: assume the last word is the entity name.
    const lastUnderscore = objectId.lastIndexOf("_");
    const name = lastUnderscore > 0 ? objectId.slice(0, lastUnderscore) : objectId;
    prefixes.push([`sensor.${name}_`, `binary_sensor.${name}_`]);
  }

  let best = null;
  let bestCount = -1;
  for (const [prefix, binPrefix] of prefixes) {
    const resolved = resolveWithPrefixes(prefix, binPrefix, states);
    const count = Object.values(resolved).filter(Boolean).length;
    if (count > bestCount) {
      best = resolved;
      bestCount = count;
    }
  }
  return best;
}

/**
 * The integration names the bye line of a pool with an odd number of teams
 * "Exempt" (numbered "Exempt 2" when there are several). It is a label, not a
 * team: it never has an engagement id.
 * @param {any} name
 * @returns {boolean}
 */
export function isByeTeamName(name) {
  return /^exempt(?:[\s-]+\d+)?$/.test(String(name ?? "").trim().toLowerCase());
}

/**
 * Find an opponent's position in a standings table, by engagement id.
 * Returns null if there is no id, no standings array, or no such team.
 * @param {any} opponentId
 * @param {any} standings
 * @returns {any}
 */
export function findOpponentRank(opponentId, standings) {
  const found = findStandingById(standings, opponentId);
  return found ? (found.position ?? found.rank ?? null) : null;
}

/**
 * Format a numeric rank as an ordinal string in the given language.
 * `lang` is the already-resolved 2-letter language code (e.g. from
 * `(hass.locale.language || hass.language || "en").substring(0, 2)`).
 * Returns null for anything that isn't a positive integer.
 * @param {any} rank
 * @param {string} [lang]
 * @returns {string | null}
 */
export function formatRank(rank, lang) {
  if (rank === null || rank === undefined || rank === "" || typeof rank === "boolean" || isNaN(Number(rank))) {
    return null;
  }
  const num = parseInt(rank, 10);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }

  if (lang === "fr") {
    return num === 1 ? "1er" : `${num}e`;
  }

  const j = num % 10;
  const k = num % 100;
  if (j === 1 && k !== 11) {
    return `${num}st`;
  }
  if (j === 2 && k !== 12) {
    return `${num}nd`;
  }
  if (j === 3 && k !== 13) {
    return `${num}rd`;
  }
  return `${num}th`;
}

/**
 * Split a post-match score string ("51 - 46") into { my, opponent }, so the
 * card can style its own team's number distinctly from the opponent's
 * (quick "am I winning?" reading, instead of two identical-looking numbers).
 *
 * `score` must be formatted "home - away", like the calendar rows' `score`
 * (is_home true + "51 - 46" means the home team, ours, scored 51). The "last
 * match score" sensor is NOT in that order ("ours - theirs"): convert it with
 * sensorScoreToHomeAway() first. `isHome` is the same flag already used
 * everywhere else in this file to order left/right.
 *
 * The returned `mineFirst` flag tells the renderer in which order to draw the
 * two numbers so they match the home - away order of the score and of the
 * left / right team columns (our score goes on the right for away matches).
 *
 * Returns null (never guesses) when the string isn't a clean "NN - NN" pair
 * -- forfeits, walkovers, or a missing score ("-") all fall back to plain
 * text in the caller.
 */
/**
 * @param {any} score
 * @param {boolean} isHome
 * @returns {{ my: string, opponent: string, mineFirst: boolean } | null}
 */
export function splitScore(score, isHome) {
  if (typeof score !== "string") return null;
  const match = score.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
  if (!match) return null;
  const [, first, second] = match;
  // `mineFirst` is true when our team is the home side, i.e. our number comes
  // first in the "home - away" reading order. Away from home it is false and
  // the display must put the opponent's (home) number on the left.
  return isHome
    ? { my: first, opponent: second, mineFirst: true }
    : { my: second, opponent: first, mineFirst: false };
}

/**
 * Turn the "last match score" sensor into the "home - away" string that
 * splitScore() and the calendar rows use.
 *
 * That sensor is NOT written "home - away": the integration always writes
 * "<our score> - <opponent score>" (sensor.py, FFBBLastMatchScoreSensor),
 * whereas the calendar rows' `score` is "home - away". Reading the sensor as
 * "home - away" swapped the two numbers for every away match (a 43-42 win
 * away showed up as 43 - 42 with our 42 highlighted). The team_score /
 * opponent_score attributes are preferred when present; otherwise the state
 * is read as "ours - theirs". Anything that is not a clean pair is returned
 * unchanged, so forfeits and "-" still fall back to plain text.
 */
/**
 * @param {any} state
 * @param {any} attributes
 * @param {boolean} isHome
 * @returns {any}
 */
export function sensorScoreToHomeAway(state, attributes, isHome) {
  /** @param {any} value */
  const toInt = (value) => (/^\d+$/.test(String(value ?? "").trim()) ? Number(value) : null);
  let mine = toInt(attributes?.team_score);
  let theirs = toInt(attributes?.opponent_score);
  if (mine === null || theirs === null) {
    const pair = typeof state === "string" ? state.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/) : null;
    if (!pair) return state;
    mine = Number(pair[1]);
    theirs = Number(pair[2]);
  }
  return isHome ? `${mine} - ${theirs}` : `${theirs} - ${mine}`;
}

/**
 * Find a team's url-ish attribute on its standings row (found by engagement
 * id), trying each key in `urlKeys` in order. Returns null if there is no
 * such row, or none of urlKeys resolves to a safe URL (see sanitizeUrl).
 * @param {any} teamId
 * @param {any} standings
 * @param {string[]} urlKeys
 * @returns {string | null}
 */
export function findUrlInStandings(teamId, standings, urlKeys) {
  const match = findStandingById(standings, teamId);
  if (!match) {
    return null;
  }
  for (const key of urlKeys) {
    if (match[key]) {
      const url = sanitizeUrl(match[key]);
      if (url) {
        return url;
      }
    }
  }
  return null;
}

/**
 * Pick the first non-empty match list among the poule sensor, the next-match
 * sensor, the rank sensor, and (as a last resort) the configured entity
 * itself.
 */
/**
 * Put the calendar in the federation's official order, by round number
 * (J1, J2, J3, J4...). The integration lists the matches by date, so a match
 * played late (postponed J4 played on 24 Nov.) sits between J13 and J14 there,
 * whereas the FFBB site shows it between J3 and J5.
 *
 * Only done when it is safe: every row has a round number and no round
 * appears twice (a calendar with several phases, whose rounds start over,
 * keeps the integration's order). The input is never modified.
 */
/**
 * @param {any[]} matches
 * @returns {any[]}
 */
export function sortCalendarByRound(matches) {
  if (!Array.isArray(matches) || matches.length < 2) {
    return matches;
  }
  const rounds = matches.map((m) => {
    const n = parseInt(String(m?.round ?? "").trim(), 10);
    return Number.isFinite(n) ? n : null;
  });
  if (rounds.some((r) => r === null) || new Set(rounds).size !== rounds.length) {
    return matches;
  }
  return matches
    .map((m, i) => ({ m, r: /** @type {number} */ (rounds[i]) }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.m);
}

/**
 * @param {any} entities
 * @param {any} [configuredEntity]
 * @returns {any[]}
 */
export function extractCalendarMatches(entities, configuredEntity) {
  return sortCalendarByRound(pickCalendarMatches(entities, configuredEntity));
}

/**
 * @param {any} entities
 * @param {any} [configuredEntity]
 * @returns {any[]}
 */
function pickCalendarMatches(entities, configuredEntity) {
  const fromPoule =
    entities?.poule?.attributes?.calendar ||
    entities?.poule?.attributes?.matches ||
    entities?.poule?.attributes?.schedule;
  if (Array.isArray(fromPoule) && fromPoule.length > 0) {
    return fromPoule;
  }
  const fromNextDate =
    entities?.nextDate?.attributes?.calendar || entities?.nextDate?.attributes?.matches;
  if (Array.isArray(fromNextDate) && fromNextDate.length > 0) {
    return fromNextDate;
  }
  const fromRank =
    entities?.rank?.attributes?.calendar || entities?.rank?.attributes?.matches;
  if (Array.isArray(fromRank) && fromRank.length > 0) {
    return fromRank;
  }
  const fromConfigured =
    configuredEntity?.attributes?.calendar || configuredEntity?.attributes?.matches;
  if (Array.isArray(fromConfigured) && fromConfigured.length > 0) {
    return fromConfigured;
  }
  return [];
}

/**
 * Resolve a raw URL-ish attribute value into a safe absolute http(s) URL or local path.
 * @param {any} u
 * @returns {string | null}
 */
export function sanitizeUrl(u) {
  if (!u || typeof u !== "string") {
    return null;
  }
  const trimmed = u.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (
    trimmed.startsWith("/local/") ||
    trimmed.startsWith("/api/") ||
    trimmed.startsWith("/ffbb_tracker/")
  ) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `https://competitions.ffbb.com${trimmed}`;
  }
  return null;
}

/**
 * The time zone the card shows dates in (an IANA name such as "Europe/Paris"),
 * following the same rule as Home Assistant's own frontend and its time zone
 * setting in the user profile (`hass.locale.time_zone`):
 *   - "server": the zone of the Home Assistant instance, `hass.config.time_zone`;
 *   - a named zone: that zone;
 *   - "local" (the default) or unset: `undefined`, i.e. the browser's own zone.
 * Falls back to `undefined` when the zone to use is missing or invalid (older
 * Home Assistant, or a test without `hass`), instead of throwing.
 */
/**
 * @param {any} hass
 * @returns {string | undefined}
 */
export function resolveTimeZone(hass) {
  /** @param {any} name */
  const isZone = (name) => {
    if (typeof name !== "string" || !name.trim()) {
      return false;
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: name.trim() });
      return true;
    } catch {
      return false;
    }
  };
  const profile = hass?.locale?.time_zone;
  if (profile === "server") {
    const instance = hass?.config?.time_zone;
    return isZone(instance) ? instance.trim() : undefined;
  }
  if (profile !== "local" && isZone(profile)) {
    return profile.trim();
  }
  return undefined;
}

/**
 * Number of the calendar day `date` falls on in `timeZone` (the browser's zone
 * when undefined), as a count of days since 1970-01-01. Consecutive days differ
 * by exactly 1, whatever the length of the day (daylight saving time).
 * @param {Date} date
 * @param {string | undefined} timeZone
 * @returns {number}
 */
function calendarDayNumber(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  /** @param {string} type */
  const get = (type) => Number(parts.find((p) => p.type === type)?.value);
  return Math.round(Date.UTC(get("year"), get("month") - 1, get("day")) / 86_400_000);
}

/**
 * @param {any} dateStr
 * @returns {Date | null}
 */
function parseMatchDate(dateStr) {
  if (!dateStr || dateStr === "unknown" || dateStr === "unavailable") {
    return null;
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Check if dateStr falls on the same calendar day as now, in `timeZone`.
 * @param {any} dateStr
 * @param {Date} [now]
 * @param {string | undefined} [timeZone]
 * @returns {boolean}
 */
export function isToday(dateStr, now = new Date(), timeZone = undefined) {
  const d = parseMatchDate(dateStr);
  if (!d) {
    return false;
  }
  return calendarDayNumber(d, timeZone) === calendarDayNumber(now, timeZone);
}

/**
 * Check if `now` falls within the match day or the following calendar day (up to 23:59:59 of D+1), in `timeZone`.
 * @param {any} lastDateStr
 * @param {Date} [now]
 * @param {string | undefined} [timeZone]
 * @returns {boolean}
 */
export function isWithinDPlusOne(lastDateStr, now = new Date(), timeZone = undefined) {
  const matchDate = parseMatchDate(lastDateStr);
  if (!matchDate) {
    return false;
  }
  return (
    now.getTime() >= matchDate.getTime() &&
    calendarDayNumber(now, timeZone) <= calendarDayNumber(matchDate, timeZone) + 1
  );
}

/**
 * Check if `now` is at or past midnight of D-1 (calendar day before upcoming match), in `timeZone`.
 * @param {any} nextDateStr
 * @param {Date} [now]
 * @param {string | undefined} [timeZone]
 * @returns {boolean}
 */
export function isAtOrAfterDMinusOne(nextDateStr, now = new Date(), timeZone = undefined) {
  const matchDate = parseMatchDate(nextDateStr);
  if (!matchDate) {
    return false;
  }
  return calendarDayNumber(now, timeZone) >= calendarDayNumber(matchDate, timeZone) - 1;
}

/**
 * A match counts as "result pending" once it started more than this many
 * hours ago and still has no score. This is the FFBB Tracker integration's own
 * grace period for its next-match sensors, so the card and the entities agree
 * on which match is "next": a match that just ended stays "next" for this
 * long, then is waiting for its result rather than still to come.
 */
export const PENDING_RESULT_GRACE_HOURS = 3;

/**
 * The grace period the integration actually applies: it is never shorter than
 * the above, but grows with the user's "live window after the match" option
 * (up to 6 h) and the integration publishes it as `result_grace_hours` on the
 * next match date sensor. Falls back to PENDING_RESULT_GRACE_HOURS for an
 * older integration, a missing sensor, or a value that is not a positive number.
 */
/**
 * @param {any} entities
 * @returns {number}
 */
export function resolveGraceHours(entities) {
  const published = Number(entities?.nextDate?.attributes?.result_grace_hours);
  return Number.isFinite(published) && published > 0
    ? published
    : PENDING_RESULT_GRACE_HOURS;
}

// A calendar row has a score when `score` is non-empty or both numeric side scores exist.
/** @param {any} match */
const formatRowScore = (match) => {
  if (!match) return "";
  if (match.score) return String(match.score);
  if (match.home_score != null && match.away_score != null) {
    return `${match.home_score} - ${match.away_score}`;
  }
  return "";
};

// A calendar row has a result when it is flagged as played or carries a score.
/** @param {any} match */
const hasResult = (match) => Boolean(match && (match.is_played || formatRowScore(match)));

// Start time of a calendar row in ms, NaN when it has no usable date.
/** @param {any} match */
const matchTime = (match) => Date.parse(match?.date ?? match?.datetime);

/**
 * True for a calendar row that started more than `graceHours` ago (by default
 * PENDING_RESULT_GRACE_HOURS, see resolveGraceHours) and has neither a score
 * nor the "played" flag: it is over, its result just isn't known yet (the club
 * hasn't entered it, or it is delayed).
 * @param {any} match
 * @param {Date} [now]
 * @param {number} [graceHours]
 * @returns {boolean}
 */
export function isPendingResult(
  match,
  now = new Date(),
  graceHours = PENDING_RESULT_GRACE_HOURS,
) {
  // A bye round has no opponent and no game: it never waits for a result.
  if (!match || match.is_exempt || hasResult(match)) {
    return false;
  }
  const started = matchTime(match);
  if (Number.isNaN(started)) {
    return false;
  }
  return now.getTime() - started > graceHours * 3_600_000;
}

/**
 * Index of the calendar row that has no result yet while its planned date is
 * still inside the "D+1" window (the same two days a played match stays on
 * screen). Such a match stays displayed -- postponed or simply without a score
 * -- instead of jumping to the following match a few hours after its start.
 * -1 when there is none.
 *
 * Bye rounds (`is_exempt`) are deliberately NOT excluded here, unlike in
 * findNextMatchIndex() and isPendingResult(): a bye is a row of the calendar
 * like any other, so it stays on screen for the same two days, shown as
 * "Bye", before the card moves on. Without it the card would jump to the
 * following match the morning after a bye round. This is intended and covered
 * by calendar-navigation.test.js ("when the bye round is the last row of the
 * calendar"). Not a bug: do not add an `is_exempt` filter.
 */
/**
 * @param {any} matches
 * @param {Date} [now]
 * @param {string | undefined} [timeZone]
 * @returns {number}
 */
export function findRecentUnplayedIndex(matches, now = new Date(), timeZone = undefined) {
  if (!Array.isArray(matches)) {
    return -1;
  }
  let best = -1;
  let bestTime = -Infinity;
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const d = m?.date ?? m?.datetime;
    // No is_exempt check on purpose: see the note above.
    if (m && !hasResult(m) && d && isWithinDPlusOne(d, now, timeZone)) {
      const t = matchTime(m);
      const time = Number.isFinite(t) ? t : -Infinity;
      if (best === -1 || time >= bestTime) {
        best = i;
        bestTime = time;
      }
    }
  }
  return best;
}

/**
 * Index of the chronologically latest row in `matches` (falling back to the
 * last slot when no row carries a usable date). Needed because
 * `sortCalendarByRound` orders rows by round (J1..Jn), so a postponed early
 * round played after the final round sits earlier in the array.
 */
/**
 * @param {any} matches
 * @returns {number}
 */
function findLatestCalendarIndex(matches) {
  let best = -1;
  let bestTime = -Infinity;
  for (let i = 0; i < matches.length; i++) {
    const t = matchTime(matches[i]);
    if (Number.isFinite(t) && (best === -1 || t >= bestTime)) {
      best = i;
      bestTime = t;
    }
  }
  return best !== -1 ? best : matches.length - 1;
}

/**
 * Index of the most recent calendar row that has a result, by DATE (not by
 * round number or position: a postponed J4 played on 24 Nov. is more recent
 * than J13 played on 20 Nov.). Rows without a date lose against dated ones;
 * on equal dates the later row wins. -1 if none.
 */
/**
 * @param {any} matches
 * @returns {number}
 */
export function findLastPlayedIndex(matches) {
  if (!Array.isArray(matches)) {
    return -1;
  }
  let best = -1;
  let bestTime = -Infinity;
  for (let i = 0; i < matches.length; i++) {
    if (!hasResult(matches[i])) {
      continue;
    }
    const t = matchTime(matches[i]);
    const time = Number.isFinite(t) ? t : -Infinity;
    if (best === -1 || time >= bestTime) {
      best = i;
      bestTime = time;
    }
  }
  return best;
}

/**
 * Index of the next match of the calendar: the first row without a result
 * that is not already waiting for one. Rows waiting for a result are skipped
 * (they are neither upcoming nor finished); only when nothing else is left
 * does the first of them stand in, like the integration's own fallback.
 * A bye round (`is_exempt`) is never a next match: it has no opponent and is
 * never played, so it would otherwise stay "next" for ever once the real
 * matches are all done.
 */
/**
 * @param {any} matches
 * @param {Date} [now]
 * @param {number} [graceHours]
 * @returns {number}
 */
export function findNextMatchIndex(
  matches,
  now = new Date(),
  graceHours = PENDING_RESULT_GRACE_HOURS,
) {
  if (!Array.isArray(matches)) {
    return -1;
  }
  /** @param {any} m */
  const isBye = (m) => Boolean(m?.is_exempt);
  // The earliest by DATE among the candidates (the list is in round order, so
  // its first candidate is not necessarily the next one played). Rows without
  // a date come after dated ones; on equal dates the first row wins.
  /** @param {(m: any) => boolean} isCandidate */
  const earliest = (isCandidate) => {
    let best = -1;
    let bestTime = Infinity;
    matches.forEach((m, i) => {
      if (!isCandidate(m)) {
        return;
      }
      const t = matchTime(m);
      const time = Number.isFinite(t) ? t : Infinity;
      if (best === -1 || time < bestTime) {
        best = i;
        bestTime = time;
      }
    });
    return best;
  };
  const upcoming = earliest(
    (m) => !isBye(m) && !hasResult(m) && !isPendingResult(m, now, graceHours),
  );
  if (upcoming !== -1) {
    return upcoming;
  }
  return earliest((m) => !isBye(m) && !hasResult(m));
}

/**
 * Index of the row that comes just before ("prev") or just after ("next") the
 * given one IN TIME, whatever its position in the list. The list is in the
 * official round order, but the chevrons walk through the season by date: from
 * the J4 played on 24 Nov. "previous" is the J13 of 20 Nov., not the J3.
 * A row without a date keeps its place in the list; only the dated rows are
 * put in date order, among the places they occupy. -1 when there is no such
 * row.
 */
/**
 * @param {any} matches
 * @param {number} index
 * @param {string} direction
 * @returns {number}
 */
export function chronologicalNeighbourIndex(matches, index, direction) {
  if (!Array.isArray(matches) || !Number.isInteger(index) || index < 0 || index >= matches.length) {
    return -1;
  }
  const order = matches.map((_, i) => i);
  const datedSlots = order.filter((i) => Number.isFinite(matchTime(matches[i])));
  const datedByTime = [...datedSlots].sort(
    (a, b) => matchTime(matches[a]) - matchTime(matches[b]) || a - b,
  );
  datedSlots.forEach((slot, k) => {
    order[slot] = datedByTime[k];
  });
  const target = order.indexOf(index) + (direction === "prev" ? -1 : 1);
  return target >= 0 && target < order.length ? order[target] : -1;
}

/**
 * Index of the calendar row an entity describes: by match number when both
 * sides have one, otherwise by start time. -1 when nothing matches, so callers
 * can fall back to their own rule.
 */
/**
 * @param {any} matches
 * @param {{ matchNumber?: any, dateStr?: any }} [criteria]
 * @returns {number}
 */
export function findCalendarIndex(matches, { matchNumber, dateStr } = {}) {
  if (!Array.isArray(matches)) {
    return -1;
  }
  const wanted = String(matchNumber ?? "").trim();
  if (wanted) {
    const byNumber = matches.findIndex((m) => String(m?.match_number ?? "").trim() === wanted);
    if (byNumber !== -1) {
      return byNumber;
    }
  }
  const time = Date.parse(dateStr);
  if (Number.isNaN(time)) {
    return -1;
  }
  return matches.findIndex((m) => matchTime(m) === time);
}

/**
 * Resolve whether the card should display the last match (post-match / score view)
 * or the upcoming match view.
 */
/**
 * @param {{
 *   defaultView?: string,
 *   manualView?: string | null,
 *   isLive?: boolean,
 *   lastDate?: any,
 *   hasLastScore?: boolean,
 *   hasLastMatch?: boolean,
 *   nextDate?: any,
 *   hasNextMatch?: boolean,
 *   nextIsStale?: boolean,
 *   now?: Date,
 *   timeZone?: string | undefined,
 * }} [opts]
 * @returns {boolean}
 */
export function computeIsPostMatch({
  defaultView = "auto",
  manualView = null,
  isLive = false,
  lastDate = null,
  hasLastScore = false,
  hasLastMatch = true,
  nextDate = null,
  hasNextMatch = false,
  nextIsStale = false,
  now = new Date(),
  timeZone = undefined,
} = {}) {
  if (isLive || !hasLastMatch) {
    return false;
  }
  if (manualView !== null) {
    return manualView === "last";
  }
  if (defaultView === "next") {
    return false;
  }
  // `nextIsStale` is true only for a postponed/unplayed next match that is OLDER
  // than the last played match: it is not really upcoming, so it must not hide
  // that last match (it stays reachable with the chevrons). A postponed match
  // that is the most recent one keeps being displayed as before.
  if (defaultView === "last") {
    if (!hasLastScore) {
      return false;
    }
    if (hasNextMatch && !nextIsStale && isAtOrAfterDMinusOne(nextDate, now, timeZone)) {
      return false;
    }
    return true;
  }

  if (hasLastScore && (nextIsStale || isWithinDPlusOne(lastDate, now, timeZone))) {
    return true;
  }
  return false;
}

/**
 * Sort standings array numerically by position (or rank) ascending.
 */
// Which card(s) the person wants to see: the match card, the standings
// card, or both. Falls back to "match" for anything unset or invalid, since
// that is the card's original, single-card behaviour.
// DEPRECATED: legacy 2-card `display_mode` support ("match" | "standings" |
// "both") is scheduled for removal in an upcoming release now that all three
// cards are toggled independently via `show_*_card`.
export const DISPLAY_MODES = ["match", "standings", "both"];

/**
 * A sensor value, or "" when it is empty, "unknown" or "unavailable".
 * @param {any} value
 * @returns {any}
 */
export function validStateOrEmpty(value) {
  return value && value !== "unknown" && value !== "unavailable" ? value : "";
}

/**
 * DEPRECATED: legacy 2-card `display_mode` resolver, to be removed in an
 * upcoming release once dashboards use `show_match_card` / `show_stats_card` /
 * `show_standings_card`.
 * @param {any} config
 * @returns {string}
 */
export function resolveDisplayMode(config) {
  return DISPLAY_MODES.includes(config?.display_mode) ? config.display_mode : "match";
}

/**
 * DEPRECATED: legacy 2-card `display_mode` migration helper, scheduled for
 * removal in an upcoming release so legacy handling does not need ongoing
 * maintenance. Translates `display_mode` ("match" | "standings" | "both")
 * into `show_*_card` booleans when none of them is explicitly configured.
 * @param {any} rawConfig
 * @returns {Record<string, any>}
 */
export function applyLegacyDisplayMode(rawConfig) {
  if (!rawConfig || typeof rawConfig !== "object") {
    return {};
  }
  const hasExplicit =
    rawConfig.show_match_card !== undefined ||
    rawConfig.show_stats_card !== undefined ||
    rawConfig.show_standings_card !== undefined;
  if (hasExplicit || !rawConfig.display_mode) {
    return rawConfig;
  }
  const mode = resolveDisplayMode(rawConfig);
  return {
    ...rawConfig,
    show_match_card: mode !== "standings",
    show_stats_card: false,
    show_standings_card: mode !== "match",
  };
}

/**
 * Resolve which sub-cards are visible: the match card, the team stats ("Datas")
 * card, and/or the standings card.
 * @param {any} config
 * @returns {{ match: boolean, stats: boolean, standings: boolean }}
 */
export function resolveVisibleCards(config) {
  const hasExplicit =
    config?.show_match_card !== undefined ||
    config?.show_stats_card !== undefined ||
    config?.show_standings_card !== undefined;
  if (hasExplicit) {
    return {
      match: config?.show_match_card !== false,
      stats: Boolean(config?.show_stats_card),
      standings: Boolean(config?.show_standings_card),
    };
  }
  // DEPRECATED: legacy 2-card `display_mode` fallback, to be removed soon.
  const mode = resolveDisplayMode(config);
  return {
    match: mode !== "standings",
    stats: false,
    standings: mode !== "match",
  };
}

// getCardSize() units for Home Assistant's masonry view, where 1 unit is
// roughly 50 pixels (see https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/#sizing-in-masonry-view).
//
// The match card's own layout does not depend on live data -- the two team
// panels, the timer and the footer are always roughly the same height -- so
// it keeps the flat estimate the card has always used.
//
// The standings card, on the other hand, grows with the size of the pool: a
// table for a 20-team pool is nowhere near the same height as an 8-team
// one, so a single flat constant left it badly undersized in masonry view
// once display_mode could show it (alone, or under the match card).
const MATCH_CARD_SIZE = 3;
const COMPACT_MATCH_CARD_SIZE = 1;
const COMPACT_MATCH_FOOTER_SIZE = 2;
const STATS_CARD_SIZE = 3;

export const COMPACT_MATCH_LAYOUTS = ["compact_symmetric", "compact_aligned"];

/**
 * Resolve the normalized match-card layout ("full" or one of COMPACT_MATCH_LAYOUTS).
 * @param {any} config
 * @returns {string}
 */
export function resolveMatchCardLayout(config) {
  const layout = config?.match_card_layout;
  return COMPACT_MATCH_LAYOUTS.includes(layout) ? layout : "full";
}

/**
 * True when the match card uses one of the compact mobile layouts.
 * @param {any} config
 * @returns {boolean}
 */
export function isCompactMatchLayout(config) {
  return resolveMatchCardLayout(config) !== "full";
}
// Card header + optional subtitle + the two-row FFBB column group header.
const STANDINGS_HEADER_SIZE = 3;
// A body row is roughly half a size unit tall, so every 2 teams add 1 unit.
const TEAMS_PER_SIZE_UNIT = 2;

/**
 * @param {number} teamCount
 * @returns {number}
 */
export function estimateStandingsCardSize(teamCount) {
  const rows = Number.isFinite(teamCount) && teamCount > 0 ? teamCount : 0;
  return STANDINGS_HEADER_SIZE + Math.ceil(rows / TEAMS_PER_SIZE_UNIT);
}


/**
 * Estimates getCardSize() for the whole card, given the config (for visible
 * sub-cards) and the standings array the standings card would render
 * (entities.rank?.attributes?.standings) -- the exact same source of truth
 * render() uses, so the estimate never drifts from what is actually shown.
 * @param {{ config?: any, standings?: any }} [opts]
 * @returns {number}
 */
export function estimateCardSize({ config, standings } = {}) {
  const visible = resolveVisibleCards(config);
  const teamCount = Array.isArray(standings) ? standings.length : 0;
  let total = 0;
  if (visible.match) {
    total += isCompactMatchLayout(config)
      ? (config?.compact_info_bar ? COMPACT_MATCH_FOOTER_SIZE : COMPACT_MATCH_CARD_SIZE)
      : MATCH_CARD_SIZE;
  }
  if (visible.stats) total += STATS_CARD_SIZE;
  if (visible.standings) total += estimateStandingsCardSize(teamCount);
  return total || 1;
}

/**
 * @param {any} standings
 * @returns {any[]}
 */
export function sortStandings(standings) {
  if (!Array.isArray(standings)) {
    return [];
  }
  return [...standings].sort((a, b) => {
    /** @param {any} item */
    const parsePos = (item) => {
      const num = parseInt(item?.position ?? item?.rank, 10);
      return isNaN(num) ? 999 : num;
    };
    return parsePos(a) - parsePos(b);
  });
}

/**
 * @param {string} property
 * @param {string} value
 * @returns {boolean | null}
 */
function browserCssSupports(property, value) {
  if (typeof CSS !== "undefined" && typeof CSS.supports === "function") {
    return CSS.supports(property, value);
  }
  return null;
}

const COLOR_PATTERN =
  /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|rgba|hsl|hsla)\(\s*[\d.]+%?(deg)?\s*[,\s]\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?(\s*[,/]\s*[\d.]+%?)?\s*\))$/i;

/**
 * Whether `value` is a usable CSS color (hex, rgb(), hsl(), a named color,
 * var(--x)...). The browser's own CSS parser decides when available; anything
 * that could break out of the style declaration is always rejected.
 * `supports` is injectable so the logic can be tested without a browser.
 */
/**
 * @param {any} value
 * @param {(property: string, value: string) => boolean | null} [supports]
 * @returns {boolean}
 */
export function isValidCssColor(value, supports = browserCssSupports) {
  if (typeof value !== "string") {
    return false;
  }
  const v = value.trim();
  if (!v || /[;{}<>\\"']/.test(v)) {
    return false;
  }
  const verdict = supports("color", v);
  if (typeof verdict === "boolean") {
    return verdict;
  }
  return COLOR_PATTERN.test(v);
}

/**
 * Resolve theme, custom color, or default basketball accent color from configuration.
 * An invalid custom color (e.g. "bleu" instead of "#1e88e5") falls back to the
 * default orange instead of silently producing no accent at all.
 */
/**
 * @param {any} config
 * @returns {string}
 */
export function resolveAccentColor(config) {
  const mode = config?.accent_color || "default";
  if (mode === "theme") {
    return "var(--primary-color)";
  }
  if (mode === "custom" && isValidCssColor(config?.custom_accent_color)) {
    return config.custom_accent_color.trim();
  }
  return "#ff6b00";
}

/**
 * Decide whether times should be shown in 12-hour (AM/PM) or 24-hour format,
 * following the same rules as Home Assistant's own frontend.
 *
 * `timeFormat` is the user's profile setting, `hass.locale.time_format`:
 *   - "12"     -> always 12-hour   ("am_pm" is accepted as an alias)
 *   - "24"     -> always 24-hour   ("twenty_four" is accepted as an alias)
 *   - "language" (default) -> whatever `language` uses by convention
 *     (en-US -> 12-hour, en-GB / fr -> 24-hour)
 *   - "system" -> whatever the browser / operating system prefers
 * Anything unknown behaves like "language". Never throws; returns a boolean
 * (true = 12-hour).
 */
/**
 * @param {any} timeFormat
 * @param {string | undefined} [language]
 * @returns {boolean}
 */
export function resolveHour12(timeFormat, language) {
  if (timeFormat === "12" || timeFormat === "am_pm") {
    return true;
  }
  if (timeFormat === "24" || timeFormat === "twenty_four") {
    return false;
  }
  const locale = timeFormat === "system" ? undefined : language;
  try {
    const resolved = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions();
    if (typeof resolved.hour12 === "boolean") {
      return resolved.hour12;
    }
    return resolved.hourCycle === "h12" || resolved.hourCycle === "h11";
  } catch {
    return false;
  }
}

/**
 * Format a match date string into weekday, day/month and time parts.
 *
 * `options.hour12` (see resolveHour12) forces 12-hour (true) or 24-hour
 * (false) time. It is applied through `hourCycle` ("h12" / "h23") rather than
 * the `hour12` flag, because `hour12: false` makes some browsers print
 * midnight as "24:00". When omitted, the locale's own default is used.
 */
/**
 * @param {any} dateStr
 * @param {string} [lang="en-US"]
 * @param {{ hour12?: boolean, timeZone?: string }} [options]
 * @returns {{ weekday: string, day: string, time: string } | null}
 */
export function formatDate(dateStr, lang = "en-US", { hour12, timeZone } = {}) {
  if (!dateStr || dateStr === "unknown" || dateStr === "unavailable") {
    return null;
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    return null;
  }

  /** @type {Intl.DateTimeFormatOptions} */
  const timeOptions =
    typeof hour12 === "boolean"
      ? { hour: hour12 ? "numeric" : "2-digit", minute: "2-digit", hourCycle: hour12 ? "h12" : "h23" }
      : { hour: "2-digit", minute: "2-digit" };

  // `timeZone` is the zone the dates are shown in (see resolveTimeZone). An
  // unknown name throws a RangeError: retry in the browser's zone.
  /**
   * @param {string} locale
   * @param {string | undefined} tz
   */
  const formatWith = (locale, tz) => ({
    weekday: d.toLocaleDateString(locale, { weekday: "short", timeZone: tz }),
    day: d.toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: tz }),
    time: d.toLocaleTimeString(locale, { ...timeOptions, timeZone: tz }),
  });

  try {
    return formatWith(lang || "en-US", timeZone);
  } catch {
    try {
      return formatWith(lang || "en-US", undefined);
    } catch {
      return formatWith("en-US", undefined);
    }
  }
}

/**
 * Find the official or external team page URL from sensor attributes or standings.
 * Prioritizes direct match sensor attributes (team_url / opponent_url) before scanning standings.
 * Never falls back to competition/poule URLs.
 */
/**
 * @param {{
 *   isHome?: boolean,
 *   isMyTeam?: boolean,
 *   teamId?: any,
 *   entities?: any,
 *   opponentSensor?: any,
 *   selectedEntity?: any,
 * }} [opts]
 * @returns {string | null}
 */
export function findTeamUrl({
  isHome = true,
  isMyTeam = isHome,
  teamId = "",
  entities = {},
  opponentSensor = null,
  selectedEntity = null,
} = {}) {
  /**
   * @param {any} obj
   * @param {string[]} keys
   */
  const searchAttrs = (obj, keys) => {
    if (!obj || typeof obj !== "object") return null;
    for (const k of keys) {
      if (obj[k]) {
        const url = sanitizeUrl(obj[k]);
        if (url) return url;
      }
    }
    return null;
  };

  if (isMyTeam) {
    const directTeamUrl = searchAttrs(opponentSensor?.attributes, [
      "team_url",
      "team_link",
    ]);
    if (directTeamUrl) return directTeamUrl;

    const entitiesToCheck = [
      selectedEntity,
      entities?.nextDate,
      entities?.lastDate,
      entities?.rank,
    ];
    for (const ent of entitiesToCheck) {
      const found = searchAttrs(ent?.attributes, ["team_url", "team_link"]);
      if (found) return found;
    }

    const standings = entities?.rank?.attributes?.standings || selectedEntity?.attributes?.standings;
    const foundInStandings = findUrlInStandings(teamId, standings, ["team_url", "url", "link"]);
    if (foundInStandings) return foundInStandings;
  } else {
    const directOppUrl = searchAttrs(opponentSensor?.attributes, [
      "opponent_url",
      "opponent_team_url",
      "opponent_link",
    ]);
    if (directOppUrl) return directOppUrl;

    const standings = entities?.rank?.attributes?.standings || selectedEntity?.attributes?.standings;
    const foundInStandings = findUrlInStandings(teamId, standings, ["team_url", "url", "link"]);
    if (foundInStandings) return foundInStandings;
  }

  return null;
}

/**
 * Resolve a team logo for a calendar match row.
 * Prioritizes the logo on the match row, then my team's sensor logo, then the
 * next / last opponent sensors (when they describe this very team, by
 * engagement id), then the standings row of the team, and falls back to
 * DEFAULT_FALLBACK_LOGO. A bye slot (no engagement id) never resolves a logo.
 */
/**
 * @param {{
 *   teamId?: any,
 *   matchLogo?: any,
 *   isMyTeam?: boolean,
 *   myTeamLogo?: any,
 *   nextOpponentId?: any,
 *   nextOpponentLogo?: any,
 *   lastOpponentId?: any,
 *   lastOpponentLogo?: any,
 *   standings?: any,
 * }} [opts]
 * @returns {string}
 */
export function resolveCalendarTeamLogo({
  teamId = "",
  matchLogo = null,
  isMyTeam = false,
  myTeamLogo = null,
  nextOpponentId = "",
  nextOpponentLogo = null,
  lastOpponentId = "",
  lastOpponentLogo = null,
  standings = null,
} = {}) {
  const safeDirect = sanitizeUrl(matchLogo);
  if (safeDirect) {
    return safeDirect;
  }

  const safeMyTeamLogo = sanitizeUrl(myTeamLogo);
  if (isMyTeam && safeMyTeamLogo && safeMyTeamLogo !== DEFAULT_FALLBACK_LOGO) {
    return safeMyTeamLogo;
  }

  const id = engagementId(teamId);
  if (id) {
    if (engagementId(nextOpponentId) === id) {
      const safeOpp = sanitizeUrl(nextOpponentLogo);
      if (safeOpp) {
        return safeOpp;
      }
    }

    if (engagementId(lastOpponentId) === id) {
      const safeLastOpp = sanitizeUrl(lastOpponentLogo);
      if (safeLastOpp) {
        return safeLastOpp;
      }
    }

    const foundInStandings = findUrlInStandings(id, standings, [
      "team_logo_url",
      "opponent_logo_url",
      "logo_url",
      "logo",
      "team_logo",
      "club_logo",
      "crest",
      "image",
      "image_url",
      "badge",
    ]);
    if (foundInStandings) {
      return foundInStandings;
    }
  }

  if (isMyTeam && safeMyTeamLogo) {
    return safeMyTeamLogo;
  }

  return DEFAULT_FALLBACK_LOGO;
}

/**
 * Pure view-model derivation: turns raw entity state + configuration into the
 * flat set of structured values the template requires.
 */
/**
 * @param {{
 *   entities?: Record<string, any>,
 *   config?: Record<string, any>,
 *   manualView?: string | null,
 *   matchIndex?: number | null,
 *   states?: Record<string, any>,
 *   lang?: string,
 *   locale?: string | null,
 *   hour12?: boolean | undefined,
 *   t?: (k: string, fallback?: string) => string,
 *   isPreview?: boolean,
 *   now?: Date,
 *   instanceLanguage?: string,
 *   timeZone?: string | undefined,
 * }} [opts]
 */
export function computeViewModel({
  entities = {},
  config = {},
  manualView = null,
  matchIndex = null,
  states = {},
  lang = "fr",
  locale = null,
  hour12 = undefined,
  t = (k, fallback = "") => fallback,
  isPreview = false,
  now = new Date(),
  instanceLanguage = "",
  timeZone = undefined,
} = {}) {
  /** @param {any} s */
  const isValidState = (s) => Boolean(s && s !== "unknown" && s !== "unavailable");

  const isLiveSensor = Boolean(entities.matchInProgress && entities.matchInProgress.state === "on");
  // The live match is only the DEFAULT view: once the user steps away with the
  // chevrons (manualView / matchIndex), the card shows that other match.
  const isLiveDefault = isLiveSensor && manualView === null && typeof matchIndex !== "number";
  const lastScoreState = entities.lastScore?.state;
  const hasLastScore = isValidState(lastScoreState);
  const nextDateState = entities.nextDate?.state;
  const hasNextMatch = isValidState(nextDateState);

  const hasLastMatchData =
    hasLastScore ||
    isValidState(entities.lastOpponent?.state) ||
    isValidState(entities.lastDate?.state);
  const hasNextMatchData = hasNextMatch || isValidState(entities.nextOpponent?.state);

  const selectedEntity = config.entity && states ? states[config.entity] : null;
  const calendarMatches = extractCalendarMatches(entities, selectedEntity);
  const hasCalendar = Array.isArray(calendarMatches) && calendarMatches.length > 0;

  const lastPlayedIndex = hasCalendar ? findLastPlayedIndex(calendarMatches) : -1;
  const graceHours = resolveGraceHours(entities);
  const nextMatchIndex = hasCalendar
    ? findNextMatchIndex(calendarMatches, now, graceHours)
    : -1;

  // Nothing left to play (the sensors and the calendar both say so): show the
  // last match rather than an empty "next match" with a placeholder opponent.
  // An explicit choice -- "next" in the config, or the toggle -- still wins, and
  // so does a row inside its two-day window (a bye round that is the last row
  // stays on screen like any match, see recentUnplayedIndex below).
  const nothingLeftToPlay =
    hasCalendar &&
    nextMatchIndex === -1 &&
    findRecentUnplayedIndex(calendarMatches, now, timeZone) === -1 &&
    !hasNextMatch &&
    hasLastScore &&
    !isLiveDefault &&
    manualView === null &&
    config.default_match_view !== "next";

  const defaultIsPostMatch = nothingLeftToPlay || computeIsPostMatch({
    defaultView: config.default_match_view || "auto",
    manualView,
    isLive: isLiveDefault,
    lastDate: entities.lastDate?.state,
    hasLastScore,
    hasLastMatch: hasLastMatchData,
    nextDate: nextDateState,
    hasNextMatch,
    nextIsStale:
      Boolean(entities.nextDate?.attributes?.is_stale) &&
      Date.parse(nextDateState) < Date.parse(entities.lastDate?.state),
    now,
    timeZone,
  });

  // An unplayed match keeps the screen for two days after its planned date
  // (postponed or just without a score), unless a result is being shown or the
  // user explicitly requested "next" (via config or manual toggle).
  const recentUnplayedIndex =
    hasCalendar &&
    !isLiveDefault &&
    !defaultIsPostMatch &&
    manualView === null &&
    config.default_match_view !== "next" &&
    typeof matchIndex !== "number"
      ? findRecentUnplayedIndex(calendarMatches, now, timeZone)
      : -1;
  // During a live match the card shows THAT match by default, but the chevrons
  // and the calendar popup still let the user move to another match.
  const effectiveMatchIndex =
    typeof matchIndex === "number"
      ? matchIndex
      : recentUnplayedIndex !== -1
        ? recentUnplayedIndex
        : null;

  // Until the user steps through the carousel, the card shows the match the
  // last/next sensors describe -- which the integration picks by date. The
  // chevrons navigate from currentIndex, so it has to be that very match:
  // taking the calendar's first row without a score instead made "previous"
  // skip a past match whose result was missing, and "next" land on it.
  // Entities without a match number or a date matching a row (an older
  // integration) fall back to the calendar-only rule.
  /** @param {string} sensorId */
  const shownIndex = (sensorId) =>
    hasCalendar
      ? findCalendarIndex(calendarMatches, {
          matchNumber: entities[sensorId]?.attributes?.match_number,
          dateStr: entities[sensorId]?.state,
        })
      : -1;
  /**
   * @param {number} preferred
   * @param {number} fallback
   */
  const pickIndex = (preferred, fallback) => (preferred !== -1 ? preferred : fallback);
  const shownLastIndex = shownIndex("lastDate");
  const shownNextIndex = shownIndex("nextDate");
  const lastSensorIndex = pickIndex(shownLastIndex, lastPlayedIndex);
  const nextSensorIndex = pickIndex(shownNextIndex, nextMatchIndex);
  const endOfSeasonIndex = hasCalendar ? findLatestCalendarIndex(calendarMatches) : 0;

  let currentIndex;
  if (typeof effectiveMatchIndex === "number" && hasCalendar) {
    currentIndex = Math.max(0, Math.min(effectiveMatchIndex, calendarMatches.length - 1));
  } else if (manualView === "last") {
    currentIndex = lastSensorIndex !== -1 ? lastSensorIndex : 0;
  } else if (manualView === "next") {
    currentIndex = nextSensorIndex !== -1 ? nextSensorIndex : endOfSeasonIndex;
  } else if (defaultIsPostMatch) {
    currentIndex = lastSensorIndex !== -1 ? lastSensorIndex : 0;
  } else {
    // Nothing left to play: stay at the chronological end of the season, like
    // the "next" toggle does, so "previous" still has somewhere to go.
    currentIndex = nextSensorIndex !== -1 ? nextSensorIndex : endOfSeasonIndex;
  }

  // The live match is the one the next sensor describes; when there is no next
  // match left, it is the last one of the season.
  const liveIndex = hasCalendar
    ? (nextSensorIndex !== -1 ? nextSensorIndex : (endOfSeasonIndex !== -1 ? endOfSeasonIndex : lastSensorIndex))
    : -1;
  // "Live" only describes the match actually on screen, so the Live badge, the
  // title and the timer disappear when the user browses another match.
  const isLive = isLiveSensor && (
    hasCalendar && liveIndex !== -1
      ? currentIndex === liveIndex
      : manualView === null || manualView === "next"
  );

  const isCarouselMatch = typeof effectiveMatchIndex === "number" && hasCalendar && Boolean(calendarMatches[currentIndex]);
  const currentCalMatch = isCarouselMatch ? calendarMatches[currentIndex] : null;

  const isPostMatch = !isLive && (currentCalMatch
    ? hasResult(currentCalMatch)
    : defaultIsPostMatch);

  const canToggleView = (
    (hasCalendar && calendarMatches.length > 1) ||
    (hasLastMatchData && hasNextMatchData)
  );

  // The chevrons walk through the calendar by date (the list itself is in
  // round order), so the neighbours are looked up in time.
  const hasCalendarNav = hasCalendar && calendarMatches.length > 1;
  const chevronPrevIndex = hasCalendarNav
    ? chronologicalNeighbourIndex(calendarMatches, currentIndex, "prev")
    : -1;
  const chevronNextIndex = hasCalendarNav
    ? chronologicalNeighbourIndex(calendarMatches, currentIndex, "next")
    : -1;

  const canGoPrev = hasCalendarNav ? chevronPrevIndex !== -1 : !isPostMatch;

  const canGoNext = hasCalendarNav ? chevronNextIndex !== -1 : isPostMatch;

  const calMatchDate = currentCalMatch ? (currentCalMatch.date ?? currentCalMatch.datetime) : null;
  const isGameDay = !isPostMatch && !isLive && (
    currentCalMatch
      ? Boolean(calMatchDate && isToday(calMatchDate, now, timeZone))
      : (hasNextMatch && isToday(nextDateState, now, timeZone))
  );

  const officialTeamName = entities.poule?.attributes?.team || "";
  const configuredTeamName = asText(config.custom_team_name).trim();
  const teamName = configuredTeamName || officialTeamName || t("card.unknown_team", "My team");
  // Teams are identified by engagement id, never by name.
  const teamId = engagementId(entities.poule?.attributes?.engagement_id);

  let isHome;
  let opponentName;
  let opponentId;
  let teamLogoUrl;
  let opponentLogoUrl;
  let leftUrl;
  let rightUrl;
  let gymName;
  let gymCity;
  let gymAddress;
  let targetDateStr;
  let roundNumber;
  let isStale;
  let isExempt;

  const currentOpponentSensor = isPostMatch ? entities.lastOpponent : entities.nextOpponent;
  const rawOpponent = currentOpponentSensor?.state;

  if (currentCalMatch) {
    const homeName = currentCalMatch.home_team || "";
    const awayName = currentCalMatch.away_team || "";
    const { isHomeMyTeam } = calendarRowSides(currentCalMatch, teamId);

    isHome = isHomeMyTeam;
    opponentName = isHome ? awayName : homeName;
    const homeId = engagementId(currentCalMatch.home_engagement_id);
    const awayId = engagementId(currentCalMatch.away_engagement_id);
    opponentId = isHome ? awayId : homeId;

    // The next/last opponent sensors describe the *next/last* match, not
    // necessarily the one the carousel is showing. Resolve each side by
    // engagement id (match logo -> sensor if the id matches -> standings) so a
    // carousel row never inherits another opponent's logo.
    /** @param {string} id */
    const sensorAttrs = (id) => entities[id]?.attributes;
    const nextOpponentId = engagementId(sensorAttrs("nextOpponent")?.opponent_engagement_id);
    const lastOpponentId = engagementId(sensorAttrs("lastOpponent")?.opponent_engagement_id);
    const myTeamSensorLogo =
      sensorAttrs("nextOpponent")?.team_logo_url ||
      sensorAttrs("lastOpponent")?.team_logo_url ||
      sensorAttrs("nextDate")?.team_logo_url ||
      sensorAttrs("lastDate")?.team_logo_url ||
      null;
    const standingsForLogos = entities.rank?.attributes?.standings;
    // When the carousel is showing exactly the match the opponent sensor
    // describes (the next one, or the last played one), that sensor's
    // opponent logo is authoritative.
    const sensorIsThisMatch = isPostMatch
      ? currentIndex === lastSensorIndex
      : currentIndex === nextSensorIndex;
    const sensorOpponentLogo = sensorIsThisMatch
      ? sanitizeUrl(currentOpponentSensor?.attributes?.opponent_logo_url)
      : null;
    /**
     * @param {string} name
     * @param {string} sideId
     * @param {any} matchLogo
     * @param {boolean} isMyTeam
     */
    const resolveSide = (name, sideId, matchLogo, isMyTeam) => {
      const resolved = resolveCalendarTeamLogo({
        teamId: isMyTeam ? teamId : sideId,
        matchLogo,
        isMyTeam,
        myTeamLogo: myTeamSensorLogo,
        nextOpponentId,
        nextOpponentLogo: sensorAttrs("nextOpponent")?.opponent_logo_url,
        lastOpponentId,
        lastOpponentLogo: sensorAttrs("lastOpponent")?.opponent_logo_url,
        standings: standingsForLogos,
      });
      if (resolved === DEFAULT_FALLBACK_LOGO && !isMyTeam && !isByeTeamName(name) && sensorOpponentLogo) {
        return sensorOpponentLogo;
      }
      return resolved;
    };

    const homeCalLogo = resolveSide(
      homeName,
      homeId,
      currentCalMatch.home_logo || currentCalMatch.home_team_logo,
      isHome,
    );
    const awayCalLogo = resolveSide(
      awayName,
      awayId,
      currentCalMatch.away_logo || currentCalMatch.away_team_logo,
      !isHome,
    );

    teamLogoUrl = isHome ? homeCalLogo : awayCalLogo;
    opponentLogoUrl = isHome ? awayCalLogo : homeCalLogo;

    // Calendar rows carry no team URLs, so resolve each side like the logos:
    // explicit row URL -> my team's sensor URL -> the opponent sensor URL
    // (only when it describes this very match, or its id matches) ->
    // standings lookup by engagement id.
    /**
     * @param {string} name
     * @param {string} sideId
     * @param {any} rowUrl
     * @param {boolean} isMyTeam
     */
    const resolveSideUrl = (name, sideId, rowUrl, isMyTeam) => {
      if (!isMyTeam && isByeTeamName(name)) {
        return null;
      }
      const direct = sanitizeUrl(rowUrl);
      if (direct) {
        return direct;
      }
      if (isMyTeam) {
        return findTeamUrl({
          isHome: true,
          teamId,
          entities,
          opponentSensor: currentOpponentSensor,
          selectedEntity,
        });
      }
      if (sensorIsThisMatch) {
        const fromSensor = sanitizeUrl(currentOpponentSensor?.attributes?.opponent_url);
        if (fromSensor) {
          return fromSensor;
        }
      }
      for (const [sensor, sensorId] of [
        [entities.nextOpponent, nextOpponentId],
        [entities.lastOpponent, lastOpponentId],
      ]) {
        if (sideId && sensorId === sideId) {
          const u = sanitizeUrl(sensor?.attributes?.opponent_url);
          if (u) {
            return u;
          }
        }
      }
      return findUrlInStandings(sideId, standingsForLogos, ["team_url", "url", "link"]);
    };

    leftUrl = resolveSideUrl(homeName, homeId, currentCalMatch.home_url, isHome);
    rightUrl = resolveSideUrl(awayName, awayId, currentCalMatch.away_url, !isHome);

    gymName = currentCalMatch.gym_name || "";
    gymCity = currentCalMatch.gym_city || "";
    gymAddress = currentCalMatch.formatted_address || "";
    targetDateStr = currentCalMatch.date ?? currentCalMatch.datetime ?? null;
    roundNumber = String(currentCalMatch.round ?? "");
    isStale = Boolean(currentCalMatch.is_stale);
    isExempt = Boolean(currentCalMatch.is_exempt) || isByeTeamName(opponentName);
  } else {
    opponentName = isValidState(rawOpponent) ? rawOpponent : t("card.unknown_opponent", "Opponent");
    opponentId = engagementId(currentOpponentSensor?.attributes?.opponent_engagement_id);

    isHome = isPostMatch
      ? (entities.lastScore?.attributes?.is_home ?? entities.lastDate?.attributes?.is_home ?? true)
      : (entities.nextVenue?.state === "home" || entities.nextOpponent?.attributes?.is_home === true);

    teamLogoUrl = sanitizeUrl(currentOpponentSensor?.attributes?.team_logo_url) || DEFAULT_FALLBACK_LOGO;
    opponentLogoUrl = sanitizeUrl(currentOpponentSensor?.attributes?.opponent_logo_url) || DEFAULT_FALLBACK_LOGO;

    leftUrl = findTeamUrl({
      isHome,
      teamId: isHome ? teamId : opponentId,
      entities,
      opponentSensor: currentOpponentSensor,
      selectedEntity,
    });
    rightUrl = findTeamUrl({
      isHome: !isHome,
      teamId: isHome ? opponentId : teamId,
      entities,
      opponentSensor: currentOpponentSensor,
      selectedEntity,
    });

    roundNumber = isPostMatch
      ? (entities.lastDate?.attributes?.round || "")
      : (entities.nextDate?.attributes?.round || "");

    // The venue must belong to the match on screen: a "last match" card used
    // to show the venue of the NEXT match (it always read the next-match
    // sensors), e.g. a home win drawn next to an away gym.
    if (isPostMatch) {
      gymName = entities.lastDate?.attributes?.gym_name || "";
      gymCity = entities.lastDate?.attributes?.gym_city || "";
      gymAddress = entities.lastDate?.attributes?.formatted_address || "";
    } else {
      gymName = entities.nextLocation?.attributes?.gym_name || entities.nextOpponent?.attributes?.gym_name || "";
      gymCity = entities.nextLocation?.attributes?.gym_city || entities.nextOpponent?.attributes?.gym_city || "";
      gymAddress =
        entities.nextLocation?.attributes?.formatted_address ||
        entities.nextOpponent?.attributes?.formatted_address ||
        "";
    }
    targetDateStr = isPostMatch ? entities.lastDate?.state : entities.nextDate?.state;
    isStale = Boolean(entities.nextDate?.attributes?.is_stale);
    isExempt = !isPostMatch && (Boolean(entities.nextDate?.attributes?.is_exempt) || isByeTeamName(rawOpponent));
  }

  // A bye round has no opposing team: show a translated "Exempt" instead of
  // the integration's placeholder name, and strip any rank/link/entity tied to
  // the placeholder opponent.
  if (isExempt) {
    opponentName = t("card.exempt", "Bye");
    opponentId = "";
    if (isHome) {
      rightUrl = null;
    } else {
      leftUrl = null;
    }
  }

  const leftName = isHome ? teamName : opponentName;
  const rightName = isHome ? opponentName : teamName;
  const leftLogo = isHome ? teamLogoUrl : opponentLogoUrl;
  const rightLogo = isHome ? opponentLogoUrl : teamLogoUrl;
  const opponentEntityId = isExempt ? null : currentOpponentSensor?.entity_id;
  const leftEntityId = isHome ? config.entity : opponentEntityId;
  const rightEntityId = isHome ? opponentEntityId : config.entity;

  const competition = validStateOrEmpty(entities.poule?.attributes?.competition);
  const pouleName = validStateOrEmpty(entities.poule?.state);

  const dateFormatted = formatDate(targetDateStr, locale || lang, { hour12, timeZone });
  // The sensor writes its letters in the instance's language; show them in the
  // card's (a French "D-V-V-V" reads "L-W-W-W" in an English card).
  const cardFormLetters = {
    win: t("card.form_letter_win", "W"),
    loss: t("card.form_letter_loss", "L"),
    draw: t("card.form_letter_draw", "D"),
  };
  const formStreak = localizeFormStreak(
    entities.form?.attributes?.current_streak || "",
    instanceLanguage,
    cardFormLetters,
  );
  const rawFormSequence = entities.form?.state;
  const formSequence = isValidState(rawFormSequence)
    ? localizeFormSequence(rawFormSequence, instanceLanguage, cardFormLetters)
    : rawFormSequence;
  const hasValidForm = isValidState(formSequence);

  const displayFormSequence = hasValidForm
    ? formSequence
    : (isPreview ? localizeFormSequence("V-V-D-V-N", "fr", cardFormLetters) : "");
  const displayFormSource = hasValidForm ? String(rawFormSequence) : (isPreview ? "V-V-D-V-N" : "");
  const displayFormLang = hasValidForm ? instanceLanguage : "fr";
  const displayFormTokens = displayFormSource
    .split("-")
    .filter(Boolean)
    .map((rawChar) => ({
      result: formResultOf(rawChar, displayFormLang),
      label: localizeFormSequence(rawChar, displayFormLang, cardFormLetters),
    }));
  const displayFormStreak = hasValidForm
    ? formStreak
    : (isPreview ? localizeFormStreak("2V", "fr", cardFormLetters) : "");
  const showFormBlock = config.show_form && (hasValidForm || isPreview);
  const coloredForm = Boolean(config.colored_form);

  // The venue row exists only for matches whose gym is known, which made the
  // card grow and shrink as the matches changed. When the calendar knows a gym
  // for any match, the row keeps its place (empty) for the others, so the card
  // keeps one height. With no gym anywhere there is nothing to hold a place for.
  const reserveVenueRow =
    Boolean(config.show_venue) &&
    hasCalendar &&
    calendarMatches.some((m) => m && (m.gym_name || m.gym_city));

  const showTitle = config.show_title !== false;
  const configuredTitle = asText(config.title).trim();
  let defaultTitle = t("card.default_title", "Next match");
  if (isLive) {
    defaultTitle = t("card.live_title", "Live match");
  } else if (isPostMatch) {
    // Only the most recent played match is "the last match"; any older one
    // browsed with the chevrons is just a played match.
    const isOlderPlayedMatch =
      Boolean(currentCalMatch) && lastPlayedIndex !== -1 && currentIndex !== lastPlayedIndex;
    defaultTitle = isOlderPlayedMatch
      ? t("card.played_title", "Played match")
      : t("card.last_title", "Last match");
  } else if (isExempt) {
    defaultTitle = t("card.exempt_title", "Bye week");
  } else if (isStale) {
    defaultTitle = t("card.postponed_title", "Postponed match");
  }
  // A custom title is shown as a PREFIX in front of the dynamic status
  // ("Next match" / "Live match" / "Last match"), the same way a custom
  // standings_title is a prefix in front of the pool name below -- instead
  // of replacing it outright and losing that live-status information.
  const titleText = configuredTitle ? `${configuredTitle} • ${defaultTitle}` : defaultTitle;
  const titleIcon = config.icon !== undefined ? config.icon : "mdi:basketball";
  const logoSizeClass = `logo-box-${config.logo_size || "medium"}`;

  // Which card(s) the person wants to see: match, stats ("Datas"), and/or
  // standings. Each card keeps its own title/icon below -- this only decides
  // whether each sub-card is rendered.
  const displayMode = resolveDisplayMode(config);
  const visibleCards = resolveVisibleCards(config);
  const matchCardLayout = resolveMatchCardLayout(config);
  const isCompactMatch = matchCardLayout !== "full";
  const showCompactFooter = Boolean(config.compact_info_bar);
  const configuredStatsTitle = asText(config.stats_title).trim();
  const statsTitle = configuredStatsTitle || t("card.stats_title", "Team stats");
  const statsIcon = config.stats_icon !== undefined ? config.stats_icon : "mdi:chart-donut";
  const showStatsDetails = config.show_stats_details !== false;
  const coloredStats = Boolean(config.colored_stats);
  const configuredStandingsTitle = asText(config.standings_title).trim();
  const standingsTitle = configuredStandingsTitle || t("card.standings_title", "Standings");
  const standingsIcon = config.standings_icon !== undefined ? config.standings_icon : "mdi:format-list-numbered";

  const showRank = config.show_rank !== false;
  const rawUserRank = entities.rank?.state;
  const userRankNum = isValidState(rawUserRank) ? rawUserRank : null;
  const opponentRankNum = isExempt
    ? null
    : findOpponentRank(opponentId, entities.rank?.attributes?.standings);

  const userRankFormatted = formatRank(userRankNum, lang);
  const opponentRankFormatted = formatRank(opponentRankNum, lang);

  let leftRank = isHome ? userRankFormatted : opponentRankFormatted;
  let rightRank = isHome ? opponentRankFormatted : userRankFormatted;

  if (isPreview && showRank) {
    if (!leftRank && (isHome || !isExempt)) {
      leftRank = isHome ? formatRank(2, lang) : formatRank(5, lang);
    }
    if (!rightRank && (!isHome || !isExempt)) {
      rightRank = isHome ? formatRank(5, lang) : formatRank(2, lang);
    }
  }

  // A past match still waiting for its result is shown with a "result
  // pending" badge instead of as an upcoming one (including past D+2 before
  // any carousel navigation, when nextDate still points to that calendar row).
  // A match the integration already flags as stale keeps its existing
  // "postponed" badge.
  const pendingCandidate =
    currentCalMatch ||
    (!isPostMatch && shownNextIndex !== -1 ? calendarMatches[shownNextIndex] : null);
  const isResultPending =
    Boolean(pendingCandidate) &&
    !isPostMatch &&
    !isLive &&
    !isStale &&
    !isExempt &&
    isPendingResult(pendingCandidate, now, graceHours);

  const disableExternalLinks = Boolean(config.disable_external_links);
  const isCalendarClickable = !disableExternalLinks && !isLive && !isPostMatch && !isResultPending && !isStale && !isExempt && Boolean(targetDateStr);
  const isLogoClickable = Boolean(
    config.logo_click_action &&
    config.logo_click_action !== "none" &&
    !(disableExternalLinks && config.logo_click_action === "team_url")
  );
  const isVenueClickable = !disableExternalLinks;
  const hasStandingsData = Array.isArray(entities.rank?.attributes?.standings) && entities.rank.attributes.standings.length > 0;
  const accentColor = resolveAccentColor(config);

  // Calendar rows carry "home - away"; the sensor carries "ours - theirs".
  // The last score / last result sensors describe the LAST played match. They
  // are only trusted when no calendar row is shown (legacy setups) or when the
  // row on screen is the exact match those sensors describe, never for another
  // match of the carousel.
  const sensorDescribesShownMatch =
    !currentCalMatch || (isPostMatch && currentIndex === lastSensorIndex);
  const sensorScore = sensorDescribesShownMatch && isValidState(entities.lastScore?.state)
    ? sensorScoreToHomeAway(entities.lastScore.state, entities.lastScore.attributes, isHome)
    : null;
  const displayedScore = formatRowScore(currentCalMatch) || sensorScore || "-";
  /** @param {any} v */
  const asResult = (v) => (RESULT_VALUES.includes(v) ? v : null);
  const displayedResult =
    asResult(currentCalMatch?.result) ||
    (sensorDescribesShownMatch ? asResult(entities.lastResult?.state) : null);
  const scoreParts = splitScore(displayedScore, isHome);

  return {
    isValidState,
    isLive,
    lastScoreState,
    hasLastScore,
    nextDateState,
    hasNextMatch,
    hasLastMatchData,
    hasNextMatchData,
    canToggleView,
    canGoPrev,
    canGoNext,
    chevronPrevIndex,
    chevronNextIndex,
    currentIndex,
    hasCalendar,
    calendarMatches,
    displayedScore,
    displayedResult,
    scoreParts,
    isPostMatch,
    isGameDay,
    currentOpponentSensor,
    officialTeamName,
    configuredTeamName,
    teamName,
    rawOpponent,
    opponentName,
    teamId,
    opponentId,
    isHome,
    teamLogoUrl,
    opponentLogoUrl,
    leftName,
    rightName,
    leftLogo,
    rightLogo,
    leftUrl,
    rightUrl,
    leftEntityId,
    rightEntityId,
    competition,
    pouleName,
    roundNumber,
    gymName,
    gymCity,
    gymAddress,
    targetDateStr,
    dateFormatted,
    formStreak,
    formSequence,
    hasValidForm,
    isPreview,
    displayFormSequence,
    displayFormTokens,
    displayFormStreak,
    showFormBlock,
    coloredForm,
    reserveVenueRow,
    showTitle,
    configuredTitle,
    titleText,
    titleIcon,
    displayMode,
    visibleCards,
    matchCardLayout,
    isCompactMatch,
    showCompactFooter,
    statsTitle,
    statsIcon,
    showStatsDetails,
    coloredStats,
    standingsTitle,
    standingsIcon,
    logoSizeClass,
    showRank,
    rawUserRank,
    userRankNum,
    opponentRankNum,
    userRankFormatted,
    opponentRankFormatted,
    leftRank,
    rightRank,
    isCalendarClickable,
    isLogoClickable,
    isVenueClickable,
    hasStandingsData,
    accentColor,
    isStale,
    isExempt,
    isResultPending,
  };
}