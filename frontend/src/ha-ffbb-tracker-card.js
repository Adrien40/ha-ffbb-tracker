import { LitElement, html, nothing } from "lit";
import { CARD_VERSION } from "./version.js";
import { DEFAULT_CONFIG } from "./config-defaults.js";
import {
  DEFAULT_FALLBACK_LOGO,
  applyLegacyDisplayMode,
  computeViewModel,
  calendarRowSides,
  engagementId,
  validStateOrEmpty,
  resolveVisibleCards,
  formResultOf,
  localizeFormSequence,
  localizeFormStreak,
  estimateCardSize,
  extractCalendarMatches,
  findStubEntity,
  findNextMatchIndex,
  formatDate,
  isByeTeamName,
  isCompactMatchLayout,
  isPendingResult,
  isValidCssColor,
  resolveCalendarTeamLogo,
  resolveEntities,
  resolveGraceHours,
  resolveHour12,
  resolveTimeZone,
  sortStandings,
  splitScore,
} from "./pure.js";
import { resolveLang, getTranslations, translate } from "./translations.js";
import { cardStyles } from "./styles.js";
import { renderStandingsBlock, standingsBlockStyles, renderDetailedTable, renderStandingsLogo, standingsRowLabel, isByeStanding } from "./standings-block.js";
import { renderStatsBlock, statsBlockStyles } from "./stats-block.js";
import "./card-editor.js";

class FFBBCard extends LitElement {
  static get properties() {
    return {
      hass: { attribute: false },
      _config: { state: true },
      _activeModal: { state: true },
      _manualView: { state: true },
      _matchIndex: { state: true },
    };
  }

  constructor() {
    super();
    /** @type {any} */
    this.hass = undefined;
    /** @type {boolean | undefined} */
    this.preview = undefined;
    /** @type {any} */
    this._config = undefined;
    /** @type {string | null} */
    this._warnedAccentColor = null;
    this._translationsLang = "en";
    this._translations = getTranslations("en");
    /** @type {string | null} */
    this._activeModal = null;
    /** @type {string | null} */
    this._manualView = null;
    /** @type {number | null} */
    this._matchIndex = null;
    /** @type {Element | null} */
    this._modalTrigger = null;
  }

  static async getConfigElement() {
    return document.createElement("ffbb-tracker-card-editor");
  }

  // Home Assistant passes `hass` first. A card picked from the picker gets one
  // of the team's sensors so that its preview is a card and not an error; with
  // none installed yet the entity stays empty (setConfig then says what to do).
  /** @param {any} hass */
  static getStubConfig(hass) {
    return {
      entity: findStubEntity(hass),
      ...DEFAULT_CONFIG,
    };
  }

  getCardSize() {
    const entities = this._config ? this._resolveEntities() : null;
    return estimateCardSize({ config: this._config, standings: entities?.rank?.attributes?.standings });
  }

  // min_rows only sets the floor a person can drag-resize the card down to
  // in Home Assistant's sections view -- it is not an estimate of the
  // card's actual (content-driven) height, which always adapts on its own
  // regardless of this value. A flat, conservative 3 is used for every
  // display_mode instead of a per-config/per-mode estimate: an earlier
  // version tried to calibrate this against a repo screenshot, which
  // turned out to be outdated -- chasing an exact content-height estimate
  // here solves the wrong problem anyway.
  getGridOptions() {
    const visible = resolveVisibleCards(this._config);
    if (visible.match && !visible.stats && !visible.standings && isCompactMatchLayout(this._config)) {
      return {
        columns: 12,
        min_columns: 6,
        min_rows: 1,
      };
    }
    return {
      columns: 12,
      min_columns: 9,
      min_rows: 3,
    };
  }

  /** @param {Record<string, any>} config */
  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error("Please define an entity from the FFBB Tracker integration.");
    }
    // DEPRECATED: legacy 2-card `display_mode` migration, scheduled for removal
    // in an upcoming release so old configs do not need ongoing maintenance.
    const normalized = applyLegacyDisplayMode(config);
    /** @type {Record<string, any>} */
    const next = {
      ...DEFAULT_CONFIG,
      ...normalized,
    };
    // The visual editor calls setConfig again on the SAME card element for every
    // change: what the person had navigated to (a match, the "next"/"last"
    // toggle, an open popup) belongs to the previous settings.
    const previous = this._config;
    if (previous) {
      if (previous.entity !== next.entity || previous.default_match_view !== next.default_match_view) {
        this._matchIndex = null;
        this._manualView = null;
      }
      if (previous.entity !== next.entity || !resolveVisibleCards(next).match) {
        this._activeModal = null;
      }
    }
    this._config = next;
    this._warnIfInvalidAccentColor();
  }

  // Silent no-op for every mode except "custom" -- a bad value there falls
  // back to the default orange in computeViewModel, so this only exists to
  // surface *why* the color didn't apply, once per distinct bad value (not
  // once per render), instead of failing silently.
  _warnIfInvalidAccentColor() {
    const { accent_color: mode, custom_accent_color: color } = this._config;
    const value = String(color ?? "").trim();
    if (mode !== "custom" || !value || isValidCssColor(value)) {
      return;
    }
    if (this._warnedAccentColor !== value) {
      this._warnedAccentColor = value;
      console.warn(
        `[FFBB Tracker Card] custom_accent_color "${value}" is not a valid CSS color (use e.g. #1e88e5 or "blue"): the default orange is used.`
      );
    }
  }

  /** @param {Map<string, any>} changedProperties */
  willUpdate(changedProperties) {
    super.willUpdate(changedProperties);
    if (changedProperties.has("hass") && this.hass) {
      const lang = resolveLang(this.hass);
      if (lang !== this._translationsLang) {
        this._translationsLang = lang;
        this._translations = getTranslations(lang);
      }
    }
  }

  /**
   * @param {string} key
   * @param {string} [fallback=""]
   * @returns {string}
   */
  _t(key, fallback = "") {
    return translate(this._translations, key, fallback);
  }

  // A no-break space before ":" is the French typographic convention
  // (avoids the colon starting a new line); English just wants ":".
  _colon() {
    return this._translationsLang === "fr" ? "\u00a0:" : ":";
  }

  /**
   * @param {any} rank
   * @returns {string}
   */
  _getRankClass(rank) {
    if (!rank) return "";
    const style = this._config?.rank_badge_style;
    // "none" means "no medal colors".
    if (style === "none") return "";
    const match = String(rank).trim().match(/^(\d+)/);
    if (!match) return "";
    const pos = parseInt(match[1], 10);
    if (pos === 1) return "rank-gold";
    if (pos === 2) return "rank-silver";
    if (pos === 3) return "rank-bronze";
    return "";
  }

  _resolveEntities() {
    return resolveEntities(this._config.entity, this.hass?.states, this.hass?.entities);
  }

  _localeInfo() {
    const language = this.hass?.locale?.language || this.hass?.language || "en-US";
    return { language, hour12: resolveHour12(this.hass?.locale?.time_format, language) };
  }

  /** @param {any} dateStr */
  _formatDate(dateStr) {
    const { language, hour12 } = this._localeInfo();
    return formatDate(dateStr, language, { hour12, timeZone: resolveTimeZone(this.hass) });
  }

  // The card shows "name (city)" only, but the link searches the full address
  // (name, street, postal code, city) when the integration provides it, which
  // is far more reliable than a bare gym name. Without it (older integration,
  // or a gym the FFBB left incomplete) it falls back to "name city".
  /**
   * @param {string} gymName
   * @param {string} gymCity
   * @param {string} [gymAddress=""]
   */
  _openMaps(gymName, gymCity, gymAddress = "") {
    if (this._config?.disable_external_links) {
      return;
    }
    const query = encodeURIComponent(gymAddress?.trim() || `${gymName} ${gymCity}`.trim());
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, "_blank", "noreferrer");
  }

  // Same rule as _openMaps: the full address when the integration provides it
  // (a bare gym name like "Salle des sports" is ambiguous), else "name city".
  /**
   * @param {any} matchDateStr
   * @param {string} homeTeam
   * @param {string} awayTeam
   * @param {string} gymName
   * @param {string} gymCity
   * @param {string} [gymAddress=""]
   */
  _openCalendar(matchDateStr, homeTeam, awayTeam, gymName, gymCity, gymAddress = "") {
    if (this._config?.disable_external_links) {
      return;
    }
    if (!matchDateStr || matchDateStr === "unknown" || matchDateStr === "unavailable") {
      return;
    }
    const start = new Date(matchDateStr);
    if (isNaN(start.getTime())) {
      return;
    }
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    /** @param {Date} d */
    const toGCalIso = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
    const title = `${homeTeam} vs ${awayTeam}`;
    const location = gymAddress?.trim() || `${gymName} ${gymCity}`.trim();
    // One pass with a function: a team name containing "$&", "$1" or even
    // "{away}" must be inserted as is, not interpreted as a replacement pattern.
    const details = this._t("card.calendar_details", "FFBB match: {home} vs {away}")
      .replace(/\{(home|away)\}/g, (_, key) => (key === "home" ? homeTeam : awayTeam));
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${toGCalIso(start)}/${toGCalIso(end)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}`;
    window.open(url, "_blank", "noreferrer");
  }

  /**
   * @param {string | null | undefined} entityId
   * @param {string | null | undefined} teamUrl
   * @param {string} teamName
   */
  _handleLogoClick(entityId, teamUrl, teamName) {
    if (isByeTeamName(teamName) || teamName === this._t("card.exempt", "Bye")) {
      return;
    }
    const action = this._config.logo_click_action || "team_url";
    if (action === "team_url") {
      if (this._config?.disable_external_links) {
        return;
      }
      if (teamUrl) {
        window.open(teamUrl, "_blank", "noreferrer");
      } else {
        console.warn(`[FFBB Tracker Card] No URL found for team: "${teamName}".`);
        if (entityId) {
          this._fireMoreInfo(entityId);
        }
      }
    } else if (action === "more-info" && entityId) {
      this._fireMoreInfo(entityId);
    }
  }

  /** @param {string} entityId */
  _fireMoreInfo(entityId) {
    const event = new CustomEvent("hass-more-info", {
      bubbles: true,
      composed: true,
      detail: { entityId },
    });
    this.dispatchEvent(event);
  }

  /** @param {string} type */
  _openModal(type) {
    // Remember what had focus before opening, so closing can put it back
    // (see `updated()` below) instead of dropping focus to <body>.
    this._modalTrigger = this.shadowRoot?.activeElement ?? null;
    this._activeModal = type;
  }

  _closeModal() {
    this._activeModal = null;
  }

  // Focus management for the modal, driven off _activeModal's transitions
  // rather than the click/keydown handlers themselves, so it fires no
  // matter how a modal opened or closed (click, Escape, or a future
  // caller). Opening moves focus into the dialog (required for
  // role="dialog" to be usable via keyboard); closing restores it to
  // whatever triggered the open, completing the round-trip.
  /** @param {Map<string, any>} changedProperties */
  updated(changedProperties) {
    super.updated(changedProperties);
    if (!changedProperties.has("_activeModal")) {
      return;
    }
    const previous = changedProperties.get("_activeModal");
    if (this._activeModal && !previous) {
      /** @type {HTMLElement | null | undefined} */ (
        this.shadowRoot?.querySelector(".modal-card")
      )?.focus();
    } else if (!this._activeModal && previous) {
      const trigger = /** @type {HTMLElement | null} */ (this._modalTrigger);
      this._modalTrigger = null;
      if (trigger && trigger.isConnected && typeof trigger.focus === "function") {
        trigger.focus();
      }
    }
  }

  // Escape closes the modal from anywhere inside it. Tab/Shift+Tab are
  // trapped within the dialog's focusable elements so keyboard focus can't
  // escape to the page behind it while the modal is open -- standard
  // modal-dialog accessibility behavior.
  /** @param {KeyboardEvent} e */
  _onModalKeydown(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      this._closeModal();
      return;
    }
    if (e.key !== "Tab") {
      return;
    }
    const card = /** @type {HTMLElement | null} */ (
      /** @type {Element} */ (e.currentTarget).querySelector(".modal-card")
    );
    if (!card) {
      return;
    }
    const focusables = /** @type {HTMLElement[]} */ ([...card.querySelectorAll('[tabindex]:not([tabindex="-1"])')]);
    if (focusables.length === 0) {
      // Nothing focusable inside (e.g. an empty-state modal): keep focus
      // on the dialog itself rather than letting Tab leave it.
      e.preventDefault();
      card.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = this.shadowRoot?.activeElement;
    if (e.shiftKey && (active === first || active === card)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /** @param {string | null} view */
  _setManualView(view) {
    this._manualView = view;
    this._matchIndex = null;
  }

  // Two navigation modes depending on what's available: with a real
  // calendar (multiple matches), the chevrons step through it match by
  // match via _matchIndex, and _manualView just follows whether the
  // landed-on match has been played. Without one, there's only "last" vs
  // "next" to toggle between, same as before the calendar existed.
  /**
   * @param {string} direction
   * @param {Record<string, any>} vm
   */
  _handleChevronClick(direction, vm) {
    if ((direction === "prev" && vm.canGoPrev === false) || (direction === "next" && vm.canGoNext === false)) {
      return;
    }
    if (vm.hasCalendar && vm.calendarMatches.length > 1) {
      // By date, not by position: the list is in the official round order.
      const nextIdx = direction === "prev" ? vm.chevronPrevIndex : vm.chevronNextIndex;
      if (Number.isInteger(nextIdx) && nextIdx >= 0 && nextIdx < vm.calendarMatches.length) {
        this._matchIndex = nextIdx;
        const targetMatch = vm.calendarMatches[nextIdx];
        const hasTargetScore = Boolean(
          targetMatch.score || (targetMatch.home_score != null && targetMatch.away_score != null),
        );
        this._manualView = (targetMatch.is_played || hasTargetScore) ? "last" : "next";
      }
    } else {
      this._setManualView(direction === "prev" ? "last" : "next");
    }
  }

  /**
   * @param {number} index
   * @param {boolean} isPlayed
   */
  _selectCalendarMatch(index, isPlayed) {
    this._matchIndex = index;
    this._manualView = isPlayed ? "last" : "next";
    this._closeModal();
  }

  /** @param {() => void} handler */
  _onKeyActivate(handler) {
    return (/** @type {KeyboardEvent} */ e) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        handler();
      }
    };
  }

  /** @param {Record<string, any>} entities */
  _extractCalendarMatches(entities) {
    const configuredEntity = this._config.entity ? this.hass?.states[this._config.entity] : null;
    return extractCalendarMatches(entities, configuredEntity);
  }

  /**
   * Draw a split score in "home - away" order. Our number keeps its accent
   * style wherever it lands, but it goes on the right when we play away, so the
   * score lines up with the left / right team columns.
   * @param {{ my: string, opponent: string, mineFirst: boolean }} parts
   */
  _renderScoreParts(parts) {
    const mine = html`<span class="score-mine">${parts.my}</span>`;
    const theirs = html`<span class="score-theirs">${parts.opponent}</span>`;
    const sep = html`<span class="score-sep"> - </span>`;
    return parts.mineFirst === false
      ? html`${theirs}${sep}${mine}`
      : html`${mine}${sep}${theirs}`;
  }

  /**
   * @param {Record<string, any>} entities
   * @param {string} teamId
   * @param {string} opponentId
   * @param {string} displayTeamName
   */
  _renderModal(entities, teamId, opponentId, displayTeamName) {
    if (!this._activeModal) {
      return html``;
    }

    if (this._activeModal === "standings") {
      const rawStandings = entities.rank?.attributes?.standings || [];
      const standings = sortStandings(rawStandings);
      const competition = validStateOrEmpty(entities.poule?.attributes?.competition);
      const poule = validStateOrEmpty(entities.poule?.state);
      /**
       * @param {any} item
       * @param {any} id
       */
      const sameTeam = (item, id) => {
        const wanted = engagementId(id);
        return Boolean(wanted) && engagementId(item?.engagement_id) === wanted;
      };
      // Opt-in (config: standings_popup_detailed): show the exact same
      // detailed table as the standings card, instead of the
      // simple one below, for people who never add that second card but
      // still want the full FFBB columns from the popup.
      const showDetailed = Boolean(this._config?.standings_popup_detailed);

      return html`
        <div
          class="modal-backdrop"
          @click=${this._closeModal}
          @keydown=${this._onModalKeydown}
        >
          <div
            class="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ffbb-modal-title"
            tabindex="-1"
            @click=${(/** @type {Event} */ e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title" id="ffbb-modal-title">
                <ha-icon icon="mdi:format-list-numbered"></ha-icon>
                <span>${this._t("card.standings_title", "Standings")} ${poule ? `• ${poule}` : ""}</span>
              </div>
              <ha-icon
                class="modal-close-btn"
                icon="mdi:close"
                @click=${this._closeModal}
                @keydown=${this._onKeyActivate(this._closeModal)}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.close", "Close")}
              ></ha-icon>
            </div>
            ${competition ? html`<div class="modal-subtitle">${competition}</div>` : ""}
            <div class="modal-body" tabindex="0">
              ${standings.length === 0
                ? html`
                    <div class="modal-empty-text">
                      ${this._t("card.no_standings", "No standings data available.")}
                    </div>
                  `
                : showDetailed
                ? renderDetailedTable({
                    rows: standings,
                    teamId,
                    displayTeamName,
                    t: (key, fallback) => this._t(key, fallback),
                    showLogos: this._config.show_standings_logos !== false,
                  })
                : html`
                    <table class="standings-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th class="col-team">${this._t("card.table_team", "Team")}</th>
                          <th>${this._t("card.table_pts", "Pts")}</th>
                          <th>${this._t("card.table_played", "J")}</th>
                          <th>${this._t("card.table_wins", "G")}</th>
                          <th>${this._t("card.table_losses", "P")}</th>
                          <th>${this._t("card.table_draws", "N")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${standings.map((item) => {
                          const byeRow = isByeStanding(item);
                          const isOwnRow = !byeRow && sameTeam(item, teamId);
                          const isRowHighlighted = isOwnRow || (!byeRow && sameTeam(item, opponentId));
                          // My own row shows the name from the card config,
                          // never the opponent's -- their row keeps the
                          // official federation name.
                          const displayedTeamLabel = isOwnRow && displayTeamName ? displayTeamName : standingsRowLabel(item, (k, fb) => this._t(k, fb));

                          return html`
                            <tr class=${[isRowHighlighted ? "highlight-row" : "", isOwnRow ? "my-team-row" : ""].filter(Boolean).join(" ")}>
                              <td class="pos-cell">${item.position || item.rank || "-"}</td>
                              <td class="col-team">${renderStandingsLogo(item.logo_url, this._config.show_standings_logos !== false)}<span>${displayedTeamLabel}</span></td>
                              <td class="pts-cell">${item.points ?? item.pts ?? "-"}</td>
                              <td>${item.played ?? "-"}</td>
                              <td>${item.wins ?? item.won ?? "-"}</td>
                              <td>${item.losses ?? item.lost ?? "-"}</td>
                              <td>${item.draws ?? "0"}</td>
                            </tr>
                          `;
                        })}
                      </tbody>
                    </table>
                  `}
            </div>
          </div>
        </div>
      `;
    }

    if (this._activeModal === "form") {
      const rawForm = entities.form?.state;
      const isValidForm = rawForm && rawForm !== "unknown" && rawForm !== "unavailable";
      const formSequence = isValidForm ? rawForm : "";
      const instanceLanguage = this.hass?.config?.language || "";
      const cardFormLetters = {
        win: this._t("card.form_letter_win", "W"),
        loss: this._t("card.form_letter_loss", "L"),
        draw: this._t("card.form_letter_draw", "D"),
      };
      const streak = isValidForm
        ? localizeFormStreak(entities.form?.attributes?.current_streak || "", instanceLanguage, cardFormLetters)
        : "";
      const tokens = formSequence.split("-").filter(Boolean);

      return html`
        <div
          class="modal-backdrop"
          @click=${this._closeModal}
          @keydown=${this._onModalKeydown}
        >
          <div
            class="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ffbb-modal-title"
            tabindex="-1"
            @click=${(/** @type {Event} */ e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title" id="ffbb-modal-title">
                <ha-icon icon="mdi:chart-timeline-variant"></ha-icon>
                <span>${this._t("card.form_title", "Recent form details")}</span>
              </div>
              <ha-icon
                class="modal-close-btn"
                icon="mdi:close"
                @click=${this._closeModal}
                @keydown=${this._onKeyActivate(this._closeModal)}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.close", "Close")}
              ></ha-icon>
            </div>
            <div class="modal-body form-modal-content" tabindex="0">
              ${tokens.length > 0
                ? html`
                    <div class="form-badges-container">
                      ${tokens.map((/** @type {string} */ rawChar) => {
                        // The sensor's letter is read with the INSTANCE's table
                        // ("D" = loss in French, draw in English), then shown
                        // with the card's own letter.
                        const result = formResultOf(rawChar, instanceLanguage);
                        const badgeClass = `badge-${result}`;
                        const label = this._t(`card.${result}`, result);
                        const char = localizeFormSequence(rawChar, instanceLanguage, cardFormLetters);
                        return html`
                          <div class="form-badge-pill ${badgeClass}">
                            <span class="pill-char">${char}</span>
                            <span class="pill-label">${label}</span>
                          </div>
                        `;
                      })}
                    </div>
                    ${streak
                      ? html`
                          <div class="form-streak-box">
                            <span class="streak-label">${this._t("card.current_streak", "Current streak")}${this._colon()}</span>
                            <strong class="streak-val">${streak}</strong>
                          </div>
                        `
                      : ""}
                  `
                : html`
                    <div class="modal-empty-text">
                      ${this._t("card.no_form", "No recent form data available.")}
                    </div>
                  `}
            </div>
          </div>
        </div>
      `;
    }

    if (this._activeModal === "calendar") {
      const matches = this._extractCalendarMatches(entities);
      const competition = validStateOrEmpty(entities.poule?.attributes?.competition);
      const poule = validStateOrEmpty(entities.poule?.state);
      // The next match: the earliest row without a result that isn't already
      // waiting for one (same rule as the card's own match view). The list
      // itself is in the official round order (J1, J2...), see
      // sortCalendarByRound().
      const now = new Date();
      const graceHours = resolveGraceHours(entities);
      const nextMatchIndex = findNextMatchIndex(matches, now, graceHours);
      const myTeamLogo =
        entities.nextOpponent?.attributes?.team_logo_url ||
        entities.lastOpponent?.attributes?.team_logo_url ||
        entities.nextDate?.attributes?.team_logo_url ||
        DEFAULT_FALLBACK_LOGO;
      const standings = entities.rank?.attributes?.standings;

      return html`
        <div
          class="modal-backdrop"
          @click=${this._closeModal}
          @keydown=${this._onModalKeydown}
        >
          <div
            class="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ffbb-modal-title"
            tabindex="-1"
            @click=${(/** @type {Event} */ e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title" id="ffbb-modal-title">
                <ha-icon icon="mdi:calendar-month-outline"></ha-icon>
                <span>${this._t("card.calendar_title", "Season schedule")} ${poule ? `• ${poule}` : ""}</span>
              </div>
              <ha-icon
                class="modal-close-btn"
                icon="mdi:close"
                @click=${this._closeModal}
                @keydown=${this._onKeyActivate(this._closeModal)}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.close", "Close")}
              ></ha-icon>
            </div>
            ${competition ? html`<div class="modal-subtitle">${competition}</div>` : ""}
            <div class="modal-body" tabindex="0">
              ${matches.length > 0
                ? html`
                    <div class="calendar-list">
                      ${matches.map((m, index) => {
                        const rawHome = m.home_team || "-";
                        const rawAway = m.away_team || "-";
                        const isBye = Boolean(m.is_exempt) || isByeTeamName(m.home_team) || isByeTeamName(m.away_team);
                        const score = isBye
                          ? ""
                          : m.score || (m.home_score != null && m.away_score != null ? `${m.home_score} - ${m.away_score}` : "");
                        const dateFormatted = this._formatDate(m.date || m.datetime);
                        const { isHomeMyTeam, isAwayMyTeam } = calendarRowSides(m, teamId);
                        const isMyTeamInvolved = isHomeMyTeam || isAwayMyTeam;
                        const isPlayed = Boolean(m.is_played || score);
                        // On a bye round the integration sends the federation's
                        // raw "Exempt" as the opponent's name. Show the same
                        // translated label and fallback crest as the card's own
                        // bye view and standings table, with no venue badge.
                        let byeSide = null;
                        if (isBye) {
                          if (isHomeMyTeam !== isAwayMyTeam) {
                            byeSide = isHomeMyTeam ? "away" : "home";
                          } else {
                            byeSide = isByeTeamName(rawHome) ? "home" : "away";
                          }
                        }
                        const byeLabel = this._t("card.exempt", "Bye");
                        const home = byeSide === "home" ? byeLabel : rawHome;
                        const away = byeSide === "away" ? byeLabel : rawAway;
                        const isNextMatch = index === nextMatchIndex;
                        const isStaleRow = Boolean(m.is_stale) && !isBye && !isPlayed;
                        const isPending = !isStaleRow && isPendingResult(m, now, graceHours);

                        const homeLogo = byeSide === "home"
                          ? DEFAULT_FALLBACK_LOGO
                          : resolveCalendarTeamLogo({
                              teamId: isHomeMyTeam ? teamId : m.home_engagement_id,
                              matchLogo: m.home_logo || m.home_team_logo,
                              isMyTeam: isHomeMyTeam,
                              myTeamLogo,
                              nextOpponentId: entities.nextOpponent?.attributes?.opponent_engagement_id,
                              nextOpponentLogo: entities.nextOpponent?.attributes?.opponent_logo_url,
                              lastOpponentId: entities.lastOpponent?.attributes?.opponent_engagement_id,
                              lastOpponentLogo: entities.lastOpponent?.attributes?.opponent_logo_url,
                              standings,
                            });

                        const awayLogo = byeSide === "away"
                          ? DEFAULT_FALLBACK_LOGO
                          : resolveCalendarTeamLogo({
                              teamId: isAwayMyTeam ? teamId : m.away_engagement_id,
                              matchLogo: m.away_logo || m.away_team_logo,
                              isMyTeam: isAwayMyTeam,
                              myTeamLogo,
                              nextOpponentId: entities.nextOpponent?.attributes?.opponent_engagement_id,
                              nextOpponentLogo: entities.nextOpponent?.attributes?.opponent_logo_url,
                              lastOpponentId: entities.lastOpponent?.attributes?.opponent_engagement_id,
                              lastOpponentLogo: entities.lastOpponent?.attributes?.opponent_logo_url,
                              standings,
                            });

                        let venueBadge = "";
                        if (isBye) {
                          venueBadge = "";
                        } else if (isHomeMyTeam) {
                          venueBadge = "home";
                        } else if (isAwayMyTeam) {
                          venueBadge = "away";
                        }

                        return html`
                          <div
                            class="calendar-row ${isMyTeamInvolved ? "highlight-row" : ""} ${isNextMatch ? "next-match-row" : ""} ${isBye ? "bye-row" : ""}"
                            @click=${() => this._selectCalendarMatch(index, isPlayed)}
                            @keydown=${this._onKeyActivate(() => this._selectCalendarMatch(index, isPlayed))}
                            role="button"
                            tabindex="0"
                            aria-label="${isHomeMyTeam && displayTeamName ? displayTeamName : home} vs ${isAwayMyTeam && displayTeamName ? displayTeamName : away}"
                          >
                            <div class="calendar-col-round">
                              <span class="cal-round-tag">${this._t("card.round_short", "R")}${m.round || "-"}</span>
                              ${venueBadge
                                ? html`<span class="cal-venue-pill ${venueBadge === "home" ? "pill-dom" : "pill-ext"}">${venueBadge === "home" ? this._t("card.home_short", "HOME") : this._t("card.away_short", "AWAY")}</span>`
                                : ""}
                            </div>
                            <div class="calendar-col-teams">
                              <div class="cal-team-line">
                                ${this._config.show_calendar_logos !== false
                                  ? html`
                                      <img
                                        class="cal-mini-logo"
                                        src=${homeLogo}
                                        alt=""
                                        @error=${(/** @type {Event} */ e) => {
                                          const img = /** @type {HTMLImageElement} */ (e.target);
                                          if (!img.src.endsWith(DEFAULT_FALLBACK_LOGO)) {
                                            img.src = DEFAULT_FALLBACK_LOGO;
                                          }
                                        }}
                                      />
                                    `
                                  : nothing}
                                <span class="cal-team ${isHomeMyTeam ? "my-team-text" : ""} ${byeSide === "home" ? "bye-text" : ""}">${isHomeMyTeam && displayTeamName ? displayTeamName : home}</span>
                              </div>
                              <div class="cal-team-line">
                                ${this._config.show_calendar_logos !== false
                                  ? html`
                                      <img
                                        class="cal-mini-logo"
                                        src=${awayLogo}
                                        alt=""
                                        @error=${(/** @type {Event} */ e) => {
                                          const img = /** @type {HTMLImageElement} */ (e.target);
                                          if (!img.src.endsWith(DEFAULT_FALLBACK_LOGO)) {
                                            img.src = DEFAULT_FALLBACK_LOGO;
                                          }
                                        }}
                                      />
                                    `
                                  : nothing}
                                <span class="cal-team ${isAwayMyTeam ? "my-team-text" : ""} ${byeSide === "away" ? "bye-text" : ""}">${isAwayMyTeam && displayTeamName ? displayTeamName : away}</span>
                              </div>
                            </div>
                            <div class="calendar-col-meta">
                              ${score
                                ? html`
                                    ${dateFormatted ? html`<div class="cal-date">${dateFormatted.day}</div>` : nothing}
                                    <div class="cal-score">
                                      ${(() => {
                                        // isHomeMyTeam already tells us whether OUR team is the
                                        // home side on this row -- exactly what splitScore needs
                                        // to know which of the two numbers is ours. Guarded by
                                        // isMyTeamInvolved: every row of this season schedule
                                        // should involve our team, but if a row somehow doesn't,
                                        // we can't say which number is "ours" -- fall back to
                                        // the plain, uncolored score instead of guessing.
                                        const rowScoreParts = isMyTeamInvolved ? splitScore(score, isHomeMyTeam) : null;
                                        return rowScoreParts
                                          ? this._renderScoreParts(rowScoreParts)
                                          : score;
                                      })()}
                                    </div>
                                  `
                                : dateFormatted
                                ? html`
                                    <div class="cal-date">${dateFormatted.day}</div>
                                    ${isStaleRow
                                      ? html`<div class="cal-pending" title=${this._t("card.postponed", "Postponed")}>${this._t("card.postponed", "Postponed")}</div>`
                                      : isPending
                                      ? html`<div class="cal-pending" title=${this._t("card.result_pending", "Result pending")}>${this._t("card.result_pending_short", "Pending")}</div>`
                                      : html`<div class="cal-time">${isBye ? "-" : dateFormatted.time}</div>`}
                                  `
                                : html`<div class="cal-date">-</div>`}
                            </div>
                          </div>
                        `;
                      })}
                    </div>
                  `
                : html`
                    <div class="modal-empty-text">
                      ${this._t("card.no_calendar", "No schedule available.")}
                    </div>
                  `}
            </div>
          </div>
        </div>
      `;
    }

    return html``;
  }

  /** @param {Record<string, any>} entities */
  _computeViewModel(entities) {
    const { language, hour12 } = this._localeInfo();
    return computeViewModel({
      entities,
      config: this._config,
      manualView: this._manualView,
      matchIndex: this._matchIndex,
      states: this.hass?.states,
      lang: this._translationsLang,
      locale: language,
      hour12,
      timeZone: resolveTimeZone(this.hass),
      t: (key, fallback) => this._t(key, fallback),
      instanceLanguage: this.hass?.config?.language || "",
      isPreview: Boolean(
        this.preview ||
        this.parentElement?.tagName === "HUI-CARD-PREVIEW" ||
        (this.closest && this.closest("hui-card-preview"))
      ),
    });
  }

  render() {
    if (!this.hass || !this._config) {
      return html``;
    }

    const entities = this._resolveEntities();
    if (!entities) {
      return html`
        <ha-card class="card-warning">
          ${this._t("card.not_configured", "Card not configured")}
        </ha-card>
      `;
    }

    const vm = this._computeViewModel(entities);
    const { match: showMatch, stats: showStats, standings: showStandings } = vm.visibleCards;

    if (!showMatch && !showStats && !showStandings) {
      return html`
        <ha-card class="card-warning">
          ${this._t("card.no_card_selected", "No card selected. Enable at least one card in the configuration.")}
        </ha-card>
      `;
    }

    const visibleCount = Number(showMatch) + Number(showStats) + Number(showStandings);

    return html`
      ${showMatch
        ? vm.isCompactMatch
          ? html`
              <ha-card class="compact-match-card" style="--ffbb-accent-color: ${vm.accentColor};">
                ${this._renderCompactMatchCard(vm)}
              </ha-card>
              ${this._activeModal
                ? html`
                    <div class="compact-modal-root" style="--ffbb-accent-color: ${vm.accentColor};">
                      ${this._renderModal(entities, vm.teamId, vm.opponentId, vm.configuredTeamName)}
                    </div>
                  `
                : nothing}
            `
          : html`
              <ha-card style="--ffbb-accent-color: ${vm.accentColor};">
                ${this._renderHeader(vm)}

                <div class="container">
                  ${this._renderWatermark(vm)}
                  ${this._renderMatchHeader(vm)}
                  ${this._renderMatchArea(vm)}
                  ${this._renderFooter(vm)}
                </div>

                ${this._renderModal(entities, vm.teamId, vm.opponentId, vm.configuredTeamName)}
              </ha-card>
            `
        : nothing}

      ${showStats
        ? renderStatsBlock({
            standings: entities.rank?.attributes?.standings,
            rankAttributes: entities.rank?.attributes,
            calendarMatches: vm.calendarMatches,
            poule: entities.poule?.state,
            competition: entities.poule?.attributes?.competition,
            teamId: vm.teamId,
            accentColor: vm.accentColor,
            title: vm.statsTitle,
            icon: vm.statsIcon,
            compact: visibleCount > 1,
            spaced: showMatch,
            showDetails: vm.showStatsDetails,
            coloredStats: vm.coloredStats,
            lang: this._translationsLang,
            t: (key, fallback) => this._t(key, fallback),
          })
        : nothing}

      ${showStandings
        ? renderStandingsBlock({
            standings: entities.rank?.attributes?.standings,
            poule: entities.poule?.state,
            competition: entities.poule?.attributes?.competition,
            teamId: vm.teamId,
            displayTeamName: vm.configuredTeamName,
            accentColor: vm.accentColor,
            title: vm.standingsTitle,
            icon: vm.standingsIcon,
            compact: visibleCount > 1,
            showLogos: this._config.show_standings_logos !== false,
            t: (key, fallback) => this._t(key, fallback),
          })
        : nothing}
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderHeader(vm) {
    const { showTitle, titleText, titleIcon } = vm;
    return html`
      ${showTitle && (titleText || titleIcon)
        ? html`
            <div class="card-header">
              ${titleIcon ? html`<ha-icon .icon=${titleIcon}></ha-icon>` : ""}
              ${titleText ? html`<span class="card-header-title">${titleText}</span>` : ""}
            </div>
          `
        : ""}
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderWatermark(vm) {
    const { leftLogo, rightLogo } = vm;
    return html`
      ${this._config.show_watermark
        ? html`
            <img
              class="watermark watermark-left"
              src=${leftLogo}
              alt=""
              aria-hidden="true"
              @error=${(/** @type {Event} */ e) => (/** @type {HTMLElement} */ (e.target).style.display = "none")}
              @load=${(/** @type {Event} */ e) => (/** @type {HTMLElement} */ (e.target).style.display = "")}
            />
            <img
              class="watermark watermark-right"
              src=${rightLogo}
              alt=""
              aria-hidden="true"
              @error=${(/** @type {Event} */ e) => (/** @type {HTMLElement} */ (e.target).style.display = "none")}
              @load=${(/** @type {Event} */ e) => (/** @type {HTMLElement} */ (e.target).style.display = "")}
            />
          `
        : ""}
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderMatchHeader(vm) {
    const { competition, pouleName, roundNumber } = vm;
    return html`
      ${this._config.show_header
        ? html`
            <div class="header">
              ${competition || pouleName
                ? html`
                    <div class="header-main">
                      <span class="competition">${competition}</span>
                      ${pouleName
                        ? html`<span class="poule">${competition ? "• " : ""}${pouleName}</span>`
                        : ""}
                    </div>
                  `
                : ""}
              <div
                class="header-round clickable-round"
                @click=${() => this._openModal("calendar")}
                @keydown=${this._onKeyActivate(() => this._openModal("calendar"))}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.view_calendar", "View full season schedule")}
                title=${this._t("card.view_calendar", "View full season schedule")}
              >
                <span>${roundNumber ? `${this._t("card.round", "Round")} ${roundNumber}` : this._t("card.calendar_title", "Schedule")}</span>
                <ha-icon icon="mdi:calendar-month-outline" class="round-cal-icon"></ha-icon>
              </div>
            </div>
          `
        : ""}
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderMatchArea(vm) {
    const {
      isLive,
      canToggleView,
      isPostMatch,
      isGameDay,
      leftName,
      rightName,
      leftLogo,
      rightLogo,
      leftUrl,
      rightUrl,
      leftEntityId,
      rightEntityId,
      gymName,
      gymCity,
      gymAddress,
      dateFormatted,
      logoSizeClass,
      showRank,
      leftRank,
      rightRank,
      isCalendarClickable,
      isLogoClickable,
      hasStandingsData,
    } = vm;

    // The chevrons always step to the match before / after the one on screen
    // (through the season calendar, or between the last and the next match).
    const prevLabel = this._t("card.view_previous_match", "Show previous match");
    const nextLabel = this._t("card.view_next_match", "Show next match");

    const isSolid = this._config?.rank_badge_style === "solid";
    const solidRankClass = isSolid ? "rank-solid" : "";
    const byeLabel = this._t("card.exempt", "Bye");
    const leftIsBye = (vm.isExempt && !vm.isHome) || isByeTeamName(leftName) || leftName === byeLabel;
    const rightIsBye = (vm.isExempt && vm.isHome) || isByeTeamName(rightName) || rightName === byeLabel;
    const leftLogoClickable = Boolean(isLogoClickable && !leftIsBye);
    const rightLogoClickable = Boolean(isLogoClickable && !rightIsBye);

    return html`
      <div class="match-area">
        <div class="team-logo-cell cell-left">
          <div
            class="logo-box ${logoSizeClass} ${leftLogoClickable ? "clickable" : ""}"
            @click=${() => {
              if (leftLogoClickable) {
                this._handleLogoClick(leftEntityId, leftUrl, leftName);
              }
            }}
            @keydown=${leftLogoClickable ? this._onKeyActivate(() => this._handleLogoClick(leftEntityId, leftUrl, leftName)) : nothing}
            role=${leftLogoClickable ? "button" : nothing}
            tabindex=${leftLogoClickable ? "0" : nothing}
            aria-label=${leftLogoClickable ? this._t("card.view_team", "View {team}").replace("{team}", leftName) : nothing}
          >
            <img
              class="logo"
              src=${leftLogo}
              alt=""
              @error=${(/** @type {Event} */ e) => {
                const img = /** @type {HTMLImageElement} */ (e.target);
                if (!img.src.endsWith(DEFAULT_FALLBACK_LOGO)) {
                  img.src = DEFAULT_FALLBACK_LOGO;
                }
              }}
            />
          </div>
        </div>

        <div class="center-meta-wrapper">
          ${canToggleView
            ? html`
                <ha-icon
                  icon="mdi:chevron-left"
                  class="nav-chevron nav-chevron-left ${!vm.canGoPrev ? "disabled" : ""}"
                  @click=${() => this._handleChevronClick("prev", vm)}
                  @keydown=${this._onKeyActivate(() => this._handleChevronClick("prev", vm))}
                  role="button"
                  tabindex=${vm.canGoPrev ? "0" : "-1"}
                  aria-disabled=${!vm.canGoPrev ? "true" : nothing}
                  aria-label=${prevLabel}
                  title=${prevLabel}
                ></ha-icon>
              `
            : ""}

          <div
            class="center-meta ${isCalendarClickable ? "clickable" : ""}"
            @click=${() => {
              if (isCalendarClickable) {
                this._openCalendar(vm.targetDateStr, leftName, rightName, gymName, gymCity, gymAddress);
              }
            }}
            @keydown=${
              isCalendarClickable
                ? this._onKeyActivate(() => this._openCalendar(vm.targetDateStr, leftName, rightName, gymName, gymCity, gymAddress))
                : nothing
            }
            role=${isCalendarClickable ? "button" : nothing}
            tabindex=${isCalendarClickable ? "0" : nothing}
            aria-label=${isCalendarClickable ? this._t("card.add_to_calendar", "Add to Google Calendar") : nothing}
            title=${isCalendarClickable ? this._t("card.add_to_calendar", "Add to Google Calendar") : ""}
          >
            ${isLive
              ? html`
                  <div class="badge badge-live">
                    <span class="live-dot"></span>
                    <span>${this._t("card.live", "Live")}</span>
                  </div>
                  <div class="live-clock">
                    ${dateFormatted ? `${this._t("card.kickoff", "Kick-off")} ${dateFormatted.time}` : ""}
                  </div>
                `
              : isPostMatch
              ? html`
                  ${dateFormatted
                    ? html`<div class="match-day">${dateFormatted.weekday} ${dateFormatted.day}</div>`
                    : ""}
                  <div class="match-main">
                    <div class="score-display">
                      ${vm.scoreParts
                        ? html`
                            <span class="sr-only">${
                              `${this._t("card.your_score", "Our score")}: ${vm.scoreParts.my} — ${this._t("card.opponent_score", "Opponent score")}: ${vm.scoreParts.opponent}`
                            }</span
                            ><span aria-hidden="true">${this._renderScoreParts(vm.scoreParts)}</span
                            >
                          `
                        : vm.displayedScore}
                    </div>
                  </div>
                  ${vm.displayedResult
                    ? html`<div class="badge badge-${vm.displayedResult}">
                        ${this._t(`card.${vm.displayedResult}`)}
                      </div>`
                    : ""}
                `
              : html`
                  ${dateFormatted
                    ? html`
                        <div class="match-day">${dateFormatted.weekday} ${dateFormatted.day}</div>
                        <div class="match-main">
                          <div class="match-time">${vm.isExempt ? "-" : dateFormatted.time}</div>
                        </div>
                      `
                    : html`<div class="match-main"><div class="match-time">-</div></div>`}
                  ${isGameDay && !vm.isStale && !vm.isExempt && !vm.isResultPending
                    ? html`<div class="badge badge-gameday">${this._t("card.gameday", "Game day")}</div>`
                    : ""}
                  ${vm.isExempt
                    ? html`<div class="badge badge-postponed">${this._t("card.exempt", "Bye")}</div>`
                    : ""}
                  ${vm.isResultPending && !vm.isExempt
                    ? html`<div class="badge badge-pending">${this._t("card.result_pending", "Result pending")}</div>`
                    : ""}
                  ${vm.isStale && !vm.isExempt
                    ? html`<div class="badge badge-postponed">${this._t("card.postponed", "Postponed")}</div>`
                    : ""}
                `}
          </div>

          ${canToggleView
            ? html`
                <ha-icon
                  icon="mdi:chevron-right"
                  class="nav-chevron nav-chevron-right ${!vm.canGoNext ? "disabled" : ""}"
                  @click=${() => this._handleChevronClick("next", vm)}
                  @keydown=${this._onKeyActivate(() => this._handleChevronClick("next", vm))}
                  role="button"
                  tabindex=${vm.canGoNext ? "0" : "-1"}
                  aria-disabled=${!vm.canGoNext ? "true" : nothing}
                  aria-label=${nextLabel}
                  title=${nextLabel}
                ></ha-icon>
              `
            : ""}
        </div>

        <div class="team-logo-cell cell-right">
          <div
            class="logo-box ${logoSizeClass} ${rightLogoClickable ? "clickable" : ""}"
            @click=${() => {
              if (rightLogoClickable) {
                this._handleLogoClick(rightEntityId, rightUrl, rightName);
              }
            }}
            @keydown=${rightLogoClickable ? this._onKeyActivate(() => this._handleLogoClick(rightEntityId, rightUrl, rightName)) : nothing}
            role=${rightLogoClickable ? "button" : nothing}
            tabindex=${rightLogoClickable ? "0" : nothing}
            aria-label=${rightLogoClickable ? this._t("card.view_team", "View {team}").replace("{team}", rightName) : nothing}
          >
            <img
              class="logo"
              src=${rightLogo}
              alt=""
              @error=${(/** @type {Event} */ e) => {
                const img = /** @type {HTMLImageElement} */ (e.target);
                if (!img.src.endsWith(DEFAULT_FALLBACK_LOGO)) {
                  img.src = DEFAULT_FALLBACK_LOGO;
                }
              }}
            />
          </div>
        </div>

        <div class="team-name-cell name-left">
          <div class="team-title">${leftName}</div>
        </div>

        <div class="team-name-cell name-right">
          <div class="team-title">${rightName}</div>
        </div>

        ${showRank && (leftRank || rightRank)
          ? html`
              <div class="team-rank-cell rank-left">
                ${leftRank
                  ? html`
                      <span
                        class="rank-badge ${this._getRankClass(leftRank)} ${solidRankClass} ${hasStandingsData ? "clickable-badge" : ""}"
                        @click=${() => {
                          if (hasStandingsData) this._openModal("standings");
                        }}
                        @keydown=${hasStandingsData ? this._onKeyActivate(() => this._openModal("standings")) : nothing}
                        role=${hasStandingsData ? "button" : nothing}
                        tabindex=${hasStandingsData ? "0" : nothing}
                        aria-label=${hasStandingsData ? this._t("card.view_standings", "View league standings") : nothing}
                        title=${hasStandingsData ? this._t("card.view_standings", "View league standings") : ""}
                      >${leftRank}</span>
                    `
                  : ""}
              </div>
              <div class="team-rank-cell rank-right">
                ${rightRank
                  ? html`
                      <span
                        class="rank-badge ${this._getRankClass(rightRank)} ${solidRankClass} ${hasStandingsData ? "clickable-badge" : ""}"
                        @click=${() => {
                          if (hasStandingsData) this._openModal("standings");
                        }}
                        @keydown=${hasStandingsData ? this._onKeyActivate(() => this._openModal("standings")) : nothing}
                        role=${hasStandingsData ? "button" : nothing}
                        tabindex=${hasStandingsData ? "0" : nothing}
                        aria-label=${hasStandingsData ? this._t("card.view_standings", "View league standings") : nothing}
                        title=${hasStandingsData ? this._t("card.view_standings", "View league standings") : ""}
                      >${rightRank}</span>
                    `
                  : ""}
              </div>
            `
          : ""}
      </div>
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderFooter(vm) {
    const {
      gymName,
      gymCity,
      gymAddress,
      hasValidForm,
      isPreview,
      displayFormTokens,
      displayFormStreak,
      showFormBlock,
      coloredForm,
      reserveVenueRow,
      isVenueClickable,
    } = vm;

    return html`
      ${showFormBlock
        ? html`
            <div
              class="footer-form clickable"
              @click=${() => this._openModal("form")}
              @keydown=${this._onKeyActivate(() => this._openModal("form"))}
              role="button"
              tabindex="0"
              aria-label=${this._t("card.view_form_details", "View form details")}
              title=${this._t("card.view_form_details", "View form details")}
            >
              <span class="form-sequence form-sequence-badges">${displayFormTokens.map(
                (/** @type {{ result: string, label: string }} */ tok) =>
                  html`<span class="form-badge-chip ${coloredForm ? `form-char-${tok.result}` : "form-char-plain"}">${tok.label}</span>`,
              )}</span>${displayFormStreak ? html`<span class="form-streak-sep" aria-hidden="true">•</span><span class="form-streak">${displayFormStreak}</span>` : ""}
              ${!hasValidForm && isPreview
                ? html`<span class="form-preview-tag">(${this._t("card.preview_example", "example")})</span>`
                : ""}
            </div>
          `
        : ""}

      ${this._config.show_venue && (gymName || gymCity)
        ? html`
            <div
              class="footer-venue ${isVenueClickable ? "clickable" : ""}"
              @click=${() => {
                if (isVenueClickable) {
                  this._openMaps(gymName, gymCity, gymAddress);
                }
              }}
              @keydown=${isVenueClickable ? this._onKeyActivate(() => this._openMaps(gymName, gymCity, gymAddress)) : nothing}
              role=${isVenueClickable ? "button" : nothing}
              tabindex=${isVenueClickable ? "0" : nothing}
              aria-label=${isVenueClickable ? this._t("card.open_maps", "Open in Google Maps") : nothing}
              title=${isVenueClickable ? this._t("card.open_maps", "Open in Google Maps") : ""}
            >
              <div class="venue-info">
                <ha-icon icon="mdi:map-marker-radius"></ha-icon>
                <span class="venue-text">${gymName ? `${gymName}${gymCity ? ` (${gymCity})` : ""}` : gymCity}</span>
              </div>
            </div>
          `
        : this._config.show_venue && reserveVenueRow
          ? html`
              <div class="footer-venue footer-venue-empty" aria-hidden="true">
                <div class="venue-info">
                  <ha-icon icon="mdi:map-marker-radius"></ha-icon>
                  <span class="venue-text">&nbsp;</span>
                </div>
              </div>
            `
          : ""}
    `;
  }

  /** @param {Event} e */
  _onLogoError(e) {
    const img = /** @type {HTMLImageElement} */ (e.target);
    if (!img.src.endsWith(DEFAULT_FALLBACK_LOGO)) {
      img.src = DEFAULT_FALLBACK_LOGO;
    }
  }

  /**
   * @param {Record<string, any>} vm
   * @param {Event} e
   */
  _handleCompactMetaClick(vm, e) {
    e.stopPropagation();
    if (vm.hasCalendar) {
      this._openModal("calendar");
    } else if (vm.isCalendarClickable) {
      this._openCalendar(vm.targetDateStr, vm.leftName, vm.rightName, vm.gymName, vm.gymCity, vm.gymAddress);
    }
  }

  /**
   * @param {{ logo: string, name: string, entityId: any, url: any, clickable: boolean }} opts
   */
  _renderCompactLogo({ logo, name, entityId, url, clickable }) {
    return html`
      <div
        class="compact-logo-box ${clickable ? "clickable" : ""}"
        @click=${(/** @type {Event} */ e) => {
          if (clickable) {
            e.stopPropagation();
            this._handleLogoClick(entityId, url, name);
          }
        }}
        @keydown=${clickable ? this._onKeyActivate(() => this._handleLogoClick(entityId, url, name)) : nothing}
        role=${clickable ? "button" : nothing}
        tabindex=${clickable ? "0" : nothing}
        aria-label=${clickable ? this._t("card.view_team", "View {team}").replace("{team}", name) : nothing}
      >
        <img class="logo" src=${logo} alt="" @error=${this._onLogoError} />
      </div>
    `;
  }

  /**
   * @param {Record<string, any>} vm
   */
  _compactUpcomingStatus(vm) {
    if (vm.isExempt) return { label: this._t("card.exempt", "Bye"), badgeCls: "badge-postponed" };
    if (vm.isStale) return { label: this._t("card.postponed", "Postponed"), badgeCls: "badge-postponed" };
    if (vm.isResultPending) return { label: this._t("card.result_pending_short", "Pending"), badgeCls: "badge-pending" };
    if (vm.isGameDay) return { label: this._t("card.gameday", "Game day"), badgeCls: "badge-gameday" };
    return { label: "", badgeCls: "" };
  }

  /**
   * @param {Record<string, any>} vm
   * @param {string} roundShort
   * @param {string} shortDate
   * @param {string} timeText
   */
  _renderCompactCenter(vm, roundShort, shortDate, timeText) {
    const clickable = vm.hasCalendar || vm.isCalendarClickable;
    const roundPrefix = roundShort ? `${roundShort} · ` : "";
    let topContent;
    let mainContent;
    let bottomContent;

    if (vm.isLive) {
      topContent = html`<span class="compact-meta-top">${roundPrefix}${shortDate || "\u00a0"}</span>`;
      mainContent = html`<span class="compact-meta-main">${timeText}</span>`;
      bottomContent = html`<span class="badge badge-live compact-res-badge"><span class="live-dot"></span><span>${this._t("card.live", "Live")}</span></span>`;
    } else if (vm.isPostMatch) {
      const resBadge = vm.displayedResult
        ? html`<span class="badge badge-${vm.displayedResult} compact-res-badge">${this._t(`card.${vm.displayedResult}`)}</span>`
        : html`<span class="compact-meta-bottom">${this._t("card.played_title", "Played match")}</span>`;
      topContent = html`<span class="compact-meta-top">${roundPrefix}${shortDate || "\u00a0"}</span>`;
      mainContent = html`<span class="compact-meta-main">${vm.scoreParts ? this._renderScoreParts(vm.scoreParts) : vm.displayedScore}</span>`;
      bottomContent = resBadge;
    } else {
      const st = this._compactUpcomingStatus(vm);
      const topText = [roundShort, shortDate].filter(Boolean).join(" · ") || "\u00a0";
      topContent = html`<span class="compact-meta-top compact-date-accent">${topText}</span>`;
      mainContent = html`<span class="compact-meta-main">${vm.isExempt ? "-" : timeText}</span>`;
      bottomContent = st.label
        ? html`<span class="badge ${st.badgeCls} compact-res-badge">${st.label}</span>`
        : nothing;
    }

    return html`
      <div
        class="compact-center-meta ${clickable ? "clickable" : ""}"
        @click=${(/** @type {Event} */ e) => this._handleCompactMetaClick(vm, e)}
        @keydown=${clickable ? this._onKeyActivate(() => this._handleCompactMetaClick(vm, new Event("keydown"))) : nothing}
        role=${clickable ? "button" : nothing}
        tabindex=${clickable ? "0" : nothing}
        aria-label=${clickable ? this._t("card.view_calendar", "View full season schedule") : nothing}
      >
        ${topContent}${mainContent}${bottomContent}
      </div>
    `;
  }

  /**
   * @param {Record<string, any>} vm
   * @param {string} roundShort
   * @param {string} shortDate
   * @param {string} timeText
   */
  _renderCompactAlignedRight(vm, roundShort, shortDate, timeText) {
    const clickable = vm.hasCalendar || vm.isCalendarClickable;
    const roundPrefix = roundShort ? `${roundShort} · ` : "";

    if (vm.isPostMatch) {
      const leftScore = vm.scoreParts
        ? (vm.scoreParts.mineFirst === false ? vm.scoreParts.opponent : vm.scoreParts.my)
        : "-";
      const rightScore = vm.scoreParts
        ? (vm.scoreParts.mineFirst === false ? vm.scoreParts.my : vm.scoreParts.opponent)
        : "-";

      return html`
        <div
          class="compact-aligned-right ${clickable ? "clickable" : ""}"
          @click=${(/** @type {Event} */ e) => this._handleCompactMetaClick(vm, e)}
          @keydown=${clickable ? this._onKeyActivate(() => this._handleCompactMetaClick(vm, new Event("keydown"))) : nothing}
          role=${clickable ? "button" : nothing}
          tabindex=${clickable ? "0" : nothing}
          aria-label=${clickable ? this._t("card.view_calendar", "View full season schedule") : nothing}
        >
          <div class="compact-aligned-meta is-post">
            <span class="compact-meta-top">${roundPrefix}${shortDate || "\u00a0"}</span>
            ${vm.displayedResult
              ? html`<span class="badge badge-${vm.displayedResult} compact-res-badge">${this._t(`card.${vm.displayedResult}`)}</span>`
              : html`<span class="compact-meta-bottom">${this._t("card.played_title", "Played match")}</span>`}
          </div>
          <div class="compact-aligned-scores">
            <span class="compact-score-num ${vm.isHome ? "score-mine" : ""}">${leftScore}</span>
            <span class="compact-score-num ${!vm.isHome ? "score-mine" : ""}">${rightScore}</span>
          </div>
        </div>
      `;
    }

    const st = this._compactUpcomingStatus(vm);
    const topEl = html`<span class="compact-meta-top ${vm.isLive ? "" : "compact-date-accent"}">${[roundShort, shortDate].filter(Boolean).join(" · ") || "\u00a0"}</span>`;
    const middleEl = html`<span class="compact-meta-main">${vm.isExempt && !vm.isLive ? "-" : timeText}</span>`;
    const bottomEl = vm.isLive
      ? html`<span class="badge badge-live compact-res-badge"><span class="live-dot"></span><span>${this._t("card.live", "Live")}</span></span>`
      : st.label
        ? html`<span class="badge ${st.badgeCls} compact-res-badge">${st.label}</span>`
        : nothing;

    return html`
      <div
        class="compact-aligned-right ${clickable ? "clickable" : ""}"
        @click=${(/** @type {Event} */ e) => this._handleCompactMetaClick(vm, e)}
        @keydown=${clickable ? this._onKeyActivate(() => this._handleCompactMetaClick(vm, new Event("keydown"))) : nothing}
        role=${clickable ? "button" : nothing}
        tabindex=${clickable ? "0" : nothing}
        aria-label=${clickable ? this._t("card.view_calendar", "View full season schedule") : nothing}
      >
        <div class="compact-aligned-meta">${topEl}${middleEl}${bottomEl}</div>
      </div>
    `;
  }

  /**
   * @param {string} rankText
   * @param {Record<string, any>} vm
   * @param {boolean} isSolid
   */
  _renderCompactRankBadge(rankText, vm, isSolid) {
    return html`
      <span
        class="rank-badge ${this._getRankClass(rankText)} ${isSolid ? "rank-solid" : ""} ${vm.hasStandingsData ? "clickable-badge" : ""}"
        @click=${(/** @type {Event} */ e) => {
          if (vm.hasStandingsData) {
            e.stopPropagation();
            this._openModal("standings");
          }
        }}
        @keydown=${vm.hasStandingsData ? this._onKeyActivate(() => this._openModal("standings")) : nothing}
        role=${vm.hasStandingsData ? "button" : nothing}
        tabindex=${vm.hasStandingsData ? "0" : nothing}
        aria-label=${vm.hasStandingsData ? this._t("card.view_standings", "View league standings") : nothing}
      >${rankText}</span>
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderCompactFooter(vm) {
    if (!vm.showCompactFooter) {
      return nothing;
    }
    const leftRankText = vm.showRank ? vm.leftRank : "";
    const rightRankText = vm.showRank ? vm.rightRank : "";
    const showForm = Boolean(vm.showFormBlock);
    const hasVenue = Boolean(this._config.show_venue && (vm.gymCity || vm.gymName));
    if (!leftRankText && !rightRankText && !showForm && !hasVenue) {
      return nothing;
    }
    const isSolid = this._config?.rank_badge_style === "solid";
    const venueLabel = vm.gymCity || vm.gymName;

    return html`
      <div class="compact-footer">
        <div class="compact-footer-left">
          ${leftRankText ? this._renderCompactRankBadge(leftRankText, vm, isSolid) : nothing}
          ${showForm
            ? html`
                <div
                  class="compact-form-pill is-badges"
                  @click=${(/** @type {Event} */ e) => {
                    e.stopPropagation();
                    this._openModal("form");
                  }}
                  @keydown=${this._onKeyActivate(() => this._openModal("form"))}
                  role="button"
                  tabindex="0"
                  aria-label=${this._t("card.view_form_details", "View form details")}
                >
                  ${vm.displayFormTokens.map(
                    (/** @type {{ result: string, label: string }} */ tok) =>
                      html`<span class="compact-form-chip ${vm.coloredForm ? `form-char-${tok.result}` : "form-char-plain"}">${tok.label}</span>`,
                  )}
                </div>
              `
            : nothing}
        </div>
        ${hasVenue
          ? html`
              <div
                class="compact-venue ${vm.isVenueClickable ? "clickable" : ""}"
                @click=${(/** @type {Event} */ e) => {
                  if (vm.isVenueClickable) {
                    e.stopPropagation();
                    this._openMaps(vm.gymName, vm.gymCity, vm.gymAddress);
                  }
                }}
                @keydown=${vm.isVenueClickable ? this._onKeyActivate(() => this._openMaps(vm.gymName, vm.gymCity, vm.gymAddress)) : nothing}
                role=${vm.isVenueClickable ? "button" : nothing}
                tabindex=${vm.isVenueClickable ? "0" : nothing}
                aria-label=${vm.isVenueClickable ? this._t("card.open_maps", "Open in Google Maps") : nothing}
              >
                <ha-icon icon="mdi:map-marker-radius"></ha-icon>
                <span class="compact-venue-text">${venueLabel}</span>
              </div>
            `
          : html`<span></span>`}
        <div class="compact-footer-right">
          ${rightRankText ? this._renderCompactRankBadge(rightRankText, vm, isSolid) : nothing}
        </div>
      </div>
    `;
  }

  /** @param {Record<string, any>} vm */
  _renderCompactMatchCard(vm) {
    const byeLabel = this._t("card.exempt", "Bye");
    const leftIsBye = (vm.isExempt && !vm.isHome) || isByeTeamName(vm.leftName) || vm.leftName === byeLabel;
    const rightIsBye = (vm.isExempt && vm.isHome) || isByeTeamName(vm.rightName) || vm.rightName === byeLabel;
    const leftLogoClickable = Boolean(vm.isLogoClickable && !leftIsBye);
    const rightLogoClickable = Boolean(vm.isLogoClickable && !rightIsBye);
    const roundShort = vm.roundNumber ? `${this._t("card.round_short", "R")}${vm.roundNumber}` : "";
    const weekdayCap = vm.dateFormatted?.weekday
      ? vm.dateFormatted.weekday.charAt(0).toUpperCase() + vm.dateFormatted.weekday.slice(1)
      : "";
    const dayCap = vm.dateFormatted?.day
      ? vm.dateFormatted.day.replace(
          /(\s+)([a-z\u00e0-\u00ff])/i,
          (/** @type {string} */ _, /** @type {string} */ sp, /** @type {string} */ ch) => sp + ch.toUpperCase(),
        )
      : "";
    const shortDate = vm.dateFormatted ? `${weekdayCap} ${dayCap}` : "";
    const timeText = vm.isExempt ? "-" : (vm.dateFormatted?.time || "-");
    const prevLabel = this._t("card.view_previous_match", "Show previous match");
    const nextLabel = this._t("card.view_next_match", "Show next match");
    const prevChevron = vm.canToggleView
      ? html`
          <ha-icon
            icon="mdi:chevron-left"
            class="compact-chevron ${!vm.canGoPrev ? "disabled" : ""}"
            @click=${() => this._handleChevronClick("prev", vm)}
            @keydown=${this._onKeyActivate(() => this._handleChevronClick("prev", vm))}
            role="button"
            tabindex=${vm.canGoPrev ? "0" : "-1"}
            aria-disabled=${!vm.canGoPrev ? "true" : nothing}
            aria-label=${prevLabel}
            title=${prevLabel}
          ></ha-icon>
        `
      : nothing;
    const nextChevron = vm.canToggleView
      ? html`
          <ha-icon
            icon="mdi:chevron-right"
            class="compact-chevron ${!vm.canGoNext ? "disabled" : ""}"
            @click=${() => this._handleChevronClick("next", vm)}
            @keydown=${this._onKeyActivate(() => this._handleChevronClick("next", vm))}
            role="button"
            tabindex=${vm.canGoNext ? "0" : "-1"}
            aria-disabled=${!vm.canGoNext ? "true" : nothing}
            aria-label=${nextLabel}
            title=${nextLabel}
          ></ha-icon>
        `
      : nothing;

    if (vm.matchCardLayout === "compact_aligned") {
      let stripeClass = "";
      if (vm.isLive) stripeClass = "stripe-live";
      else if (vm.isPostMatch && vm.displayedResult === "win") stripeClass = "stripe-win";
      else if (vm.isPostMatch && vm.displayedResult === "loss") stripeClass = "stripe-loss";
      else if (vm.isExempt || vm.isStale) stripeClass = "stripe-muted";

      return html`
        <div class="compact-main compact-aligned">
          <span class="compact-status-stripe ${stripeClass}"></span>
          ${prevChevron}
          <div class="compact-aligned-teams">
            <div class="compact-aligned-row">
              ${this._renderCompactLogo({
                logo: vm.leftLogo,
                name: vm.leftName,
                entityId: vm.leftEntityId,
                url: vm.leftUrl,
                clickable: leftLogoClickable,
              })}
              <span class="compact-team-name">${vm.leftName}</span>
            </div>
            <div class="compact-aligned-row">
              ${this._renderCompactLogo({
                logo: vm.rightLogo,
                name: vm.rightName,
                entityId: vm.rightEntityId,
                url: vm.rightUrl,
                clickable: rightLogoClickable,
              })}
              <span class="compact-team-name">${vm.rightName}</span>
            </div>
          </div>
          ${this._renderCompactAlignedRight(vm, roundShort, shortDate, timeText)}
          ${nextChevron}
        </div>
        ${this._renderCompactFooter(vm)}
      `;
    }

    return html`
      <div class="compact-main compact-symmetric">
        ${prevChevron}
        <div class="compact-vs-grid">
          <div class="compact-side">
            ${this._renderCompactLogo({
              logo: vm.leftLogo,
              name: vm.leftName,
              entityId: vm.leftEntityId,
              url: vm.leftUrl,
              clickable: leftLogoClickable,
            })}
            <span class="compact-team-name">${vm.leftName}</span>
          </div>
          ${this._renderCompactCenter(vm, roundShort, shortDate, timeText)}
          <div class="compact-side compact-side-right">
            <span class="compact-team-name">${vm.rightName}</span>
            ${this._renderCompactLogo({
              logo: vm.rightLogo,
              name: vm.rightName,
              entityId: vm.rightEntityId,
              url: vm.rightUrl,
              clickable: rightLogoClickable,
            })}
          </div>
        </div>
        ${nextChevron}
      </div>
      ${this._renderCompactFooter(vm)}
    `;
  }

  static get styles() {
    return [cardStyles, standingsBlockStyles, statsBlockStyles];
  }
}

// Defensive: avoids a "this name has already been used" crash if the
// module is ever evaluated twice (e.g. HA re-registering resources after
// a dashboard reload without a full page refresh).
if (!customElements.get("ffbb-tracker-card")) {
  customElements.define("ffbb-tracker-card", FFBBCard);
}

console.info(
  `%c FFBB Tracker Card %c v${CARD_VERSION} `,
  "color: white; background: #e02424; font-weight: 700; border-radius: 3px 0 0 3px;",
  "color: #e02424; background: white; font-weight: 700; border-radius: 0 3px 3px 0;"
);

const win = /** @type {any} */ (window);
win.customCards = win.customCards || [];
const existingIndex = win.customCards.findIndex((/** @type {any} */ c) => c.type === "ffbb-tracker-card");
const cardDefinition = {
  type: "ffbb-tracker-card",
  name: `FFBB Tracker v${CARD_VERSION}`,
  preview: true,
  description: "Display French Basketball Federation match schedules, live scores, and gym venue.",
};
if (existingIndex !== -1) {
  win.customCards[existingIndex] = cardDefinition;
} else {
  win.customCards.push(cardDefinition);
}