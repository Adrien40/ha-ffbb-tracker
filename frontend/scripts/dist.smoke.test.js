// Smoke test of the shipped bundle. Unlike the unit tests (which import
// src/), this loads dist/ha-ffbb-tracker-card.js exactly as Home Assistant
// does, so it catches bundling regressions: a leftover import, a missing
// dependency, an element that is not registered, or a stale version.
import { describe, it, expect, beforeAll } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wwwDir = resolve(root, "../custom_components/ffbb_tracker/www");
const distPath = resolve(wwwDir, "ha-ffbb-tracker-card.js");
const packageVersion = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;

// The bundle is a single self-contained file; keep an eye on its weight.
const MAX_BUNDLE_BYTES = 200 * 1024;

describe("dist/ha-ffbb-tracker-card.js", () => {
  it("exists (run `npm run build` first)", () => {
    expect(existsSync(distPath)).toBe(true);
  });

  const source = existsSync(distPath) ? readFileSync(distPath, "utf8") : "";

  it("stays within the size budget", () => {
    expect(statSync(distPath).size).toBeLessThan(MAX_BUNDLE_BYTES);
  });

  it("contains the current version", () => {
    expect(source).toContain(packageVersion);
  });

  it("is self-contained: no static import and no dynamic import", () => {
    expect(source).not.toMatch(/(^|[;}\n])\s*import\s*[\w*{"']/);
    expect(source).not.toContain("import(");
  });

  it("contains no reference to a remote module", () => {
    expect(source).not.toMatch(/from\s*["']https?:/);
  });

  it("ships the fallback brand assets alongside the bundle", () => {
    expect(existsSync(resolve(wwwDir, "brand/icon.png"))).toBe(true);
  });
});

describe("dist bundle evaluated like Home Assistant does", () => {
  beforeAll(async () => {
    await import(pathToFileURL(distPath).href);
  });

  it("registers the card and its editor", () => {
    expect(customElements.get("ffbb-tracker-card")).toBeDefined();
    expect(customElements.get("ffbb-tracker-card-editor")).toBeDefined();
  });

  it("registers a card picker entry", () => {
    const entry = window.customCards.find((c) => c.type === "ffbb-tracker-card");
    expect(entry).toBeDefined();
    expect(entry.preview).toBe(true);
  });

  it("renders a card from a minimal configuration without crashing", async () => {
    const el = new (customElements.get("ffbb-tracker-card"))();
    el.setConfig({ entity: "sensor.ffbb_prochain_match" });
    el.hass = {
      language: "en",
      states: {
        "sensor.ffbb_prochain_match": {
          state: "unknown",
          attributes: {},
        },
      },
    };
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.shadowRoot).not.toBeNull();
    expect(el.shadowRoot.innerHTML.trim()).not.toBe("");
    el.remove();
  });
});
