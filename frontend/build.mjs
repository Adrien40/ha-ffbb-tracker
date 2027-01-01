// Bundles the card into a single, self-contained dist/ha-ffbb-tracker-card.js.
//
// Why this exists: ha-ffbb-tracker-card.js, card-editor.js, lit.js,
// config-defaults.js, pure.js and translations.js used to be shipped as
// separate files. A static `import "./lit.js"` (or config-defaults.js,
// translations.js, pure.js) cannot carry a cache-busting `?v=` query
// string -- the ES module spec requires a static import specifier to be a
// literal string. So after a HACS update, the browser could keep serving a
// stale cached copy of one of those files alongside a fresh copy of the
// others, producing exactly the "works after a hard cache clear, breaks
// again next update" symptom. Bundling everything into one file means
// there is only one thing for the browser to cache: either the whole card
// is fresh, or the whole card is stale, never a mismatched mix.
//
// translations/*.json are statically imported by translations.js (see
// that file), so esbuild inlines their content straight into the bundle
// above -- there's no separate translations/ asset to ship or to
// cache-bust at runtime.
import esbuild from "esbuild";
import { cp, rm, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(rootDir, "../custom_components/ffbb_tracker/www");
const watch = process.argv.includes("--watch");

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

const buildOptions = {
  entryPoints: [resolve(rootDir, "src/ha-ffbb-tracker-card.js")],
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  outfile: resolve(outDir, "ha-ffbb-tracker-card.js"),
  legalComments: "none",
};

// brand/ (icon.png, used as the fallback team logo, see DEFAULT_FALLBACK_LOGO in
// src/pure.js) is copied next to the bundle in custom_components/ffbb_tracker/www/brand/.
async function copyStaticAssets() {
  const brandSrc = resolve(rootDir, "brand");
  if (existsSync(brandSrc)) {
    await cp(brandSrc, resolve(outDir, "brand"), { recursive: true });
  }
}

if (watch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  await copyStaticAssets();
  console.log("Watching src/ for changes...");
} else {
  await esbuild.build(buildOptions);
  await copyStaticAssets();
  console.log("Build complete: custom_components/ffbb_tracker/www/ha-ffbb-tracker-card.js (+ brand/)");
}
