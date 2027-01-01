import { LitElement, html, css, nothing } from "lit";
import { CARD_VERSION } from "./version.js";
import { DEFAULT_CONFIG } from "./config-defaults.js";
import { resolveLang, getTranslations, translate } from "./translations.js";
import {
  DEFAULT_FALLBACK_LOGO,
  applyLegacyDisplayMode,
  engagementId,
  findStandingById,
  isCompactMatchLayout,
  isValidCssColor,
  resolveAccentColor,
  resolveEntities,
  resolveVisibleCards,
  sanitizeUrl,
  validStateOrEmpty,
} from "./pure.js";

const EDITOR_TABS = [
  { id: "general", icon: "mdi:tune-variant", key: "editor.tab_general", fallback: "General" },
  { id: "appearance", icon: "mdi:palette-outline", key: "editor.tab_appearance", fallback: "Appearance & Logos" },
  { id: "ranking_links", icon: "mdi:trophy-outline", key: "editor.tab_ranking_links", fallback: "Cards & Links" },
];

const CARD_VISIBILITY_KEYS = ["show_match_card", "show_stats_card", "show_standings_card"];

const COLOR_PRESETS = [
  "#ff6b00",
  "#1e88e5",
  "#1a237e",
  "#e53935",
  "#2e7d32",
  "#7b1fa2",
  "#ffb300",
  "#37474f",
];

class FFBBCardEditor extends LitElement {
  static get properties() {
    return {
      hass: { attribute: false },
      _config: { state: true },
      _translations: { state: true },
      _activeTab: { state: true },
    };
  }

  static get styles() {
    return css`
      :host {
        display: block;
      }
      .editor-root {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .editor-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
        border-left: 4px solid var(--editor-accent, #ff6b00);
      }
      .editor-banner-empty {
        color: var(--secondary-text-color);
        font-size: 0.9em;
      }
      .editor-banner-empty ha-icon {
        color: var(--editor-accent, #ff6b00);
        --mdc-icon-size: 22px;
        flex-shrink: 0;
      }
      .editor-banner-warning {
        border-left-color: var(--warning-color, #ffa600);
        background: rgba(255, 166, 0, 0.08);
        flex-wrap: wrap;
      }
      .editor-banner-warning ha-icon.banner-warn-icon {
        color: var(--warning-color, #ffa600);
        --mdc-icon-size: 22px;
        flex-shrink: 0;
      }
      .banner-warn-body {
        flex: 1 1 200px;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .banner-warn-text {
        font-size: 0.86em;
        line-height: 1.35;
        color: var(--primary-text-color);
        word-break: break-word;
      }
      .banner-fix-btn {
        align-self: flex-start;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        border: 1px solid var(--warning-color, #ffa600);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color);
        font-size: 0.82em;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.1s ease;
      }
      .banner-fix-btn:hover {
        background: rgba(255, 166, 0, 0.16);
      }
      .banner-fix-btn ha-icon {
        --mdc-icon-size: 16px;
        color: var(--warning-color, #ffa600);
      }
      .banner-logo {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        object-fit: contain;
        background: #ffffff;
        padding: 3px;
        box-sizing: border-box;
        flex-shrink: 0;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
      }
      .banner-info {
        flex: 1 1 auto;
        min-width: 0;
      }
      .banner-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .banner-team-name {
        font-weight: 700;
        font-size: 0.96em;
        color: var(--primary-text-color);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 100%;
      }
      .banner-pill {
        font-size: 0.7em;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(127, 127, 127, 0.16);
        color: var(--secondary-text-color);
        white-space: nowrap;
      }
      .banner-subtitle {
        font-size: 0.8em;
        color: var(--secondary-text-color);
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .banner-rank {
        flex-shrink: 0;
        font-weight: 800;
        font-size: 0.86em;
        padding: 4px 10px;
        border-radius: 999px;
        border: 1.5px solid var(--editor-accent, #ff6b00);
        color: var(--editor-accent, #ff6b00);
      }
      .editor-tabs {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.1));
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.16));
      }
      .editor-tab {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 6px;
        border: none;
        border-radius: 9px;
        background: transparent;
        color: var(--secondary-text-color);
        font-family: inherit;
        font-size: 0.84em;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
        min-width: 0;
      }
      .editor-tab:hover {
        color: var(--primary-text-color);
      }
      .editor-tab[aria-selected="true"] {
        background: var(--card-background-color, #ffffff);
        color: var(--primary-text-color);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
      }
      .editor-tab ha-icon {
        --mdc-icon-size: 18px;
        flex-shrink: 0;
      }
      .editor-tab[aria-selected="true"] ha-icon {
        color: var(--editor-accent, #ff6b00);
      }
      .editor-tab-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .editor-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .editor-section {
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
        border-radius: 12px;
        padding: 14px;
        background: var(--card-background-color, transparent);
      }
      .editor-section-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        font-weight: 700;
        font-size: 0.92em;
        color: var(--primary-text-color);
      }
      .editor-section-header ha-icon {
        --mdc-icon-size: 19px;
        color: var(--editor-accent, #ff6b00);
      }
      .section-team-logo {
        width: 22px;
        height: 22px;
        border-radius: 50%;
        object-fit: contain;
        background: #ffffff;
        padding: 2px;
        box-sizing: border-box;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
        flex-shrink: 0;
      }
      .editor-mode-hint {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 9px 12px;
        border-radius: 10px;
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
        color: var(--secondary-text-color);
        font-size: 0.82em;
        line-height: 1.35;
      }
      .editor-mode-hint ha-icon {
        --mdc-icon-size: 18px;
        color: var(--editor-accent, #ff6b00);
        flex-shrink: 0;
      }
      .editor-sub-label {
        font-size: 0.84em;
        font-weight: 600;
        color: var(--secondary-text-color);
        margin: 12px 0 4px;
      }
      .editor-switch-list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin-top: 6px;
      }
      .editor-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 7px 6px;
        border-radius: 8px;
        cursor: pointer;
        min-height: 36px;
        box-sizing: border-box;
        transition: background 0.12s ease;
      }
      .editor-switch-row:not(.is-disabled):hover {
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.06));
      }
      .editor-switch-row.is-disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
      .editor-switch-text {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .editor-switch-label {
        font-size: 0.92em;
        color: var(--primary-text-color);
        line-height: 1.3;
      }
      .editor-switch-helper {
        font-size: 0.78em;
        color: var(--secondary-text-color);
        line-height: 1.35;
      }
      .editor-sub-form {
        display: block;
        margin: 4px 0 6px;
      }
      .color-picker-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px dashed var(--divider-color, rgba(127, 127, 127, 0.25));
      }
      .color-picker-control {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 0.84em;
        font-weight: 600;
        color: var(--primary-text-color);
        cursor: pointer;
      }
      .color-native-input {
        width: 34px;
        height: 34px;
        padding: 2px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.35));
        background: var(--card-background-color, #ffffff);
        cursor: pointer;
      }
      .color-presets-group {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .color-presets-label {
        font-size: 0.78em;
        color: var(--secondary-text-color);
      }
      .color-swatches {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .color-swatch {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.75);
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
        padding: 0;
        cursor: pointer;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
      }
      .color-swatch:hover {
        transform: scale(1.12);
      }
      .color-swatch.active {
        box-shadow: 0 0 0 2px var(--primary-text-color);
        transform: scale(1.12);
      }
      .editor-tab:focus-visible,
      .banner-fix-btn:focus-visible,
      .color-swatch:focus-visible,
      .color-native-input:focus-visible {
        outline: 2px solid var(--editor-accent, #ff6b00);
        outline-offset: 2px;
      }
      .card-version {
        text-align: right;
        font-size: 0.75em;
        font-weight: 500;
        color: var(--secondary-text-color);
        margin-top: 4px;
        opacity: 0.6;
      }
      @media (max-width: 440px) {
        .editor-tab {
          flex-direction: column;
          gap: 3px;
          padding: 7px 4px;
          font-size: 0.76em;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .banner-fix-btn,
        .editor-tab,
        .color-swatch {
          transition: none;
        }
      }
    `;
  }

  constructor() {
    super();
    /** @type {any} */
    this.hass = undefined;
    /** @type {any} */
    this._config = undefined;
    this._translationsLang = "fr";
    this._translations = getTranslations("fr");
    this._activeTab = "general";
  }

  /** @param {Record<string, any>} config */
  setConfig(config) {
    // DEPRECATED: legacy 2-card `display_mode` migration, scheduled for removal
    // in an upcoming release once dashboards are updated.
    const normalized = applyLegacyDisplayMode(config);
    this._config = {
      entity: "",
      ...DEFAULT_CONFIG,
      ...normalized,
    };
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

  /**
   * @param {any} raw
   * @returns {string}
   */
  _normalizeHex(raw) {
    const trimmed = String(raw ?? "").trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(trimmed)) {
      return trimmed;
    }
    const short = trimmed.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
    if (short) {
      return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
    }
    return "";
  }

  // Helper text under the custom color field. When the typed value is not a
  // valid CSS color the card silently uses the default orange, so say so here
  // instead of leaving the user wondering why nothing changed.
  _customColorHelper() {
    const example = this._t("editor.custom_accent_color_helper", "Example: #1e88e5 or #ff6b00");
    const value = String(this._config?.custom_accent_color ?? "").trim();
    if (value && !isValidCssColor(value)) {
      const warning = this._t("editor.custom_accent_color_invalid", "Not a valid color: the default orange is used.");
      return `⚠ ${warning} ${example}`;
    }
    return example;
  }

  // Helper text under the entity field. When the configured entity no longer
  // exists -- typically because it was renamed, which Home Assistant doesn't
  // propagate to the entity ids written in dashboards -- the picker only says
  // "Unknown entity", and the card carries on by guessing the team's other
  // entities from the old name. That works until the name no longer gives
  // anything away, so say what happened and which entity to pick instead.
  _entityHelper() {
    const base = this._t("editor.entity_helper", "Select any sensor belonging to the team");
    const entity = String(this._config?.entity ?? "").trim();
    const states = this.hass?.states;
    // No entity yet (new card), or states not loaded yet: nothing to judge.
    if (!entity || !states || Object.keys(states).length === 0) {
      return base;
    }
    if (Object.prototype.hasOwnProperty.call(states, entity)) {
      return base;
    }

    const missing = this._t(
      "editor.entity_missing",
      '"{entity}" no longer exists (probably renamed): select it again.',
    ).replace("{entity}", () => entity);
    const suggestion = this._suggestEntity(entity, states);
    if (!suggestion) {
      return `⚠ ${missing}`;
    }
    const hint = this._t("editor.entity_suggestion", "Suggestion: {entity}").replace("{entity}", () => suggestion);
    return `⚠ ${missing} ${hint}`;
  }

  // The sensor to pick instead of a missing one: another entity of the same
  // team, found from the old name. The pool sensor describes the whole team, so
  // it comes first; only sensors qualify, like the picker's own filter.
  /**
   * @param {string} missing
   * @param {Record<string, any>} states
   * @returns {string}
   */
  _suggestEntity(missing, states) {
    // Never null here: it only is without an entity or without states, and
    // _entityHelper() has ruled both out before asking.
    const resolved = /** @type {Record<string, any>} */ (resolveEntities(missing, states, this.hass?.entities));
    const candidates = [resolved.poule, resolved.nextDate, ...Object.values(resolved)];
    return (
      candidates
        .map((state) => state?.entity_id)
        .find((id) => typeof id === "string" && id.startsWith("sensor.")) ?? ""
    );
  }

  /**
   * Strip keys whose value equals DEFAULT_CONFIG so the dashboard YAML stays
   * minimal (always keeping `type`, `entity`, and any unknown/HA keys such as
   * `grid_options` or `visibility`).
   * @param {Record<string, any>} config
   * @returns {Record<string, any>}
   */
  _minimizeConfig(config) {
    /** @type {Record<string, any>} */
    const minimal = {};
    for (const [key, value] of Object.entries(config)) {
      // DEPRECATED: strip legacy `display_mode` when saving, to be removed soon.
      if (key === "display_mode") {
        continue;
      }
      if (key === "type" || key === "entity") {
        minimal[key] = value;
        continue;
      }
      if (key in DEFAULT_CONFIG && value === /** @type {Record<string, any>} */ (DEFAULT_CONFIG)[key]) {
        continue;
      }
      minimal[key] = value;
    }
    return minimal;
  }

  /** @param {Record<string, any>} newConfig */
  _emitConfig(newConfig) {
    const event = new CustomEvent("config-changed", {
      detail: { config: this._minimizeConfig(newConfig) },
      bubbles: true,
      composed: true,
    });
    this.dispatchEvent(event);
  }

  /** @param {string} suggestion */
  _applySuggestedEntity(suggestion) {
    if (!this._config || !suggestion) {
      return;
    }
    this._emitConfig({ ...this._config, entity: suggestion });
  }

  /** @param {string} hex */
  _setCustomColor(hex) {
    if (!this._config) {
      return;
    }
    this._emitConfig({
      ...this._config,
      accent_color: "custom",
      custom_accent_color: hex,
    });
  }

  /**
   * @param {any[]} schema
   * @returns {Set<string>}
   */
  _schemaFieldNames(schema) {
    /** @type {Set<string>} */
    const names = new Set();
    for (const item of schema || []) {
      if (Array.isArray(item.schema)) {
        for (const sub of this._schemaFieldNames(item.schema)) {
          names.add(sub);
        }
      } else if (item.name) {
        names.add(item.name);
      }
    }
    return names;
  }

  /**
   * @param {CustomEvent} ev
   * @param {any[] | null} [activeSchema=null]
   */
  _valueChanged(ev, activeSchema = null) {
    if (!this._config || !this.hass) {
      return;
    }
    if (!ev.detail || ev.detail.value === undefined) {
      return;
    }

    const rawValue = ev.detail.value;
    const textFields = [
      "entity",
      "custom_team_name",
      "title",
      "icon",
      "custom_accent_color",
      "stats_title",
      "stats_icon",
      "standings_title",
      "standings_icon",
    ];

    let newConfig;
    const activeNames = activeSchema ? this._schemaFieldNames(activeSchema) : null;

    if (activeNames) {
      newConfig = { ...this._config };
      for (const name of activeNames) {
        if (name in rawValue) {
          newConfig[name] = rawValue[name];
        }
      }
      for (const field of textFields) {
        if (activeNames.has(field) && (!(field in rawValue) || rawValue[field] === undefined || rawValue[field] === null)) {
          newConfig[field] = "";
        }
      }
    } else {
      const updatedValue = { ...rawValue };
      for (const field of textFields) {
        if (!(field in updatedValue) || updatedValue[field] === undefined || updatedValue[field] === null) {
          updatedValue[field] = "";
        }
      }
      newConfig = { ...this._config, ...updatedValue };
    }

    const editedLogoAction = !activeNames || activeNames.has("logo_click_action");
    if (!this._config.disable_external_links && newConfig.disable_external_links) {
      newConfig.logo_click_action = "none";
    } else if (
      editedLogoAction &&
      this._config.disable_external_links &&
      newConfig.disable_external_links &&
      rawValue.logo_click_action === "team_url"
    ) {
      newConfig.disable_external_links = false;
    }

    this._emitConfig(newConfig);
  }

  /**
   * @param {KeyboardEvent} ev
   * @param {number} index
   */
  _onTabKeydown(ev, index) {
    let nextIndex = -1;
    if (ev.key === "ArrowRight") {
      nextIndex = (index + 1) % EDITOR_TABS.length;
    } else if (ev.key === "ArrowLeft") {
      nextIndex = (index - 1 + EDITOR_TABS.length) % EDITOR_TABS.length;
    } else if (ev.key === "Home") {
      nextIndex = 0;
    } else if (ev.key === "End") {
      nextIndex = EDITOR_TABS.length - 1;
    }
    if (nextIndex === -1) {
      return;
    }
    ev.preventDefault();
    const nextTab = EDITOR_TABS[nextIndex];
    this._activeTab = nextTab.id;
    this.updateComplete.then(() => {
      /** @type {HTMLElement | null | undefined} */ (
        this.shadowRoot?.querySelector(`[data-tab="${nextTab.id}"]`)
      )?.focus();
    });
  }

  _renderBanner() {
    const entity = String(this._config?.entity ?? "").trim();
    if (!entity) {
      return html`
        <div class="editor-banner editor-banner-empty">
          <ha-icon icon="mdi:basketball"></ha-icon>
          <span>${this._t("editor.banner_empty", "Select an FFBB team sensor below to get started.")}</span>
        </div>
      `;
    }

    const states = this.hass?.states;
    const hasLoadedStates = Boolean(states && Object.keys(states).length > 0);

    if (hasLoadedStates && !Object.prototype.hasOwnProperty.call(states, entity)) {
      const missingText = this._t(
        "editor.entity_missing",
        '"{entity}" no longer exists (probably renamed): select it again.',
      ).replace("{entity}", () => entity);
      const suggestion = this._suggestEntity(entity, states);

      return html`
        <div class="editor-banner editor-banner-warning">
          <ha-icon class="banner-warn-icon" icon="mdi:alert-circle-outline"></ha-icon>
          <div class="banner-warn-body">
            <div class="banner-warn-text">${missingText}</div>
            ${suggestion
              ? html`
                  <button
                    type="button"
                    class="banner-fix-btn"
                    @click=${() => this._applySuggestedEntity(suggestion)}
                  >
                    <ha-icon icon="mdi:auto-fix"></ha-icon>
                    <span>${this._t("editor.banner_use_suggestion", "Use {entity}").replace("{entity}", () => suggestion)}</span>
                  </button>
                `
              : nothing}
          </div>
        </div>
      `;
    }

    const resolved = hasLoadedStates ? resolveEntities(entity, states, this.hass?.entities) : null;
    const officialName =
      validStateOrEmpty(resolved?.poule?.attributes?.team) ||
      (hasLoadedStates ? states[entity]?.attributes?.friendly_name : "") ||
      entity;
    const customName = String(this._config?.custom_team_name ?? "").trim();
    const displayName = customName || officialName;

    const competition = validStateOrEmpty(resolved?.poule?.attributes?.competition);
    const poule = validStateOrEmpty(resolved?.poule?.state);
    const subtitle = [competition, poule].filter(Boolean).join(" • ") || entity;

    const logoUrl = this._resolveTeamLogoUrl(resolved);

    const rankNum = Number(resolved?.rank?.state);
    const hasRank = Number.isFinite(rankNum) && rankNum > 0;

    return html`
      <div class="editor-banner editor-banner-team">
        <img
          class="banner-logo"
          src=${logoUrl}
          alt=""
          @error=${this._onLogoError}
        />
        <div class="banner-info">
          <div class="banner-title-row">
            <span class="banner-team-name">${displayName}</span>
            ${customName
              ? html`<span class="banner-pill">${this._t("editor.banner_custom_name_badge", "Custom name")}</span>`
              : nothing}
          </div>
          <div class="banner-subtitle">${subtitle}</div>
        </div>
        ${hasRank ? html`<span class="banner-rank">#${rankNum}</span>` : nothing}
      </div>
    `;
  }

  /** @param {Record<string, any> | null} resolved */
  _resolveTeamLogoUrl(resolved) {
    const rawSensorLogo =
      resolved?.nextOpponent?.attributes?.team_logo_url ||
      resolved?.lastOpponent?.attributes?.team_logo_url ||
      resolved?.nextDate?.attributes?.team_logo_url ||
      resolved?.lastDate?.attributes?.team_logo_url ||
      findStandingById(
        resolved?.rank?.attributes?.standings,
        engagementId(resolved?.poule?.attributes?.engagement_id),
      )?.logo_url ||
      null;
    return sanitizeUrl(rawSensorLogo) || DEFAULT_FALLBACK_LOGO;
  }

  _getEntitySectionLogo() {
    const entity = String(this._config?.entity ?? "").trim();
    const states = this.hass?.states;
    const hasLoadedStates = Boolean(states && Object.keys(states).length > 0);
    if (!entity || (hasLoadedStates && !Object.prototype.hasOwnProperty.call(states, entity))) {
      return null;
    }
    const resolved = hasLoadedStates ? resolveEntities(entity, states, this.hass?.entities) : null;
    return this._resolveTeamLogoUrl(resolved);
  }

  /** @param {Event} e */
  _onLogoError(e) {
    const img = /** @type {HTMLImageElement} */ (e.target);
    if (!img.src.endsWith(DEFAULT_FALLBACK_LOGO)) {
      img.src = DEFAULT_FALLBACK_LOGO;
    }
  }

  _renderTabs() {
    return html`
      <div class="editor-tabs" role="tablist">
        ${EDITOR_TABS.map((tab, index) => {
          const isSelected = this._activeTab === tab.id;
          return html`
            <button
              type="button"
              class="editor-tab"
              role="tab"
              data-tab=${tab.id}
              aria-selected=${isSelected ? "true" : "false"}
              tabindex=${isSelected ? "0" : "-1"}
              @click=${() => {
                this._activeTab = tab.id;
              }}
              @keydown=${(/** @type {KeyboardEvent} */ ev) => this._onTabKeydown(ev, index)}
            >
              <ha-icon icon=${tab.icon}></ha-icon>
              <span class="editor-tab-label">${this._t(tab.key, tab.fallback)}</span>
            </button>
          `;
        })}
      </div>
    `;
  }

  /**
   * @param {any[]} schema
   * @param {string} formKey
   */
  _renderForm(schema, formKey) {
    const formData =
      this._config.disable_external_links && this._config.logo_click_action === "team_url"
        ? { ...this._config, logo_click_action: "none" }
        : this._config;

    return html`
      <ha-form
        class="editor-form"
        data-form=${formKey}
        .hass=${this.hass}
        .data=${formData}
        .schema=${schema}
        .computeLabel=${(/** @type {any} */ s) => s.label || s.title}
        .computeHelper=${(/** @type {any} */ s) => s.helper}
        @value-changed=${(/** @type {CustomEvent} */ ev) => this._valueChanged(ev, schema)}
      ></ha-form>
    `;
  }

  _renderModeHint() {
    return html`
      <div class="editor-mode-hint">
        <ha-icon icon="mdi:information-outline"></ha-icon>
        <span>${this._t("editor.match_hidden_hint", "Match card is disabled: match-card-only options are hidden.")}</span>
      </div>
    `;
  }

  /**
   * @param {string} key
   * @param {boolean} checked
   */
  _onSwitchChange(key, checked) {
    const nextConfig = { ...this._config, [key]: checked };
    if (CARD_VISIBILITY_KEYS.includes(key) && !checked) {
      const nextVisible = resolveVisibleCards(nextConfig);
      if (!nextVisible.match && !nextVisible.stats && !nextVisible.standings) {
        const sw = /** @type {any} */ (this.shadowRoot?.querySelector(`ha-switch[data-config-key="${key}"]`));
        if (sw) {
          sw.checked = true;
        }
        return;
      }
    }
    if (key === "disable_external_links" && !this._config.disable_external_links && checked) {
      nextConfig.logo_click_action = "none";
    }
    this._emitConfig(nextConfig);
  }

  /**
   * @param {{ key: string, label: string, helper?: string, disabled?: boolean }} opts
   */
  _renderSwitchRow({ key, label, helper = "", disabled = false }) {
    return html`
      <label class="editor-switch-row ${disabled ? "is-disabled" : ""}">
        <div class="editor-switch-text">
          <span class="editor-switch-label">${label}</span>
          ${helper ? html`<span class="editor-switch-helper">${helper}</span>` : nothing}
        </div>
        <ha-switch
          data-config-key=${key}
          .checked=${Boolean(this._config[key])}
          .disabled=${disabled}
          @change=${(/** @type {Event} */ ev) =>
            this._onSwitchChange(key, Boolean(/** @type {any} */ (ev.target)?.checked))}
        ></ha-switch>
      </label>
    `;
  }

  _buildEntitySchema() {
    return [
      {
        name: "entity",
        label: this._t("editor.entity", "FFBB team (sensor)"),
        helper: this._entityHelper(),
        selector: {
          entity: {
            filter: {
              integration: "ffbb_tracker",
              domain: "sensor",
            },
          },
        },
      },
    ];
  }

  _buildMatchViewSchema() {
    return [
      {
        name: "match_card_layout",
        label: this._t("editor.match_card_layout", "Match card layout"),
        default: "full",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "full", label: this._t("editor.match_layout_full", "Full (default)") },
              {
                value: "compact_symmetric",
                label: this._t("editor.match_layout_compact_symmetric", "Compact — Face to face"),
              },
              {
                value: "compact_aligned",
                label: this._t("editor.match_layout_compact_aligned", "Compact — Stacked"),
              },
            ],
          },
        },
      },
      {
        name: "default_match_view",
        label: this._t("editor.default_match_view", "Initial view"),
        default: "auto",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "auto", label: this._t("editor.view_auto", "Last match played until D+1") },
              { value: "next", label: this._t("editor.view_next", "Always upcoming match") },
              { value: "last", label: this._t("editor.view_last", "Last match (upcoming match at D-1)") },
            ],
          },
        },
      },
    ];
  }

  _buildMatchTitleSchema() {
    return [
      {
        name: "title",
        label: this._t("editor.title", "Title"),
        helper: this._t(
          "editor.title_helper",
          'Leave blank for a dynamic default title ("Next match" / "Live match" / "Last match"). If filled in, it is shown as a prefix in front of that dynamic title.',
        ),
        selector: { text: {} },
      },
      {
        name: "icon",
        label: this._t("editor.icon", "Icon"),
        selector: { icon: {} },
      },
    ];
  }

  _buildColorSchema() {
    return [
      {
        name: "custom_team_name",
        label: this._t("editor.custom_team_name", "Custom name for my team"),
        helper: this._t("editor.custom_team_name_helper", "This card only. To change it everywhere, use the FFBB Tracker integration settings."),
        selector: { text: {} },
      },
      {
        name: "accent_color",
        label: this._t("editor.accent_color", "Accent color"),
        default: "default",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "default", label: this._t("editor.accent_color_default", "Basketball orange (default)") },
              { value: "theme", label: this._t("editor.accent_color_theme", "Home Assistant theme") },
              { value: "custom", label: this._t("editor.accent_color_custom", "Custom color") },
            ],
          },
        },
      },
      ...(this._config.accent_color === "custom"
        ? [
            {
              name: "custom_accent_color",
              label: this._t("editor.custom_accent_color", "Custom color code (HEX)"),
              helper: this._customColorHelper(),
              selector: { text: {} },
            },
          ]
        : []),
    ];
  }

  _buildLogoSizeSchema() {
    return [
      {
        name: "logo_size",
        label: this._t("editor.logo_size", "Team logo size"),
        default: "medium",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "small", label: this._t("editor.logo_size_small", "Small") },
              { value: "medium", label: this._t("editor.logo_size_medium", "Medium (default)") },
              { value: "large", label: this._t("editor.logo_size_large", "Large") },
              { value: "extra_large", label: this._t("editor.logo_size_extra_large", "Extra Large") },
            ],
          },
        },
      },
    ];
  }

  _buildRankingStyleSchema() {
    return [
      {
        name: "rank_badge_style",
        label: this._t("editor.rank_badge_style", "Rank badge style"),
        default: "outline",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "none", label: this._t("editor.rank_badge_none", "Neutral (no podium)") },
              { value: "outline", label: this._t("editor.rank_badge_outline", "Outline (gold, silver, bronze) — (default)") },
              { value: "solid", label: this._t("editor.rank_badge_solid", "Solid metallic (gold, silver, bronze)") },
            ],
          },
        },
      },
    ];
  }

  _buildStatsCardSchema() {
    return [
      {
        name: "stats_title",
        label: this._t("editor.stats_title", "Datas card title"),
        helper: this._t("editor.stats_title_helper", "Leave blank for the default title"),
        selector: { text: {} },
      },
      {
        name: "stats_icon",
        label: this._t("editor.stats_icon", "Datas card icon"),
        selector: { icon: {} },
      },
    ];
  }

  _buildStandingsCardSchema() {
    return [
      {
        name: "standings_title",
        label: this._t("editor.standings_title", "Standings card title"),
        helper: this._t("editor.standings_title_helper", "Leave blank for the default title"),
        selector: { text: {} },
      },
      {
        name: "standings_icon",
        label: this._t("editor.standings_icon", "Standings card icon"),
        selector: { icon: {} },
      },
    ];
  }

  _buildInteractionsSchema() {
    return [
      {
        name: "logo_click_action",
        label: this._t("editor.logo_click_action", "Action on match logos click"),
        helper: this._t(
          "editor.logo_click_action_helper",
          "Choose what opens when clicking a team logo on the match card.",
        ),
        default: "team_url",
        selector: {
          select: {
            mode: "dropdown",
            options: [
              { value: "none", label: this._t("editor.logo_action_none", "No action") },
              { value: "team_url", label: this._t("editor.logo_action_team_url", "Official FFBB team page") },
              { value: "more-info", label: this._t("editor.logo_action_more_info", "Detailed view (more-info)") },
            ],
          },
        },
      },
    ];
  }

  _renderColorPicker() {
    if (this._config.accent_color !== "custom") {
      return nothing;
    }
    const normalizedCurrent = this._normalizeHex(this._config.custom_accent_color);
    const inputHex = normalizedCurrent || "#ff6b00";
    const pickerLabel = this._t("editor.color_picker_label", "Pick a color");

    return html`
      <div class="color-picker-row">
        <label class="color-picker-control">
          <input
            type="color"
            class="color-native-input"
            aria-label=${pickerLabel}
            .value=${inputHex}
            @input=${(/** @type {Event} */ ev) => this._setCustomColor(/** @type {HTMLInputElement} */ (ev.target).value)}
          />
          <span>${pickerLabel}</span>
        </label>
        <div class="color-presets-group">
          <span class="color-presets-label">${this._t("editor.color_presets_label", "Quick colors")}</span>
          <div class="color-swatches">
            ${COLOR_PRESETS.map((hex) => {
              const isActive = normalizedCurrent === hex;
              return html`
                <button
                  type="button"
                  class="color-swatch ${isActive ? "active" : ""}"
                  style="background-color: ${hex};"
                  title=${hex}
                  aria-label=${hex}
                  aria-pressed=${isActive ? "true" : "false"}
                  @click=${() => this._setCustomColor(hex)}
                ></button>
              `;
            })}
          </div>
        </div>
      </div>
    `;
  }

  /** @param {{ match: boolean, stats: boolean, standings: boolean }} visible */
  _renderActivePanel(visible) {
    const visibleCount = Number(visible.match) + Number(visible.stats) + Number(visible.standings);

    const compactMatch = isCompactMatchLayout(this._config);
    const showFormControls = visible.match && (!compactMatch || Boolean(this._config.compact_info_bar));
    const showVenueControls = visible.match && (!compactMatch || Boolean(this._config.compact_info_bar));

    if (this._activeTab === "appearance") {
      return html`
        <div class="editor-panel" role="tabpanel">
          ${!visible.match ? this._renderModeHint() : nothing}
          <div class="editor-section" data-section="color">
            <div class="editor-section-header">
              <ha-icon icon="mdi:palette-outline"></ha-icon>
              <span>${this._t("editor.color_section", "Identity & Colors")}</span>
            </div>
            ${this._renderForm(this._buildColorSchema(), "color")}
            ${this._renderColorPicker()}
            ${(showFormControls && this._config.show_form !== false) || visible.stats
              ? html`
                  <div class="editor-switch-list">
                    ${showFormControls && this._config.show_form !== false
                      ? this._renderSwitchRow({
                          key: "colored_form",
                          label: this._t("editor.colored_form", "Colorize recent form"),
                        })
                      : nothing}
                    ${visible.stats
                      ? this._renderSwitchRow({
                          key: "colored_stats",
                          label: this._t("editor.colored_stats", "Colorize gauges (Datas card)"),
                        })
                      : nothing}
                  </div>
                `
              : nothing}
          </div>
          ${visible.match || visible.standings
            ? html`
                <div class="editor-section" data-section="logo">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:shield-account"></ha-icon>
                    <span>${this._t("editor.logo_section", "Logos")}</span>
                  </div>
                  ${visible.match && !compactMatch ? this._renderForm(this._buildLogoSizeSchema(), "logo") : nothing}
                  <div class="editor-switch-list">
                    ${visible.match
                      ? html`
                          ${this._renderSwitchRow({
                            key: "show_watermark",
                            label: this._t("editor.show_watermark", "Transparent background logos"),
                          })}
                          ${this._renderSwitchRow({
                            key: "show_calendar_logos",
                            label: this._t("editor.show_calendar_logos", "Team logos in the calendar rows"),
                          })}
                        `
                      : nothing}
                    ${this._renderSwitchRow({
                      key: "show_standings_logos",
                      label: this._t("editor.show_standings_logos", "Team logos in standings rows (popup and standings card)"),
                    })}
                  </div>
                </div>
              `
            : nothing}
        </div>
      `;
    }

    if (this._activeTab === "ranking_links") {
      return html`
        <div class="editor-panel" role="tabpanel">
          ${!visible.match ? this._renderModeHint() : nothing}
          ${visible.match
            ? html`
                <div class="editor-section" data-section="ranking">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:format-list-numbered"></ha-icon>
                    <span>${this._t("editor.ranking_section", "Ranking")}</span>
                  </div>
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({
                      key: "show_rank",
                      label: this._t("editor.show_rank", "Show team ranking"),
                    })}
                    ${this._config.show_rank !== false
                      ? html`
                          <div class="editor-sub-form">
                            ${this._renderForm(this._buildRankingStyleSchema(), "ranking")}
                          </div>
                          ${this._renderSwitchRow({
                            key: "standings_popup_detailed",
                            label: this._t("editor.standings_popup_detailed", "Detailed standings in popup"),
                            helper: this._t(
                              "editor.standings_popup_detailed_helper",
                              "Show the full table (same columns as the secondary standings card) instead of the simple one.",
                            ),
                          })}
                        `
                      : nothing}
                  </div>
                </div>
              `
            : nothing}
          ${visible.stats
            ? html`
                <div class="editor-section" data-section="stats_card">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:chart-donut"></ha-icon>
                    <span>${this._t("editor.stats_card_section", "Datas card")}</span>
                  </div>
                  ${this._renderForm(this._buildStatsCardSchema(), "stats_card")}
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({
                      key: "show_stats_details",
                      label: this._t("editor.show_stats_details", "Show averages, point diff and home/away record"),
                    })}
                  </div>
                </div>
              `
            : nothing}
          ${visible.standings
            ? html`
                <div class="editor-section" data-section="standings_card">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:card-multiple-outline"></ha-icon>
                    <span>${this._t("editor.standings_card_section", "Standings card")}</span>
                  </div>
                  ${this._renderForm(this._buildStandingsCardSchema(), "standings_card")}
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({
                      key: "show_standings_logos",
                      label: this._t("editor.show_standings_logos", "Team logos in standings rows (popup and standings card)"),
                    })}
                  </div>
                </div>
              `
            : nothing}
          ${visible.match
            ? html`
                <div class="editor-section" data-section="interactions">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:gesture-tap-button"></ha-icon>
                    <span>${this._t("editor.interactions_section", "Interactions & Links")}</span>
                  </div>
                  ${this._renderForm(this._buildInteractionsSchema(), "interactions")}
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({
                      key: "disable_external_links",
                      label: this._t("editor.disable_external_links", "Disable external links"),
                      helper: this._t(
                        "editor.disable_external_links_helper",
                        "Prevents opening external tabs (Google Maps, Google Calendar, FFBB pages). Internal popups stay active.",
                      ),
                    })}
                  </div>
                </div>
              `
            : nothing}
        </div>
      `;
    }

    const entitySectionLogo = this._getEntitySectionLogo();

    return html`
      <div class="editor-panel" role="tabpanel">
        <div class="editor-section" data-section="entity">
          <div class="editor-section-header">
            ${entitySectionLogo
              ? html`
                  <img
                    class="section-team-logo"
                    src=${entitySectionLogo}
                    alt=""
                    @error=${this._onLogoError}
                  />
                `
              : html`<ha-icon icon="mdi:basketball"></ha-icon>`}
            <span>${this._t("editor.team_section", "FFBB Team")}</span>
          </div>
          ${this._renderForm(this._buildEntitySchema(), "entity")}
          <div class="editor-sub-label">${this._t("editor.display_mode", "Cards to display")}</div>
          <div class="editor-switch-list">
            ${this._renderSwitchRow({
              key: "show_match_card",
              label: this._t("editor.show_match_card", "Match card"),
              disabled: visible.match && visibleCount === 1,
            })}
            ${this._renderSwitchRow({
              key: "show_stats_card",
              label: this._t("editor.show_stats_card", "Datas card (team stats)"),
              disabled: visible.stats && visibleCount === 1,
            })}
            ${this._renderSwitchRow({
              key: "show_standings_card",
              label: this._t("editor.show_standings_card", "Standings card"),
              disabled: visible.standings && visibleCount === 1,
            })}
          </div>
        </div>
        ${visible.match
          ? html`
              <div class="editor-section" data-section="match_card">
                <div class="editor-section-header">
                  <ha-icon icon="mdi:basketball"></ha-icon>
                  <span>${this._t("editor.match_card_section", "Match card")}</span>
                </div>
                ${this._renderForm(this._buildMatchViewSchema(), "match_view")}
                <div class="editor-switch-list">
                  ${compactMatch
                    ? this._renderSwitchRow({
                        key: "compact_info_bar",
                        label: this._t("editor.compact_info_bar", "Show info bar (rank, form, venue)"),
                      })
                    : html`
                        ${this._renderSwitchRow({
                          key: "show_title",
                          label: this._t("editor.show_title", "Show title"),
                        })}
                        ${this._config.show_title !== false
                          ? html`
                              <div class="editor-sub-form">
                                ${this._renderForm(this._buildMatchTitleSchema(), "match_title")}
                              </div>
                            `
                          : nothing}
                        ${this._renderSwitchRow({
                          key: "show_header",
                          label: this._t("editor.show_header", "Show header / Round"),
                        })}
                      `}
                  ${showFormControls
                    ? this._renderSwitchRow({
                        key: "show_form",
                        label: this._t("editor.show_form", "Show recent form"),
                      })
                    : nothing}
                  ${showVenueControls
                    ? this._renderSwitchRow({
                        key: "show_venue",
                        label: this._t("editor.show_venue", "Show venue"),
                      })
                    : nothing}
                </div>
              </div>
            `
          : this._renderModeHint()}
      </div>
    `;
  }

  render() {
    if (!this.hass || !this._config) {
      return html``;
    }

    const visible = resolveVisibleCards(this._config);
    const accentColor = resolveAccentColor(this._config);

    return html`
      <div class="editor-root" style="--editor-accent: ${accentColor};">
        ${this._renderBanner()}
        ${this._renderTabs()}
        ${this._renderActivePanel(visible)}
        <div class="card-version">FFBB Tracker Card v${CARD_VERSION}</div>
      </div>
    `;
  }
}

if (!customElements.get("ffbb-tracker-card-editor")) {
  customElements.define("ffbb-tracker-card-editor", FFBBCardEditor);
}
