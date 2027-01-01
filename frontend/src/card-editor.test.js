// @vitest-environment happy-dom
//
// Dedicated test suite for the 3-tab visual configuration editor
// (`ffbb-tracker-card-editor` in card-editor.js):
//   1. Live team preview banner (empty state, team crest/rank/custom-name pill,
//      missing-entity warning with one-click repair button);
//   2. 3-tab segmented navigation (click + ArrowLeft/ArrowRight/Home/End keys);
//   3. Smart schema visibility across tabs (`show_title: false`, `show_rank: false`,
//      `accent_color: "custom"`, `display_mode: "standings" | "both" | "match"`);
//   4. Visual color picker (`<input type="color">` + preset swatches);
//   5. Multi-form `_valueChanged()` isolation + bidirectional sync between
//      `disable_external_links` and `logo_click_action`.
import { afterEach, describe, it, expect, vi } from "vitest";
import { DEFAULT_FALLBACK_LOGO } from "./pure.js";
import "./card-editor.js";

function mountEditor(configOverrides = {}, hassOverrides = {}) {
  const Editor = customElements.get("ffbb-tracker-card-editor");
  const el = new Editor();
  el.setConfig({ entity: "sensor.basket_landes_prochain_match_adversaire", ...configOverrides });
  el.hass = { locale: { language: "fr-FR" }, ...hassOverrides };
  document.body.appendChild(el);
  return el.updateComplete.then(() => el);
}

async function switchTab(el, tabId) {
  el._activeTab = tabId;
  await el.updateComplete;
  return el;
}

function formOf(el, formKey) {
  return el.shadowRoot.querySelector(`ha-form[data-form="${formKey}"]`);
}

function schemaOf(el, formKey = "entity") {
  return formOf(el, formKey)?.schema ?? [];
}

function fieldNames(el, formKey = "entity") {
  return schemaOf(el, formKey).map((f) => f.name);
}

function switchOf(el, key) {
  return el.shadowRoot.querySelector(`ha-switch[data-config-key="${key}"]`);
}

function switchKeys(el) {
  return [...el.shadowRoot.querySelectorAll("ha-switch[data-config-key]")].map(
    (s) => s.dataset.configKey,
  );
}

function triggerSwitch(el, key, checked) {
  const sw = switchOf(el, key);
  sw.checked = checked;
  sw.dispatchEvent(new Event("change", { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("card-editor.js render() & tabs", () => {
  it("returns an empty template before hass/_config are set (no crash)", () => {
    const Editor = customElements.get("ffbb-tracker-card-editor");
    const el = new Editor();
    expect(() => el.render()).not.toThrow();
  });

  it("renders the 3 tabs with 'general' selected by default and passes _config to forms and switches", async () => {
    const el = await mountEditor({ show_venue: false });
    const tabs = [...el.shadowRoot.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.dataset.tab)).toEqual(["general", "appearance", "ranking_links"]);
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(tabs.map((t) => t.textContent.trim())).toEqual([
      "Général",
      "Apparence & Logos",
      "Cartes & Liens",
    ]);

    const form = formOf(el, "entity");
    expect(form).not.toBeNull();
    expect(form.data).toBe(el._config);
    expect(switchOf(el, "show_venue").checked).toBe(false);
    expect(switchOf(el, "show_match_card").checked).toBe(true);
  });

  it("switches tabs on click and via keyboard (ArrowRight, ArrowLeft, End, Home) while ignoring unrelated keys", async () => {
    const el = await mountEditor();
    const getTab = (id) => el.shadowRoot.querySelector(`[data-tab="${id}"]`);

    getTab("appearance").click();
    await el.updateComplete;
    expect(el._activeTab).toBe("appearance");
    expect(formOf(el, "color")).not.toBeNull();

    // Unrelated key does nothing
    getTab("appearance").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await el.updateComplete;
    expect(el._activeTab).toBe("appearance");

    // ArrowRight -> ranking_links
    getTab("appearance").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await el.updateComplete;
    expect(el._activeTab).toBe("ranking_links");

    // ArrowRight wraps -> general
    getTab("ranking_links").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await el.updateComplete;
    expect(el._activeTab).toBe("general");

    // ArrowLeft wraps -> ranking_links
    getTab("general").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    await el.updateComplete;
    expect(el._activeTab).toBe("ranking_links");

    // Home -> general, End -> ranking_links
    getTab("ranking_links").dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    await el.updateComplete;
    expect(el._activeTab).toBe("general");

    getTab("general").dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    await el.updateComplete;
    expect(el._activeTab).toBe("ranking_links");
  });
});

describe("card-editor.js live team preview banner & one-click repair", () => {
  it("shows an onboarding prompt when entity is empty", async () => {
    const el = await mountEditor({ entity: "" });
    const banner = el.shadowRoot.querySelector(".editor-banner-empty");
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain("Sélectionnez un capteur");

    const entityHeader = el.shadowRoot.querySelector('[data-section="entity"] .editor-section-header');
    expect(entityHeader.textContent.trim()).toBe("Équipe FFBB");
    expect(entityHeader.querySelector("ha-icon")?.getAttribute("icon")).toBe("mdi:basketball");
    expect(entityHeader.querySelector(".section-team-logo")).toBeNull();
  });

  it("displays team crest, official or custom name badge, competition • poule, rank pill, and logo @error fallback", async () => {
    const states = {
      "sensor.basket_landes_prochain_match_adversaire": {
        entity_id: "sensor.basket_landes_prochain_match_adversaire",
        state: "Bourges",
        attributes: { team_logo_url: "https://api.ffbb.app/assets/landes.avif" },
      },
      "sensor.basket_landes_poule": {
        entity_id: "sensor.basket_landes_poule",
        state: "Poule A",
        attributes: { team: "BASKET LANDES", competition: "Wonderligue", engagement_id: "eng-1" },
      },
      "sensor.basket_landes_classement": {
        entity_id: "sensor.basket_landes_classement",
        state: "2",
        attributes: {},
      },
    };

    const el = await mountEditor({ custom_team_name: "Les Landaises" }, { states });
    const banner = el.shadowRoot.querySelector(".editor-banner-team");
    expect(banner).not.toBeNull();
    expect(banner.querySelector(".banner-team-name").textContent).toBe("Les Landaises");
    expect(banner.querySelector(".banner-pill").textContent).toBe("Nom personnalisé");
    expect(banner.querySelector(".banner-subtitle").textContent).toBe("Wonderligue • Poule A");
    expect(banner.querySelector(".banner-rank").textContent).toBe("#2");

    const img = banner.querySelector(".banner-logo");
    expect(img.getAttribute("src")).toBe("https://api.ffbb.app/assets/landes.avif");
    img.dispatchEvent(new Event("error"));
    expect(img.src).toContain(DEFAULT_FALLBACK_LOGO);

    const entityHeader = el.shadowRoot.querySelector('[data-section="entity"] .editor-section-header');
    expect(entityHeader.textContent.trim()).toBe("Équipe FFBB");
    const miniLogo = entityHeader.querySelector(".section-team-logo");
    expect(miniLogo).not.toBeNull();
    expect(miniLogo.getAttribute("src")).toBe("https://api.ffbb.app/assets/landes.avif");
    miniLogo.dispatchEvent(new Event("error"));
    expect(miniLogo.src).toContain(DEFAULT_FALLBACK_LOGO);
  });

  it("falls back to standings logo, friendly_name, and hides rank pill when unranked", async () => {
    const states = {
      "sensor.club_poule": {
        entity_id: "sensor.club_poule",
        state: "unavailable",
        attributes: { friendly_name: "Mon Club Poule", engagement_id: "e9" },
      },
      "sensor.club_classement": {
        entity_id: "sensor.club_classement",
        state: "unknown",
        attributes: {
          standings: [{ engagement_id: "e9", logo_url: "https://api.ffbb.app/assets/e9.avif" }],
        },
      },
    };

    const el = await mountEditor({ entity: "sensor.club_poule" }, { states });
    const banner = el.shadowRoot.querySelector(".editor-banner-team");
    expect(banner.querySelector(".banner-team-name").textContent).toBe("Mon Club Poule");
    expect(banner.querySelector(".banner-pill")).toBeNull();
    expect(banner.querySelector(".banner-subtitle").textContent).toBe("sensor.club_poule");
    expect(banner.querySelector(".banner-rank")).toBeNull();
    expect(banner.querySelector(".banner-logo").getAttribute("src")).toBe("https://api.ffbb.app/assets/e9.avif");
  });

  it("renders a warning banner with a one-click repair button when the configured entity was renamed", async () => {
    const states = {
      "sensor.basket_landes_poule": {
        entity_id: "sensor.basket_landes_poule",
        state: "Poule A",
        attributes: {},
      },
    };
    const el = await mountEditor(
      { entity: "sensor.basket_landes_prochain_match_date_old" },
      { states },
    );

    const warnBanner = el.shadowRoot.querySelector(".editor-banner-warning");
    expect(warnBanner).not.toBeNull();
    const fixBtn = warnBanner.querySelector(".banner-fix-btn");
    expect(fixBtn).not.toBeNull();
    expect(fixBtn.textContent).toContain("sensor.basket_landes_poule");

    const listener = vi.fn();
    el.addEventListener("config-changed", listener);
    fixBtn.click();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].detail.config.entity).toBe("sensor.basket_landes_poule");
  });

  it("omits the repair button when no matching team sensor exists, and guards _applySuggestedEntity", async () => {
    const states = {
      "sensor.other_unrelated": { entity_id: "sensor.other_unrelated", state: "x", attributes: {} },
    };
    const el = await mountEditor({ entity: "sensor.unknown_team_old" }, { states });
    expect(el.shadowRoot.querySelector(".editor-banner-warning")).not.toBeNull();
    expect(el.shadowRoot.querySelector(".banner-fix-btn")).toBeNull();

    const listener = vi.fn();
    el.addEventListener("config-changed", listener);
    el._applySuggestedEntity("");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("card-editor.js Tab 1 (General), 3-card switches & smart hiding", () => {
  it("renders entity + 3 card visibility switches and match options cleanly with compact switches", async () => {
    const el = await mountEditor();
    expect(fieldNames(el, "entity")).toEqual(["entity"]);
    expect(fieldNames(el, "match_view")).toEqual(["match_card_layout", "default_match_view"]);
    expect(fieldNames(el, "match_title")).toEqual(["title", "icon"]);
    expect(switchKeys(el)).toEqual([
      "show_match_card",
      "show_stats_card",
      "show_standings_card",
      "show_title",
      "show_header",
      "show_form",
      "show_venue",
    ]);

    expect(switchOf(el, "show_match_card").disabled).toBe(true);
    expect(switchOf(el, "show_stats_card").disabled).toBe(false);
    expect(switchOf(el, "show_standings_card").disabled).toBe(false);

    const titleField = schemaOf(el, "match_title").find((f) => f.name === "title");
    expect(titleField.helper.toLowerCase()).toContain("prochain match");
  });

  it("prevents disabling the last active sub-card via switch change and toggles sub-cards", async () => {
    const el = await mountEditor();
    const listener = vi.fn();
    el.addEventListener("config-changed", listener);

    // Attempting to turn off the only active card is ignored and restores checked state
    triggerSwitch(el, "show_match_card", false);
    expect(listener).not.toHaveBeenCalled();
    expect(switchOf(el, "show_match_card").checked).toBe(true);

    // Turning on stats card emits show_stats_card: true
    triggerSwitch(el, "show_stats_card", true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].detail.config.show_stats_card).toBe(true);

    // Migrated legacy display_mode is stripped from emitted minimal config on change
    const legacyEl = await mountEditor({ display_mode: "standings" });
    const legacyListener = vi.fn();
    legacyEl.addEventListener("config-changed", legacyListener);
    triggerSwitch(legacyEl, "show_stats_card", true);
    expect(legacyListener.mock.calls[0][0].detail.config.display_mode).toBeUndefined();
    expect(legacyListener.mock.calls[0][0].detail.config.show_match_card).toBe(false);
    expect(legacyListener.mock.calls[0][0].detail.config.show_standings_card).toBe(true);
    expect(legacyListener.mock.calls[0][0].detail.config.show_stats_card).toBe(true);
  });

  it("hides title and icon when show_title is false", async () => {
    const el = await mountEditor({ show_title: false });
    expect(formOf(el, "match_title")).toBeNull();
    expect(switchOf(el, "show_title").checked).toBe(false);
  });

  it("migrates legacy display_mode: 'standings' and hides match-only options across all 3 tabs", async () => {
    const el = await mountEditor({ display_mode: "standings" });
    expect(switchKeys(el)).toEqual(["show_match_card", "show_stats_card", "show_standings_card"]);
    expect(switchOf(el, "show_match_card").checked).toBe(false);
    expect(switchOf(el, "show_standings_card").checked).toBe(true);
    expect(switchOf(el, "show_standings_card").disabled).toBe(true);
    expect(formOf(el, "match_view")).toBeNull();
    expect(el.shadowRoot.querySelector(".editor-mode-hint")).not.toBeNull();

    await switchTab(el, "appearance");
    expect(switchKeys(el)).toEqual(["show_standings_logos"]);
    expect(el.shadowRoot.querySelector(".editor-mode-hint")).not.toBeNull();

    await switchTab(el, "ranking_links");
    expect(el.shadowRoot.querySelector('[data-section="ranking"]')).toBeNull();
    expect(el.shadowRoot.querySelector('[data-section="interactions"]')).toBeNull();
    expect(fieldNames(el, "standings_card")).toEqual(["standings_title", "standings_icon"]);
    expect(switchKeys(el)).toEqual(["show_standings_logos"]);
  });

  it("hides Logo section completely when only Datas card is enabled", async () => {
    const el = await mountEditor({ show_match_card: false, show_stats_card: true, show_standings_card: false });
    expect(switchOf(el, "show_stats_card").disabled).toBe(true);

    await switchTab(el, "appearance");
    expect(el.shadowRoot.querySelector('[data-section="logo"]')).toBeNull();
    expect(switchOf(el, "colored_form")).toBeNull();
    expect(switchOf(el, "colored_stats")).not.toBeNull();
  });
});

describe("card-editor.js Tab 2 (Appearance & Logos), colored_form, colored_stats & color picker", () => {
  it("shows Identity & Colors (with colored_form/colored_stats and no helper text) + Logos sections", async () => {
    const el = await mountEditor({ accent_color: "default" });
    await switchTab(el, "appearance");

    expect(fieldNames(el, "color")).toEqual(["custom_team_name", "accent_color"]);
    expect(el.shadowRoot.querySelector(".color-picker-row")).toBeNull();
    expect(fieldNames(el, "logo")).toEqual(["logo_size"]);
    expect(switchKeys(el)).toEqual([
      "colored_form",
      "show_watermark",
      "show_calendar_logos",
      "show_standings_logos",
    ]);
    expect(switchOf(el, "colored_stats")).toBeNull();
    const coloredRow = switchOf(el, "colored_form").closest(".editor-switch-row");
    expect(coloredRow.querySelector(".editor-switch-helper")).toBeNull();
    expect(switchOf(el, "colored_form").checked).toBe(false);

    // Enables colored_stats switch when show_stats_card is true (without helper text)
    el.setConfig({ entity: "sensor.x", show_stats_card: true });
    await el.updateComplete;
    expect(switchOf(el, "colored_stats")).not.toBeNull();
    expect(switchOf(el, "colored_stats").checked).toBe(false);
    expect(switchOf(el, "colored_stats").closest(".editor-switch-row").querySelector(".editor-switch-helper")).toBeNull();

    // Hides colored_form when show_form is false
    el.setConfig({ entity: "sensor.x", show_form: false });
    await el.updateComplete;
    expect(switchOf(el, "colored_form")).toBeNull();
  });

  it("renders custom_accent_color, native color input (normalizing 3-digit & 6-digit hex), and preset swatches when accent_color is 'custom'", async () => {
    const el = await mountEditor({ accent_color: "custom", custom_accent_color: "#F60" });
    await switchTab(el, "appearance");

    expect(fieldNames(el, "color")).toEqual(["custom_team_name", "accent_color", "custom_accent_color"]);
    const colorInput = el.shadowRoot.querySelector(".color-native-input");
    expect(colorInput).not.toBeNull();
    expect(colorInput.value).toBe("#ff6600");

    // Fallback to #ff6b00 when custom_accent_color is a named CSS color or empty
    el.setConfig({ entity: "sensor.x", accent_color: "custom", custom_accent_color: "royalblue" });
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".color-native-input").value).toBe("#ff6b00");

    // Picking via native color input emits config-changed
    const listener = vi.fn();
    el.addEventListener("config-changed", listener);
    colorInput.value = "#1e88e5";
    colorInput.dispatchEvent(new Event("input"));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].detail.config.custom_accent_color).toBe("#1e88e5");

    // Clicking a preset swatch emits config-changed and marks active when set
    el.setConfig({ entity: "sensor.x", accent_color: "custom", custom_accent_color: "#e53935" });
    await el.updateComplete;
    const activeSwatch = el.shadowRoot.querySelector(".color-swatch.active");
    expect(activeSwatch?.getAttribute("title")).toBe("#e53935");

    const navySwatch = el.shadowRoot.querySelector('.color-swatch[title="#1a237e"]');
    navySwatch.click();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls[1][0].detail.config.custom_accent_color).toBe("#1a237e");

    // Guard when _config is unset
    const Editor = customElements.get("ffbb-tracker-card-editor");
    const bare = new Editor();
    expect(() => bare._setCustomColor("#000000")).not.toThrow();
  });
});

describe("card-editor.js Tab 3 (Cards & Links) & grouped interactions", () => {
  it("renders Ranking and Interactions sections by default, and reveals Datas/Standings sections when enabled", async () => {
    const el = await mountEditor();
    await switchTab(el, "ranking_links");

    expect(fieldNames(el, "ranking")).toEqual(["rank_badge_style"]);
    expect(formOf(el, "stats_card")).toBeNull();
    expect(formOf(el, "standings_card")).toBeNull();
    expect(fieldNames(el, "interactions")).toEqual(["logo_click_action"]);
    expect(switchKeys(el)).toEqual(["show_rank", "standings_popup_detailed", "disable_external_links"]);

    // show_rank: false hides rank_badge_style and standings_popup_detailed
    el.setConfig({ entity: "sensor.x", show_rank: false });
    await el.updateComplete;
    expect(formOf(el, "ranking")).toBeNull();
    expect(switchKeys(el)).toEqual(["show_rank", "disable_external_links"]);

    // show_stats_card + show_standings_card reveals all sections
    el.setConfig({ entity: "sensor.x", show_stats_card: true, show_standings_card: true });
    await el.updateComplete;
    expect(fieldNames(el, "stats_card")).toEqual(["stats_title", "stats_icon"]);
    expect(fieldNames(el, "standings_card")).toEqual(["standings_title", "standings_icon"]);
    expect(switchKeys(el)).toEqual([
      "show_rank",
      "standings_popup_detailed",
      "show_stats_details",
      "show_standings_logos",
      "disable_external_links",
    ]);
  });

  it("groups logo_click_action with disable_external_links and syncs them bidirectionally", async () => {
    const el = await mountEditor({ logo_click_action: "more-info", disable_external_links: false });
    await switchTab(el, "ranking_links");

    const disableRow = switchOf(el, "disable_external_links").closest(".editor-switch-row");
    expect(disableRow.querySelector(".editor-switch-label").textContent).toBe("Désactiver les liens externes");
    expect(disableRow.querySelector(".editor-switch-helper").textContent).toContain("Google Maps");

    const listener = vi.fn();
    el.addEventListener("config-changed", listener);

    // Turning disable_external_links ON forces logo_click_action to 'none'
    triggerSwitch(el, "disable_external_links", true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].detail.config.logo_click_action).toBe("none");
    expect(listener.mock.calls[0][0].detail.config.disable_external_links).toBe(true);

    // While disable_external_links is ON: stored 'team_url' maps to 'none' in formData, 'team_url' stays selectable
    const activeEl = await mountEditor({ disable_external_links: true });
    await switchTab(activeEl, "ranking_links");
    const activeForm = formOf(activeEl, "interactions");
    expect(activeForm.data.logo_click_action).toBe("none");

    const logoActionField = activeForm.schema.find((f) => f.name === "logo_click_action");
    expect(logoActionField.selector.select.options.map((o) => o.value)).toEqual(["none", "team_url", "more-info"]);

    const listener2 = vi.fn();
    activeEl.addEventListener("config-changed", listener2);

    // Picking 'more-info' keeps disable_external_links: true
    activeForm.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: { ...activeEl._config, logo_click_action: "more-info" } },
      }),
    );
    expect(listener2.mock.calls[0][0].detail.config.logo_click_action).toBe("more-info");
    expect(listener2.mock.calls[0][0].detail.config.disable_external_links).toBe(true);

    // Re-selecting 'team_url' turns disable_external_links back OFF (both are defaults, so omitted from minimal YAML)
    activeForm.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: { ...activeEl._config, logo_click_action: "team_url" } },
      }),
    );
    expect(listener2.mock.calls[1][0].detail.config.logo_click_action).toBeUndefined();
    expect(listener2.mock.calls[1][0].detail.config.disable_external_links).toBeUndefined();
  });
});

describe("card-editor.js _valueChanged() & multi-form isolation", () => {
  it("does nothing when _config, hass, or detail.value is missing", async () => {
    const Editor = customElements.get("ffbb-tracker-card-editor");
    const bare = new Editor();
    const spy = vi.fn();
    bare.addEventListener("config-changed", spy);

    bare.hass = { locale: { language: "fr-FR" } };
    bare._valueChanged({ detail: { value: { show_venue: false } } });

    const noHass = new Editor();
    noHass.setConfig({ entity: "sensor.x" });
    noHass.addEventListener("config-changed", spy);
    noHass._valueChanged({ detail: { value: { show_venue: false } } });

    const mounted = await mountEditor();
    mounted.addEventListener("config-changed", spy);
    mounted._valueChanged({});
    mounted._valueChanged({ detail: {} });

    expect(spy).not.toHaveBeenCalled();
  });

  it("isolates each section's ha-form so clearing or editing one section never wipes text fields on other tabs", async () => {
    const el = await mountEditor({
      title: "Mon Titre",
      custom_team_name: "Basket Landes",
      standings_title: "Classement Poule A",
      disable_external_links: true,
    });
    await switchTab(el, "appearance");

    let received = null;
    el.addEventListener("config-changed", (ev) => {
      received = ev.detail.config;
    });

    // Simulate ha-form in the 'color' section omitting custom_team_name (user cleared it)
    // AND omitting fields from other tabs: only custom_team_name should clear to ""!
    const colorForm = formOf(el, "color");
    colorForm.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: { accent_color: "theme" } },
      }),
    );

    expect(received.custom_team_name).toBeUndefined();
    expect(received.accent_color).toBe("theme");
    expect(received.title).toBe("Mon Titre");
    expect(received.standings_title).toBe("Classement Poule A");
    expect(received.entity).toBe("sensor.basket_landes_prochain_match_adversaire");
    expect(received.disable_external_links).toBe(true);
    // Default values are stripped to keep dashboard YAML minimal
    expect(received.show_title).toBeUndefined();
    expect(received.logo_size).toBeUndefined();
  });

  it("supports nested schema recursion in _schemaFieldNames()", () => {
    const Editor = customElements.get("ffbb-tracker-card-editor");
    const el = new Editor();
    const names = el._schemaFieldNames([
      { name: "a" },
      { schema: [{ name: "b" }, {}] },
    ]);
    expect([...names]).toEqual(["a", "b"]);
  });

  it("supports direct legacy _valueChanged(ev) calls without activeSchema", async () => {
    const el = await mountEditor({ show_standings_card: true, standings_icon: "mdi:trophy" });
    let receivedConfig = null;
    el.addEventListener("config-changed", (ev) => {
      receivedConfig = ev.detail.config;
    });

    el._valueChanged({ detail: { value: { show_rank: true } } });
    expect(receivedConfig.entity).toBe("");
    expect(receivedConfig.standings_icon).toBe("");

    el._valueChanged({ detail: { value: { entity: "sensor.other", title: "Titre" } } });
    expect(receivedConfig.entity).toBe("sensor.other");
    expect(receivedConfig.title).toBe("Titre");

    el._valueChanged({ detail: { value: { entity: "sensor.other", disable_external_links: true } } });
    expect(receivedConfig.disable_external_links).toBe(true);
    expect(receivedConfig.logo_click_action).toBe("none");
  });
});

describe("targeted coverage: computeLabel, computeHelper, willUpdate, _customColorHelper", () => {
  it("ha-form's computeLabel and computeHelper work as expected", async () => {
    const el = await mountEditor();
    const form = formOf(el, "entity");
    expect(form.computeLabel({ label: "Explicit label", title: "Title" })).toBe("Explicit label");
    expect(form.computeLabel({ title: "Title only" })).toBe("Title only");
    expect(form.computeHelper({ helper: "Some helper text" })).toBe("Some helper text");
    expect(form.computeHelper({})).toBeUndefined();
  });

  it("willUpdate() re-resolves translations only when hass changes to a different language", async () => {
    const el = await mountEditor();
    const before = el._t("editor.display_mode", "Display");

    el.hass = { ...el.hass };
    await el.updateComplete;
    expect(el._t("editor.display_mode", "Display")).toBe(before);

    el.setConfig({ entity: "sensor.basket_landes_prochain_match_adversaire", logo_size: "large" });
    await el.updateComplete;
    expect(el._t("editor.display_mode", "Display")).toBe(before);

    el.hass = { ...el.hass, locale: { language: "en" } };
    await el.updateComplete;
    expect(el._t("editor.display_mode", "Display")).not.toBe(before);
  });

  it("_customColorHelper() warns only on invalid non-empty colors and handles unset _config", async () => {
    const Editor = customElements.get("ffbb-tracker-card-editor");
    const bare = new Editor();
    expect(bare._customColorHelper()).not.toContain("⚠");

    const realCSS = globalThis.CSS;
    vi.stubGlobal("CSS", undefined);
    const invalid = await mountEditor({ accent_color: "custom", custom_accent_color: "bleu" });
    await switchTab(invalid, "appearance");
    vi.stubGlobal("CSS", realCSS);

    const valid = await mountEditor({ accent_color: "custom", custom_accent_color: "#ff6b00" });
    await switchTab(valid, "appearance");

    const helperOf = (el) => schemaOf(el, "color").find((f) => f.name === "custom_accent_color")?.helper;
    expect(helperOf(invalid)).toContain("⚠");
    expect(helperOf(valid)).not.toContain("⚠");
  });
});
