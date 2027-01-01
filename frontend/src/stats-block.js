// "Team stats" ("Datas") card -- an <ha-card> displaying season performance
// gauges (win rate, points scored, points conceded) plus an optional compact
// details strip (averages per game, points difference, home/away record).
//
// Follows the same self-contained module structure as standings-block.js:
// computeTeamStats() extracts metrics purely from existing sensors (standings,
// rank attributes, and season calendar), while renderStatsBlock() and
// statsBlockStyles render a native Home Assistant card tinted with the card's
// accent color.

import { html, css, nothing } from "lit";
import {
  calendarRowSides,
  findStandingById,
  isByeTeamName,
  splitScore,
} from "./pure.js";

const INVALID_STATES = ["unknown", "unavailable"];

/**
 * @typedef {(key: string, fallback?: string) => string} TranslateFn
 * @typedef {{ played: number, wins: number, losses: number, draws: number }} SplitRecord
 */

/**
 * @param {any} value
 * @returns {number | null}
 */
function toNum(value) {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Round to 1 decimal place cleanly.
 * @param {number | null} total
 * @param {number} played
 * @returns {number | null}
 */
function avgPerGame(total, played) {
  if (total === null || played <= 0) {
    return null;
  }
  return Math.round((total / played) * 10) / 10;
}

/**
 * Compute team statistics from official FFBB standings first, falling back to
 * rank attributes and played calendar fixtures when standings fields are absent.
 * @param {{
 *   standings?: any,
 *   rankAttributes?: any,
 *   calendarMatches?: any,
 *   teamId?: string | number | null,
 * }} [opts]
 */
export function computeTeamStats({
  standings = null,
  rankAttributes = null,
  calendarMatches = null,
  teamId = null,
} = {}) {
  const standing = findStandingById(standings, teamId);

  let played = toNum(standing?.played);
  let wins = toNum(standing?.wins ?? standing?.won);
  let losses = toNum(standing?.losses ?? standing?.lost);
  const draws = toNum(standing?.draws);
  const pointsFor = toNum(standing?.points_for);
  const pointsAgainst = toNum(standing?.points_against);
  const standingDiff = toNum(standing?.points_diff);

  if (played === null) played = toNum(rankAttributes?.played);
  if (wins === null) wins = toNum(rankAttributes?.won);
  if (losses === null) losses = toNum(rankAttributes?.lost);

  let calPlayed = 0;
  let calWins = 0;
  let calLosses = 0;
  let calDraws = 0;
  let calPointsFor = 0;
  let calPointsAgainst = 0;
  let hasCalScores = false;

  /** @type {SplitRecord} */
  const home = { played: 0, wins: 0, losses: 0, draws: 0 };
  /** @type {SplitRecord} */
  const away = { played: 0, wins: 0, losses: 0, draws: 0 };

  if (Array.isArray(calendarMatches)) {
    for (const m of calendarMatches) {
      if (!m || m.is_exempt || isByeTeamName(m.home_team) || isByeTeamName(m.away_team)) {
        continue;
      }
      if (!m.is_played && !m.score) {
        continue;
      }
      const { isHomeMyTeam } = calendarRowSides(m, teamId);
      const parts = splitScore(m.score, isHomeMyTeam);
      let outcome = m.result === "win" || m.result === "loss" || m.result === "draw" ? m.result : null;

      if (parts) {
        const myPts = Number(parts.my);
        const oppPts = Number(parts.opponent);
        calPointsFor += myPts;
        calPointsAgainst += oppPts;
        hasCalScores = true;
        if (!outcome) {
          outcome = myPts > oppPts ? "win" : myPts < oppPts ? "loss" : "draw";
        }
      }

      if (!m.is_played && !outcome) {
        continue;
      }

      calPlayed += 1;
      const bucket = isHomeMyTeam ? home : away;
      bucket.played += 1;
      if (outcome === "win") {
        calWins += 1;
        bucket.wins += 1;
      } else if (outcome === "loss") {
        calLosses += 1;
        bucket.losses += 1;
      } else if (outcome === "draw") {
        calDraws += 1;
        bucket.draws += 1;
      }
    }
  }

  const finalPlayed = played ?? (calPlayed > 0 ? calPlayed : 0);
  const finalWins = wins ?? (calPlayed > 0 ? calWins : 0);
  const finalLosses = losses ?? (calPlayed > 0 ? calLosses : 0);
  const finalDraws = draws ?? (calPlayed > 0 ? calDraws : 0);
  const finalPointsFor = pointsFor ?? (hasCalScores ? calPointsFor : null);
  const finalPointsAgainst = pointsAgainst ?? (hasCalScores ? calPointsAgainst : null);
  const pointsDiff =
    standingDiff ??
    (finalPointsFor !== null && finalPointsAgainst !== null
      ? finalPointsFor - finalPointsAgainst
      : null);

  const winRate = finalPlayed > 0 ? Math.round((finalWins / finalPlayed) * 100) : null;
  const avgFor = avgPerGame(finalPointsFor, finalPlayed);
  const avgAgainst = avgPerGame(finalPointsAgainst, finalPlayed);

  let scoredRatio = 0;
  let concededRatio = 0;
  if (finalPointsFor !== null && finalPointsAgainst !== null) {
    const totalPts = finalPointsFor + finalPointsAgainst;
    if (totalPts > 0) {
      scoredRatio = Math.round((finalPointsFor / totalPts) * 100);
      concededRatio = 100 - scoredRatio;
    }
  } else {
    scoredRatio = finalPointsFor !== null && finalPointsFor > 0 ? 100 : 0;
    concededRatio = finalPointsAgainst !== null && finalPointsAgainst > 0 ? 100 : 0;
  }

  const hasData = finalPlayed > 0 || finalPointsFor !== null || finalPointsAgainst !== null;

  return {
    hasData,
    played: finalPlayed,
    wins: finalWins,
    losses: finalLosses,
    draws: finalDraws,
    winRate,
    pointsFor: finalPointsFor,
    pointsAgainst: finalPointsAgainst,
    pointsDiff,
    avgFor,
    avgAgainst,
    scoredRatio,
    concededRatio,
    home: home.played > 0 ? home : null,
    away: away.played > 0 ? away : null,
  };
}

/**
 * @param {number} value
 * @param {string} lang
 * @returns {string}
 */
function formatDecimal(value, lang) {
  const fixed = value.toFixed(1);
  return lang === "fr" ? fixed.replace(".", ",") : fixed;
}

/**
 * @param {SplitRecord} rec
 * @param {string} winL
 * @param {string} lossL
 * @param {string} drawL
 * @returns {string}
 */
function formatRecord(rec, winL, lossL, drawL) {
  return rec.draws > 0
    ? `${rec.wins}${winL}-${rec.draws}${drawL}-${rec.losses}${lossL}`
    : `${rec.wins}${winL}-${rec.losses}${lossL}`;
}

const RING_RADIUS = 42;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Render one circular gauge ring. All `<circle>` elements live directly inside
 * `<svg>` (never via nested `html\`...\``) so Lit keeps them in the SVG
 * namespace and browsers render the dynamic progress arc cleanly.
 * @param {{
 *   valueText: string,
 *   ratio: number,
 *   label: string,
 *   sublabel?: string,
 *   toneClass: string,
 *   accentValue?: boolean,
 * }} opts
 */
function renderRingGauge({ valueText, ratio, label, sublabel = "", toneClass, accentValue = false }) {
  const clamped = Math.max(0, Math.min(100, ratio));
  const dashArray = RING_CIRCUMFERENCE.toFixed(2);
  const dashOffset = ((1 - clamped / 100) * RING_CIRCUMFERENCE).toFixed(2);
  return html`
    <div class="stat-gauge ${toneClass}">
      <div class="stat-ring-wrap">
        <svg class="stat-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="stat-ring-track" cx="50" cy="50" r="42"></circle>
          <circle
            class="stat-ring-fill ${clamped <= 0 ? "is-empty" : ""}"
            cx="50"
            cy="50"
            r="42"
            stroke-dasharray=${dashArray}
            stroke-dashoffset=${dashOffset}
          ></circle>
        </svg>
        <div class="stat-ring-value ${accentValue ? "stat-value-accent" : ""}">${valueText}</div>
      </div>
      <div class="stat-gauge-label">${label}</div>
      ${sublabel ? html`<div class="stat-gauge-sublabel">${sublabel}</div>` : nothing}
    </div>
  `;
}

/**
 * Renders the team statistics ("Datas") card as its own <ha-card>.
 * @param {{
 *   standings?: any,
 *   rankAttributes?: any,
 *   calendarMatches?: any,
 *   poule?: string,
 *   competition?: string,
 *   teamId?: string | number | null,
 *   accentColor?: string,
 *   title?: string,
 *   icon?: string,
 *   compact?: boolean,
 *   spaced?: boolean,
 *   showDetails?: boolean,
 *   coloredStats?: boolean,
 *   lang?: string,
 *   t: TranslateFn,
 * }} opts
 */
export function renderStatsBlock({
  standings,
  rankAttributes,
  calendarMatches,
  poule,
  competition,
  teamId,
  accentColor,
  title,
  icon,
  compact = false,
  spaced = false,
  showDetails = true,
  coloredStats = false,
  lang = "en",
  t,
}) {
  const stats = computeTeamStats({ standings, rankAttributes, calendarMatches, teamId });
  const pouleText = poule && !INVALID_STATES.includes(poule) ? poule : "";
  const competitionText = competition && !INVALID_STATES.includes(competition) ? competition : "";
  const cardTitle = title || t("card.stats_title", "Team stats");
  const cardIcon = icon !== undefined ? icon : "mdi:chart-donut";

  const winL = t("card.form_letter_win", "W");
  const lossL = t("card.form_letter_loss", "L");
  const drawL = t("card.form_letter_draw", "D");

  const recordText = stats.played > 0
    ? `(${formatRecord({ played: stats.played, wins: stats.wins, losses: stats.losses, draws: stats.draws }, winL, lossL, drawL)})`
    : "";

  const perGameLabel = t("card.stats_per_game", "/ Game");
  const avgForText =
    showDetails && stats.avgFor !== null
      ? `(${formatDecimal(stats.avgFor, lang)} ${perGameLabel})`
      : "";
  const avgAgainstText =
    showDetails && stats.avgAgainst !== null
      ? `(${formatDecimal(stats.avgAgainst, lang)} ${perGameLabel})`
      : "";

  const hasHomeOrAway = Boolean(stats.home || stats.away);
  const homeRec = stats.home ? formatRecord(stats.home, winL, lossL, drawL) : "-";
  const awayRec = stats.away ? formatRecord(stats.away, winL, lossL, drawL) : "-";
  const colon = lang === "fr" ? "\u00a0:" : ":";

  const bothChips = hasHomeOrAway && stats.pointsDiff !== null;
  const hasDetails = showDetails && (stats.pointsDiff !== null || hasHomeOrAway);
  const winToneClass = !coloredStats
    ? "stat-gauge-accent"
    : stats.winRate !== null && stats.winRate > 50
      ? "stat-gauge-win-pos"
      : stats.winRate !== null && stats.winRate < 50
        ? "stat-gauge-win-neg"
        : "stat-gauge-accent";

  return html`
    <ha-card
      class="stats-card ${compact ? "stats-compact" : ""} ${spaced ? "stats-spaced" : ""}"
      style="--ffbb-accent-color: ${accentColor || "#ff6b00"};"
    >
      <div class="stats-card-header">
        ${cardIcon ? html`<ha-icon icon=${cardIcon}></ha-icon>` : nothing}
        <span>${cardTitle}${pouleText ? ` • ${pouleText}` : ""}</span>
      </div>
      ${competitionText ? html`<div class="stats-card-subtitle">${competitionText}</div>` : nothing}
      <div class="stats-card-body">
        <div class="stats-card-surface">
          ${stats.hasData
            ? html`
                <div class="stats-rings-grid">
                  ${renderRingGauge({
                    valueText: stats.winRate !== null ? `${stats.winRate}%` : "-",
                    ratio: stats.winRate ?? 0,
                    label: t("card.stats_wins_label", "wins"),
                    sublabel: recordText,
                    toneClass: winToneClass,
                    accentValue: true,
                  })}
                  ${renderRingGauge({
                    valueText: stats.pointsFor !== null ? String(stats.pointsFor) : "-",
                    ratio: stats.scoredRatio,
                    label: t("card.stats_points_scored", "points scored"),
                    sublabel: avgForText,
                    toneClass: "stat-gauge-accent",
                    accentValue: true,
                  })}
                  ${renderRingGauge({
                    valueText: stats.pointsAgainst !== null ? String(stats.pointsAgainst) : "-",
                    ratio: stats.concededRatio,
                    label: t("card.stats_points_conceded", "points conceded"),
                    sublabel: avgAgainstText,
                    toneClass: coloredStats ? "stat-gauge-neutral" : "stat-gauge-accent",
                  })}
                </div>
                ${hasDetails
                  ? html`
                      <div class="stats-details-row ${bothChips ? "stats-details-aligned" : ""}">
                        ${hasHomeOrAway
                          ? html`
                              <div class="stat-detail-chip stat-detail-homeaway">
                                <span class="stat-detail-label">${t("card.stats_home_away", "Home / Away")}${colon}</span>
                                <span class="stat-detail-value">${homeRec}<span class="stat-detail-sep">/</span>${awayRec}</span>
                              </div>
                            `
                          : nothing}
                        ${stats.pointsDiff !== null
                          ? html`
                              <div class="stat-detail-chip stat-detail-diff">
                                <span class="stat-detail-label">${t("card.stats_points_diff", "Points diff")}${colon}</span>
                                <span class="stat-detail-value ${stats.pointsDiff > 0 ? "diff-pos" : stats.pointsDiff < 0 ? "diff-neg" : ""}">
                                  ${stats.pointsDiff > 0 ? `+${stats.pointsDiff}` : String(stats.pointsDiff)}
                                </span>
                              </div>
                            `
                          : nothing}
                      </div>
                    `
                  : nothing}
              `
            : html`<div class="stats-empty-text">${t("card.no_stats", "No statistics available yet.")}</div>`}
        </div>
      </div>
    </ha-card>
  `;
}

export const statsBlockStyles = css`
  .stats-card {
    display: block;
    overflow: hidden;
    container-type: inline-size;
  }
  .stats-card.stats-spaced {
    margin-top: 12px;
  }
  .stats-card-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 16px 4px;
    font-weight: 700;
    font-size: 1.05em;
    color: var(--primary-text-color);
  }
  .stats-card-header ha-icon {
    color: var(--ffbb-accent-color, #ff6b00);
    --mdc-icon-size: 20px;
  }
  .stats-card:not(.stats-compact) .stats-card-header {
    padding: 16px 16px 0 16px;
    font-size: 1.7em;
    font-weight: 600;
  }
  .stats-card:not(.stats-compact) .stats-card-header ha-icon {
    --mdc-icon-size: 28px;
  }
  .stats-card-subtitle {
    padding: 0 16px 6px;
    font-size: 0.82em;
    color: var(--secondary-text-color);
  }
  .stats-card-body {
    padding: 10px 16px 16px;
  }
  .stats-card-surface {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .stats-rings-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    align-items: start;
  }
  .stat-gauge {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    min-width: 0;
  }
  .stat-gauge-win-pos {
    --ring-color: var(--success-color, #43a047);
    --ring-bg: rgba(67, 160, 71, 0.1);
    --ring-track: rgba(67, 160, 71, 0.22);
  }
  .stat-gauge-win-neg {
    --ring-color: var(--error-color, #e53935);
    --ring-bg: rgba(229, 57, 53, 0.1);
    --ring-track: rgba(229, 57, 53, 0.22);
  }
  .stat-gauge-accent {
    --ring-color: var(--ffbb-accent-color, #ff6b00);
    --ring-bg: rgba(255, 107, 0, 0.1);
    --ring-track: rgba(255, 107, 0, 0.22);
  }
  .stat-gauge-neutral {
    --ring-color: var(--secondary-text-color, #9e9e9e);
    --ring-bg: rgba(158, 158, 158, 0.08);
    --ring-track: rgba(158, 158, 158, 0.22);
  }
  .stat-ring-wrap {
    position: relative;
    width: 80px;
    height: 80px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ring-bg, rgba(255, 107, 0, 0.1));
    background: color-mix(in srgb, var(--ring-color, #ff6b00) 10%, transparent);
  }
  .stat-ring-svg {
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }
  .stat-ring-track {
    fill: none;
    stroke: var(--ring-track, rgba(255, 107, 0, 0.22));
    stroke: color-mix(in srgb, var(--ring-color, #ff6b00) 22%, transparent);
    stroke-width: 7.5;
  }
  .stat-ring-fill {
    fill: none;
    stroke: var(--ring-color, #ff6b00);
    stroke-width: 7.5;
    stroke-linecap: round;
    transition: stroke-dashoffset 0.35s ease, opacity 0.2s ease;
  }
  .stat-ring-fill.is-empty {
    opacity: 0;
  }
  .stat-ring-value {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.16em;
    font-weight: 800;
    color: var(--primary-text-color);
  }
  .stat-ring-value.stat-value-accent {
    color: var(--ring-color, #ff6b00);
  }
  .stat-gauge-label {
    margin-top: 7px;
    font-size: 0.84em;
    font-weight: 600;
    color: var(--secondary-text-color);
    line-height: 1.25;
  }
  .stat-gauge-sublabel {
    font-size: 0.8em;
    font-weight: 500;
    color: var(--secondary-text-color);
    opacity: 0.9;
    line-height: 1.25;
  }
  .stats-details-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 10px;
    padding-top: 10px;
    border-top: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
  }
  .stats-details-row.stats-details-aligned {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    align-items: center;
  }
  .stats-details-aligned .stat-detail-homeaway {
    grid-column: 1;
    justify-self: safe center;
    white-space: nowrap;
  }
  .stats-details-aligned .stat-detail-diff {
    grid-column: 2 / span 2;
    justify-self: center;
    white-space: nowrap;
  }
  @container (max-width: 400px) {
    .stats-details-row.stats-details-aligned {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
    }
  }
  .stat-detail-chip {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    font-size: 0.95em;
    padding: 5px 12px;
    border-radius: 999px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.16));
  }
  .stat-detail-label {
    font-weight: 400;
    color: var(--secondary-text-color);
  }
  .stat-detail-value {
    font-weight: 700;
    color: var(--primary-text-color);
  }
  .stat-detail-sep {
    font-weight: 400;
    color: var(--secondary-text-color);
    opacity: 0.55;
    margin: 0 6px;
  }
  .stat-detail-value.diff-pos {
    color: var(--success-color, #43a047);
  }
  .stat-detail-value.diff-neg {
    color: var(--error-color, #e53935);
  }
  .stats-empty-text {
    text-align: center;
    padding: 14px 8px;
    color: var(--secondary-text-color);
    font-style: italic;
  }
  @media (max-width: 400px) {
    .stats-rings-grid {
      gap: 6px;
    }
    .stat-ring-wrap {
      width: 68px;
      height: 68px;
    }
    .stat-ring-value {
      font-size: 1em;
    }
    .stat-gauge-label,
    .stat-gauge-sublabel {
      font-size: 0.76em;
    }
  }
`;
