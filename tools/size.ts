// Bundle-size and module-graph measurement (BUILD_AND_DISTRIBUTION.md section 10). Builds every fixture in
// tests/size/fixtures with the production pipeline (Rolldown for JavaScript, Lightning CSS for CSS), measures
// minified, gzip (level 9), and Brotli (quality 11) bytes, records the module list of every chunk, and fails if a
// standard fixture contains a glass module, experiment code, a GPU API reference, or glass CSS, if the loader
// fixture's entry chunk contains the engine, if the engine chunk contains motion or a backend, if a behavior contains a module it
// does not need (tabs with modal code, a navbar with toasts), or if an unused export is not tree-shaken. Sizes are compared with the accepted ones and the budgets of tests/size/budgets.json (D-87); the
// check fails when a size exceeds its budget or grew beyond the margin.
// Usage: node tools/size.ts [--accept] (after pnpm run build). Writes artifacts/verification/size-report.{json,md};
// `--accept` takes the measured sizes as the accepted ones.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import browserslist from "browserslist";
import { browserslistToTargets, bundleAsync, transform } from "lightningcss";
import { rolldown } from "rolldown";
import { checkMarkup, importCss, selectCss, type ClassManifest, type DesignPack } from "../packages/css/src/select.ts";
import { build as buildTailwind } from "../packages/tailwind/tests/compile.ts";
import { accept, evaluate, failures, table, type BudgetFile } from "./size-budgets.ts";

/** Glass in a stylesheet. A component reading a pack's backdrop slot (D-113) is not glass: Standard leaves it unset. */
const GLASS_RULES =
  /backdrop-filter(?!:\s*var\(--ab-surface-[a-z]+-backdrop,\s*\))|--ab-private-glass|--ab-private-in-glass|data-material/;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = join(ROOT, "tests", "size", "fixtures");
const BUILD = join(ROOT, "tests", "size", ".build");
const TARGETS = browserslistToTargets(browserslist("baseline widely available with downstream"));
const requireFromFixtures = createRequire(join(ROOT, "tests", "size", "package.json"));

/** Fixtures allowed to contain glass code (lite CSS, the loader); every other fixture is standard-only. */
const GLASS_FIXTURES = new Set(["glass-lite", "glass-loader", "glass-webgl"]);
/** Fixtures whose entry chunk may contain the loader but no engine module (BUILD_AND_DISTRIBUTION.md 8.1). */
const LOADER_FIXTURES = new Set(["glass-loader", "glass-webgl"]);
/** The only fixture that may reference WebGL: in its lazy backend chunk, and in the descriptor's capability check. */
const WEBGL_FIXTURE = "glass-webgl";
const REPORT_DIR = join(ROOT, "artifacts", "verification");
const BUDGETS = join(ROOT, "tests", "size", "budgets.json");
/** Modules a fixture must not contain, although the entry it imports from exports them (tree shaking). */
const TREE_SHAKEN: Record<string, RegExp> = {
  "core-root": /@abgin\/core\/dist\/(lifecycle|scheduler)\.js$/,
  "ui-single":
    /@abgin\/ui\/dist\/(announce|behavior|direction|keyboard)\.js$|@abgin\/core\/dist\/(scheduler|features)\.js$/,
};

interface Sizes {
  min: number;
  gzip: number;
  brotli: number;
}
interface Chunk extends Sizes {
  file: string;
  kind: "entry" | "lazy";
  modules: string[];
}
interface FixtureResult {
  name: string;
  css: Sizes | null;
  js: Chunk[];
  violations: string[];
}

function measure(code: string): Sizes {
  const buffer = Buffer.from(code);
  return {
    min: buffer.length,
    gzip: gzipSync(buffer, { level: 9 }).length,
    brotli: brotliCompressSync(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
  };
}

/** Workspace-relative module id with the package name in place of its path (`@abgin/core/dist/config.js`). */
function moduleName(id: string): string {
  if (id.startsWith("\0")) return `virtual:${id.slice(1)}`;
  const path = relative(ROOT, id.replace(/\?.*$/, "")).replaceAll("\\", "/");
  return path.replace(/^packages\/([^/]+)\//, "@abgin/$1/").replace(/^tests\/size\/fixtures\//, "fixture:");
}

async function buildJs(name: string, entry: string): Promise<Chunk[]> {
  const bundle = await rolldown({ input: entry, platform: "browser", logLevel: "warn" });
  const { output } = await bundle.write({
    dir: join(BUILD, name),
    format: "esm",
    minify: true,
    entryFileNames: "[name].js",
    chunkFileNames: "[name]-[hash].js",
  });
  await bundle.close();
  return output
    .filter((o) => o.type === "chunk")
    .map((chunk) => ({
      file: chunk.fileName,
      kind: chunk.isEntry ? "entry" : "lazy",
      // Modules of which something is left after tree shaking.
      modules: chunk.moduleIds
        .filter((id) => (chunk.modules[id]?.renderedLength ?? 1) > 0)
        .map(moduleName)
        .sort(),
      ...measure(chunk.code),
    }));
}

async function buildCss(name: string, entry: string): Promise<{ sizes: Sizes; code: string }> {
  const { code } = await bundleAsync({
    filename: entry,
    minify: true,
    targets: TARGETS,
    resolver: {
      resolve(specifier: string, from: string): string {
        return specifier.startsWith(".")
          ? resolvePath(dirname(from), specifier)
          : requireFromFixtures.resolve(specifier);
      },
    },
  });
  const css = code.toString();
  mkdirSync(join(BUILD, name), { recursive: true });
  writeFileSync(join(BUILD, name, "entry.css"), css);
  return { sizes: measure(css), code: css };
}

// The showcase (D-113) is an application: no package and no fixture may hold its code.
const SHOWCASE_MODULE = /apps\/showcase\/|@abgin\/showcase/;
const SHOWCASE_RULES = /\.scene-body\b|\.closeups\b/;

rmSync(BUILD, { recursive: true, force: true });
const results: FixtureResult[] = [];
for (const name of readdirSync(FIXTURES).sort()) {
  const dir = join(FIXTURES, name);
  const violations: string[] = [];
  const standardOnly = !GLASS_FIXTURES.has(name);
  let css: Sizes | null = null;
  let js: Chunk[] = [];
  if (existsSync(join(dir, "entry.css"))) {
    const built = await buildCss(name, join(dir, "entry.css"));
    css = built.sizes;
    if (standardOnly && GLASS_RULES.test(built.code)) {
      violations.push(`${name}: standard CSS contains glass rules`);
    }
    if (SHOWCASE_RULES.test(built.code)) violations.push(`${name}: CSS contains showcase rules`);
  }
  if (existsSync(join(dir, "entry.ts"))) {
    js = await buildJs(name, join(dir, "entry.ts"));
    for (const chunk of js) {
      for (const id of chunk.modules) {
        if (/^experiments\//.test(id) || SHOWCASE_MODULE.test(id) || (standardOnly && /@abgin\/glass/.test(id)))
          violations.push(`${name}: ${chunk.file} contains ${id}`);
        if (
          LOADER_FIXTURES.has(name) &&
          chunk.kind === "entry" &&
          /@abgin\/glass\/dist\/(?!loader\.js|webgl\.js)/.test(id)
        )
          violations.push(`${name}: the entry chunk contains the engine module ${id}`);
      }
    }
    if (
      LOADER_FIXTURES.has(name) &&
      !js.some((c) => c.kind === "lazy" && c.modules.some((m) => m.endsWith("/engine.js")))
    )
      violations.push(`${name}: the engine is not a separate lazy chunk`);
    const chunkOf = (module: string): Chunk | undefined =>
      js.find((c) => c.modules.some((m) => m.endsWith(`/${module}`)));
    if (name === WEBGL_FIXTURE && chunkOf("webgl-backend.js")?.kind !== "lazy")
      violations.push(`${name}: the WebGL backend is not a separate lazy chunk`);
    if (LOADER_FIXTURES.has(name)) {
      // Motion and backends are optional: each is a chunk of its own (D-85).
      const parts = ["engine.js", "motion-scene.js", ...(name === WEBGL_FIXTURE ? ["webgl-backend.js"] : [])];
      const chunks = parts.map(chunkOf);
      if (chunks.some((c) => c?.kind !== "lazy") || new Set(chunks).size !== parts.length)
        violations.push(`${name}: ${parts.join(", ")} are not separate lazy chunks`);
      for (const m of ["glass/dist/motion.js", "glass/dist/gestures.js"])
        if (chunkOf(m) !== chunkOf("motion-scene.js")) violations.push(`${name}: ${m} is not in the motion chunk`);
    }
    const unwanted = TREE_SHAKEN[name];
    if (unwanted)
      for (const chunk of js)
        for (const id of chunk.modules)
          if (unwanted.test(id)) violations.push(`${name}: ${chunk.file} contains ${id}, which nothing uses`);
  }
  if (existsSync(join(BUILD, name))) {
    for (const file of readdirSync(join(BUILD, name)).filter((f) => f.endsWith(".js"))) {
      const text = readFileSync(join(BUILD, name, file), "utf8");
      if (standardOnly && /webgl|webgpu|getContext\(|requestAdapter/i.test(text))
        violations.push(`${name}: ${file} references a GPU API`);
      // Only the WebGL fixture may reference WebGL, and only its lazy backend chunk may create a context or carry
      // shader source; its entry chunk holds the descriptor's capability check alone. No fixture uses WebGPU.
      const chunk = js.find((c) => c.file === file);
      if (/webgpu|requestAdapter/i.test(text)) violations.push(`${name}: ${file} references WebGPU`);
      if (name !== WEBGL_FIXTURE && /webgl/i.test(text)) violations.push(`${name}: ${file} references WebGL`);
      if (name === WEBGL_FIXTURE && chunk?.kind === "entry" && /getContext\(|#version 300 es|createShader/.test(text))
        violations.push(`${name}: ${file} creates a context or holds shader source in the entry chunk`);
    }
  }
  results.push({ name, css, js, violations });
}

/**
 * Component CSS, from the published registry (D-88): every component alone, its glass rules, and two applications whose CSS
 * class discovery selects. Entry files are generated; what is imported is what a package user imports.
 */
interface ComponentSize {
  name: string;
  standard: Sizes;
  glass: Sizes | null;
}
async function generated(name: string, css: string): Promise<{ sizes: Sizes; code: string }> {
  const dir = join(BUILD, "generated");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}.css`);
  writeFileSync(file, css);
  return buildCss(`generated-${name}`, file);
}
const published = (file: string): unknown =>
  JSON.parse(readFileSync(requireFromFixtures.resolve(`@abgin/css/${file}`), "utf8"));
/** Files of @abgin/css by their path in it; full import paths (Glass, in @abgin/styles) as they are. */
const imports = (...files: string[]): string =>
  files.map((f) => `@import "${f.startsWith("@") ? f : `@abgin/css/${f}`}";\n`).join("");
/** Glass, a style of @abgin/styles: its base and a patch for some components. */
const glassPack = (
  JSON.parse(readFileSync(requireFromFixtures.resolve("@abgin/styles/styles.json"), "utf8")) as {
    designs: Record<string, DesignPack>;
  }
).designs["glass"];
if (!glassPack) throw new Error("@abgin/styles has no Glass");
const registry = (published("components.json") as { components: { name: string; optional?: true }[] }).components.map(
  (c) => ({ ...c, glass: glassPack.patches?.[c.name] ?? null }),
);
const classes = published("classes.json") as ClassManifest;
const bare = (await generated("empty", imports("tokens.css", "base.css"))).sizes;
const bareGlass = (await generated("empty-glass", imports("tokens.css", "base.css", glassPack.css))).sizes;
/** A CSS-only design pack (D-113): the Legible test pack stands for any pack without patches. */
const pack = (
  await generated("pack-legible", readFileSync(join(ROOT, "tests", "packs", "legible", "legible.css"), "utf8"))
).sizes;
/** The styles of @abgin/styles: each whole style in one file, and the optional motion engine they share. */
const STYLES = join(ROOT, "packages", "styles", "dist");
const styleNames = Object.keys(
  (JSON.parse(readFileSync(join(STYLES, "styles.json"), "utf8")) as { designs: Record<string, unknown> }).designs,
);
const styleSizes: { name: string; css: Sizes }[] = [];
for (const name of styleNames) {
  const css = (await generated(`style-${name}`, readFileSync(join(STYLES, `${name}.css`), "utf8"))).sizes;
  styleSizes.push({ name, css });
}
/**
 * Each style in its parts (LOOK_CONTRACT.md section 6): the core every page of it loads, the core of its fixed build, and
 * one slice per component, which a page loads only with that component. The core, the fixed core and the largest slice
 * each have a budget (`style-<name>-core`, `-fixed-core`, `-largest-slice`).
 */
interface StyleParts {
  readonly name: string;
  readonly core: number;
  readonly fixedCore: number | null;
  readonly slices: Readonly<Record<string, number>>;
  readonly largestSlice: { readonly component: string; readonly brotli: number } | null;
}
const stylePacks = (
  JSON.parse(readFileSync(join(STYLES, "styles.json"), "utf8")) as { designs: Record<string, DesignPack> }
).designs;
const styleFile = (path: string): string => readFileSync(join(STYLES, path.replace(/^@abgin\/styles\//, "")), "utf8");
const styleParts: StyleParts[] = [];
for (const [name, design] of Object.entries(stylePacks)) {
  const brotli = async (id: string, path: string): Promise<number> =>
    (await generated(`style-${name}-${id}`, styleFile(path))).sizes.brotli;
  const slices: Record<string, number> = {};
  for (const [component, path] of Object.entries(design.patches ?? {}))
    slices[component] = await brotli(`slice-${component}`, path);
  const largest = Object.entries(slices).sort((a, b) => b[1] - a[1])[0];
  styleParts.push({
    name,
    core: await brotli("core", design.css),
    fixedCore: design.fixed ? await brotli("fixed-core", design.fixed.css) : null,
    slices,
    largestSlice: largest ? { component: largest[0], brotli: largest[1] } : null,
  });
}
const styleEngine = await (async (): Promise<number> => {
  const engineFile = join(STYLES, "engine.js");
  const entry = join(BUILD, "generated", "style-engine.js");
  writeFileSync(
    entry,
    `import { start } from ${JSON.stringify(engineFile.replaceAll("\\", "/"))};\nglobalThis.app = start;\n`,
  );
  return (await buildJs("generated-style-engine", entry)).reduce((a, c) => a + c.brotli, 0);
})();
const minus = (a: Sizes, b: Sizes): Sizes => ({
  min: a.min - b.min,
  gzip: a.gzip - b.gzip,
  brotli: a.brotli - b.brotli,
});
const componentSizes: ComponentSize[] = [];
const componentViolations: string[] = [];
for (const c of registry) {
  const own = await generated(c.name, imports("tokens.css", "base.css", `components/${c.name}.css`));
  if (GLASS_RULES.test(own.code)) componentViolations.push(`components/${c.name}.css contains glass rules`);
  // Importing one component brings the classes of that component and of no other. Conditions (`:where(.btn)`) define nothing.
  let selectors = own.code;
  while (/\([^()]*\)/.test(selectors)) selectors = selectors.replace(/\([^()]*\)/g, "");
  const others = Object.entries(classes.components).filter(([name]) => name !== c.name);
  for (const [name, entry] of others)
    for (const cls of entry.classes)
      if (new RegExp(String.raw`\.${cls}\s*[{,]`).test(selectors))
        componentViolations.push(`components/${c.name}.css defines .${cls} of ${name}`);
  const glass = c.glass
    ? (
        await generated(
          `${c.name}-glass`,
          imports("tokens.css", "base.css", glassPack.css, `components/${c.name}.css`, c.glass),
        )
      ).sizes
    : null;
  const standardOnGlass = c.glass
    ? (await generated(`${c.name}-both`, imports("tokens.css", "base.css", glassPack.css, `components/${c.name}.css`)))
        .sizes
    : null;
  componentSizes.push({
    name: c.name,
    standard: minus(own.sizes, bare),
    glass: glass && standardOnGlass ? minus(glass, standardOnGlass) : null,
  });
}
/** Applications: their markup decides what is imported (`@abgin/css/select`). */
const APPLICATIONS: Record<string, string> = {
  form: `<div class="field"><label class="field-label" for="a">A</label><input class="input" id="a"><p class="field-error">E</p></div>
    <textarea class="textarea"></textarea><select class="select"></select><label class="field-inline"><input class="checkbox" type="checkbox"><input class="radio" type="radio"><input class="toggle" type="checkbox"></label>
    <input class="range" type="range"><button class="btn btn-primary">Save</button>`,
  dashboard: `<article class="card"><div class="card-body"><h3 class="card-title">T</h3><span class="badge badge-success">B</span></div></article>
    <div class="table-scroll"><table class="table"></table></div><div class="alert alert-info">A</div><progress class="progress"></progress><a class="link">L</a><button class="btn">C</button>`,
  workspace: `<nav class="navbar"><a class="navbar-brand">A</a><ul class="navbar-items"><li><a class="navbar-link">B</a></li></ul></nav>
    <div class="tabs"><div class="tabs-list"><button class="tab">T</button></div><div class="tabs-panel">P</div></div>
    <div class="dropdown"><button class="btn">M</button><div class="dropdown-menu"><ul class="menu"><li><a class="menu-item">I</a></li></ul></div></div>
    <dialog class="modal"><div class="modal-box"><h2 class="modal-title">T</h2><div class="modal-actions"></div></div></dialog><div class="toast-region"></div>`,
};
interface ApplicationSize {
  name: string;
  components: readonly string[];
  standard: Sizes;
  glass: Sizes;
}
const applicationSizes: ApplicationSize[] = [];
for (const [name, markup] of Object.entries(APPLICATIONS)) {
  const sources = [{ name: "page.html", text: markup }];
  const selection = selectCss({ manifest: classes, sources, languages: [] });
  const standard = await generated(`app-${name}`, importCss(selection));
  const withGlass = await generated(
    `app-${name}-glass`,
    importCss(selectCss({ manifest: classes, sources, designs: { glass: glassPack }, languages: ["glass"] })),
  );
  for (const missing of checkMarkup({ manifest: classes, css: standard.code, markup: sources }))
    componentViolations.push(`${name}: .${missing.token} is used and not defined`);
  applicationSizes.push({ name, components: selection.components, standard: standard.sizes, glass: withGlass.sizes });
}

/**
 * Behaviors (D-93): what an application bundles for one of them, and nothing else. The modules of `@abgin/ui` each may contain,
 * besides the lifecycle and configuration of `@abgin/core`. `together` takes the first measures of a page in one go, for the
 * ones that measure as they start. `number` writes a number for people to read.
 */
const FOCUS = ["focus", "keyboard", "direction"];
/** The export of a behavior module: `context-menu` exports `contextMenu`. */
const exportOf = (module: string): string => module.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
const BEHAVIORS: Record<string, readonly string[]> = {
  tabs: ["tabs", "behavior", "together", ...FOCUS],
  toolbar: ["toolbar", "behavior", "together", ...FOCUS],
  dropdown: ["dropdown", "behavior", "menu", "overlay", "position", "together", ...FOCUS],
  combobox: ["combobox", "behavior", "number", "enter", "position", "direction", "reveal"],
  command: ["command", "behavior", "dialog", "overlay", "focus", "live-region", "reveal"],
  "context-menu": ["context-menu", "behavior", "menu", "overlay", "position", "together", ...FOCUS],
  popover: ["popover", "behavior", "overlay", "position", "focus", "direction"],
  tooltip: ["tooltip", "behavior", "overlay", "position", "focus", "direction"],
  modal: ["modal", "dialog", "behavior", "overlay", "focus"],
  drawer: ["drawer", "dialog", "behavior", "overlay", "focus"],
  sheet: ["sheet", "dialog", "behavior", "overlay", "focus"],
  toast: ["toast", "focus"],
  sidebar: ["sidebar", "behavior", "position", "direction"],
  tabbar: ["tabbar", "behavior"],
  appbar: ["appbar", "behavior"],
  toggle: ["toggle", "behavior", "direction"],
  stepper: ["stepper", "behavior", "live-region"],
  picker: ["picker", "behavior"],
  calendar: ["calendar", "behavior", "enter", "direction"],
  // The calendar and the typing format load later, when a field needs them; js-date-field counts what loads first.
  "date-field": [
    "date-field",
    "behavior",
    "enter",
    "position",
    "direction",
    "calendar",
    "input-format",
    "input-format-date",
    "input-format-mask",
    "input-format-number",
    // The format of numbers steps them as the stepper does; a date field never loads it.
    "stepper",
  ],
  meter: ["meter", "behavior"],
  knob: ["knob", "behavior", "enter", "fraction"],
  // The knob itself is counted above: a page mounts both.
  "knob-menu": ["knob-menu", "behavior", "enter", "direction", "fraction"],
  loader: ["loader", "behavior"],
  // A newly shown error is read out.
  field: ["field", "behavior", "announce", "live-region"],
  "input-group": ["input-group", "behavior", "enter", "announce", "live-region"],
  // Codes in groups load the typing format later, only where a code has groups; js-code-entry counts what loads first.
  "code-entry": [
    "code-entry",
    "behavior",
    "enter",
    "input-format",
    "input-format-date",
    "input-format-mask",
    "input-format-number",
    "stepper",
  ],
  carousel: ["carousel", "behavior", "direction", "together"],
  "page-control": ["page-control", "behavior", "direction"],
  refresh: ["refresh", "behavior"],
  tree: ["tree", "behavior", "together", ...FOCUS],
  "data-table": ["data-table", "behavior", "number", "announce", "together", "direction"],
  "file-input": ["file-input", "behavior"],
  "color-field": ["color-field", "behavior", "enter"],
  screen: ["screen", "behavior", "direction"],
  swipe: ["swipe", "behavior"],
  "theme-switch": ["theme-switch", "behavior"],
  countdown: ["countdown", "behavior"],
  compare: ["compare", "behavior", "enter", "fraction"],
  cropper: ["cropper", "behavior", "announce", "live-region", "region"],
  // The cropper itself is counted above: it loads when people reach for the field.
  "crop-field": ["crop-field", "behavior", "cropper", "announce", "live-region", "region"],
  composer: ["composer", "behavior"],
  voice: ["voice", "behavior", "direction"],
  "voice-recorder": ["voice-recorder", "voice", "behavior", "direction"],
  beads: ["beads", "behavior", "direction", "focus"],
  "display-text": ["display-text", "behavior"],
  fog: ["fog", "fog-shaders", "letters", "behavior", "direction"],
  handwriting: ["handwriting", "letters", "behavior", "direction"],
  "sidebar-parts": ["sidebar-parts", "reading", "behavior"],
  toc: ["toc", "reading", "behavior"],
  "show-after": ["showAfter", "behavior"],
  "smooth-scroll": ["smooth-scroll", "behavior"],
  "glass-tint": ["glass-tint", "behavior", "picture"],
  menubar: ["menubar", "behavior", "menu", "direction", "overlay", "together", ...FOCUS],
  "theme-behind": ["theme-behind", "behavior", "picture", "theme-pair"],
  "window-bar": ["window-bar", "behavior"],
  dock: ["dock", "behavior"],
  masonry: ["masonry", "behavior"],
  split: ["split", "behavior", "direction", "focus", "together"],
  "file-tabs": [
    "file-tabs",
    "tabs",
    "sortable",
    "split",
    "behavior",
    "direction",
    "announce",
    "live-region",
    "drag",
    "together",
    ...FOCUS,
  ],
  sortable: ["sortable", "behavior", "direction", "announce", "live-region", "drag"],
  "icon-grid": ["icon-grid", "behavior", "direction", "announce", "live-region", "drag"],
  gallery: ["gallery", "behavior", "direction", "announce", "live-region", "region", "dialog", "overlay", "focus"],
  "to-top": ["toTop", "behavior"],
  tour: ["tour", "behavior", "position", "overlay", ...FOCUS],
  chart: ["chart", "behavior", "number", "direction"],
  status: ["status", "behavior"],
  "chip-filter": ["chip-filter", "behavior"],
  button: ["button", "behavior", "overlay", "announce", "live-region"],
};
const COMPONENTS_WITH_JS = (
  published("components.json") as { components: { name: string; module: string | null }[] }
).components
  // Only the scripts of @abgin/ui: the look switcher's is in @abgin/styles, and measured with it.
  .filter((c) => c.module?.startsWith("@abgin/ui/") && c.name !== "menu")
  // By its module: the swap's script is the light and dark switch.
  .map((c) => (c.module ?? "").replace("@abgin/ui/", ""));
interface BehaviorSize {
  name: string;
  chunks: Chunk[];
}
const behaviorSizes: BehaviorSize[] = [];
const behaviorViolations: string[] = [];
async function behavior(name: string, code: string): Promise<Chunk[]> {
  const dir = join(BUILD, "generated");
  const file = join(dir, `${name}.js`);
  writeFileSync(file, code);
  const chunks = await buildJs(`generated-js-${name}`, file);
  behaviorSizes.push({ name, chunks });
  for (const chunk of chunks)
    for (const id of chunk.modules)
      if (/^experiments\//.test(id) || (/@abgin\/glass/.test(id) && name !== "glass-components"))
        behaviorViolations.push(`${name}: ${chunk.file} contains ${id}`);
  return chunks;
}
const uiModule = /@abgin\/ui\/dist\/([a-z]+)\.js$/;
for (const [name, allowed] of Object.entries(BEHAVIORS)) {
  const use =
    name === "toast"
      ? `import { createScope } from "@abgin/core/lifecycle";\nimport { createToaster } from "@abgin/ui/toast";\nglobalThis.app = createToaster(createScope());\n`
      : `import { ${exportOf(name)} } from "@abgin/ui/${name}";\nglobalThis.app = ${exportOf(name)};\n`;
  for (const chunk of await behavior(name, use))
    for (const id of chunk.modules) {
      const module = uiModule.exec(id)?.[1];
      if (module && !allowed.includes(module))
        behaviorViolations.push(`${name}: ${chunk.file} contains ${id}, which it does not need`);
      if (/@abgin\/core\/dist\/(scheduler|features)\.js$/.test(id))
        behaviorViolations.push(`${name}: ${chunk.file} contains ${id}`);
    }
}
for (const name of COMPONENTS_WITH_JS)
  if (!(name in BEHAVIORS)) behaviorViolations.push(`${name} has JavaScript and no size fixture`);
const auto = await behavior(
  "auto",
  `import { createScope } from "@abgin/core/lifecycle";\nimport { autoInit } from "@abgin/ui/auto";\nglobalThis.app = autoInit(createScope());\n`,
);
for (const chunk of auto) {
  if (chunk.kind !== "entry") continue;
  for (const id of chunk.modules)
    if (uiModule.test(id) && !id.endsWith("/auto.js"))
      behaviorViolations.push(`auto: the entry chunk contains ${id}; behaviors are loaded when they are needed`);
}
for (const name of Object.keys(BEHAVIORS).filter((n) => n !== "toast"))
  if (!auto.some((c) => c.kind === "lazy" && c.modules.some((m) => m.endsWith(`/ui/dist/${name}.js`))))
    behaviorViolations.push(`auto: ${name} is not a lazy chunk`);
await behavior(
  "all",
  Object.keys(BEHAVIORS)
    .map((n) =>
      n === "toast"
        ? 'import { createToaster } from "@abgin/ui/toast";'
        : `import { ${exportOf(n)} } from "@abgin/ui/${n}";`,
    )
    .join("\n") +
    `\nglobalThis.app = [${Object.keys(BEHAVIORS)
      .map((n) => (n === "toast" ? "createToaster" : exportOf(n)))
      .join(", ")}];\n`,
);
const componentMotion = await behavior(
  "glass-components",
  `import { componentMotion } from "@abgin/glass/components";\nglobalThis.app = componentMotion;\n`,
);
for (const chunk of componentMotion)
  for (const id of chunk.modules)
    if (/@abgin\/glass\/dist\/(?!components\.js|dom\.js)/.test(id))
      behaviorViolations.push(`glass-components: ${chunk.file} contains ${id}`);
const behaviorBrotli = (name: string): number =>
  behaviorSizes.find((b) => b.name === name)?.chunks.reduce((a, c) => a + c.brotli, 0) ?? 0;
/**
 * What loads at once: the entry chunk. The combobox loads its select and its tags only where a page has one, so they
 * are measured on their own, each with the chips they share.
 */
const entryBrotli = (name: string): number =>
  behaviorSizes
    .find((b) => b.name === name)
    ?.chunks.filter((c) => c.kind === "entry")
    .reduce((a, c) => a + c.brotli, 0) ?? 0;
const laterBrotli = (name: string, file: RegExp): number =>
  behaviorSizes
    .find((b) => b.name === name)
    ?.chunks.filter((c) => c.kind === "lazy" && file.test(c.file))
    .reduce((a, c) => a + c.brotli, 0) ?? 0;

/**
 * Tastes: what a page loads at once when one line puts a taste on, the large pictures that come later and only where the
 * page has a place for them, and the stylesheet for a page that wears the set from its first frame. An app wears one, so
 * the largest set and the largest effect have a budget, and not all of them together.
 */
interface TasteSize {
  readonly name: string;
  readonly set: boolean;
  readonly first: number;
  readonly later: number;
  readonly css: number;
}
const TASTE = join(ROOT, "packages", "taste", "dist");
const tasteSizes: TasteSize[] = [];
for (const file of readdirSync(TASTE).filter((f) => f.endsWith(".server.js"))) {
  const name = file.slice(0, -".server.js".length);
  const entryFile = join(BUILD, "generated", `taste-${name}.js`);
  writeFileSync(entryFile, `import ${JSON.stringify(join(TASTE, `${name}.js`).replaceAll("\\", "/"))};\n`);
  const chunks = await buildJs(`generated-taste-${name}`, entryFile);
  const stylesheet = join(TASTE, `${name}.css`);
  const set = existsSync(stylesheet);
  for (const { modules } of chunks)
    for (const id of modules) {
      if (/^@abgin\/(?!core\/|taste\/)/.test(id)) behaviorViolations.push(`taste ${name}: contains ${id}`);
      // An effect alone has no pictures, so it needs nothing that places or draws them.
      if (!set && /\/(?:cloth|cover|dress|lace|plant|pour|run|shape|wreath)\.js$/.test(id))
        behaviorViolations.push(`taste ${name}: contains ${id}`);
    }
  const sum = (kind: Chunk["kind"]): number => chunks.filter((c) => c.kind === kind).reduce((a, c) => a + c.brotli, 0);
  tasteSizes.push({
    name,
    set,
    first: sum("entry"),
    later: sum("lazy"),
    css: set ? (await buildCss(`taste-${name}`, stylesheet)).sizes.brotli : 0,
  });
}
const largestTaste = (set: boolean, what: "first" | "later" | "css"): number =>
  Math.max(0, ...tasteSizes.filter((taste) => taste.set === set).map((taste) => taste[what]));

/**
 * Distribution (D-100, D-101): the standalone package as built (its manifest has the sizes), and what the Tailwind
 * plugin emits for no class, for a button, and for every class, minified as Tailwind's production build minifies it.
 */
interface Distributed {
  path: string;
  bytes: number;
  gzip: number;
  brotli: number;
}
const standalone = JSON.parse(readFileSync(join(ROOT, "packages", "abgin", "dist", "manifest.json"), "utf8")) as {
  files: Distributed[];
  chunks: { file: string; kind: string; imports: string[]; modules: string[] }[];
};
const distributed = (path: RegExp): Distributed | undefined => standalone.files.find((f) => path.test(f.path));
const distributionViolations: string[] = [];
for (const chunk of standalone.chunks.filter((c) => c.kind === "entry")) {
  if (chunk.imports.length) distributionViolations.push(`abgin: ${chunk.file} imports ${chunk.imports.join(", ")}`);
  for (const id of chunk.modules)
    if (/@abgin\/glass/.test(id)) distributionViolations.push(`abgin: ${chunk.file} contains ${id}`);
}
for (const name of readdirSync(join(ROOT, "packages"))) {
  const manifest = join(ROOT, "packages", name, "package.json");
  if (!existsSync(manifest)) continue;
  const pkg = JSON.parse(readFileSync(manifest, "utf8")) as Record<string, Record<string, string> | undefined>;
  for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])
    if (pkg[field]?.["@abgin/showcase"]) distributionViolations.push(`${name}: ${field} names @abgin/showcase`);
}
const TAILWIND_TARGETS = { safari: (16 << 16) | (4 << 8), chrome: 111 << 16, firefox: 128 << 16 };
// Keep the default catalog fixture comparable with earlier builds. Optional components are measured separately.
const requiredClasses = registry.filter((c) => !c.optional).flatMap((c) => classes.components[c.name]?.classes ?? []);
const allClasses = [...requiredClasses, ...classes.utilities];
async function tailwind(candidates: readonly string[], options = ""): Promise<Sizes> {
  const css = await buildTailwind(
    `@layer theme, base, components, utilities;
     @import "tailwindcss/theme.css" layer(theme);
     @import "tailwindcss/utilities.css" layer(utilities);
     @plugin "@abgin/tailwind"${options ? ` { ${options} }` : ""};`,
    // The names of the attributes that a page with a style has, as Tailwind finds them.
    options ? [...candidates, "data-style", "data-theme"] : candidates,
  );
  const { code } = transform({
    filename: "tailwind.css",
    code: Buffer.from(css),
    minify: true,
    targets: TAILWIND_TARGETS,
  });
  // A style says its colors again where a material starts, for a page that has Glass as well. That is no glass of its own.
  const own = options ? code.toString().replaceAll("[data-material]", "") : code.toString();
  if (!options.includes("glass") && GLASS_RULES.test(own))
    distributionViolations.push("@abgin/tailwind: standard output contains glass rules");
  return measure(code.toString());
}
const tailwindSizes = {
  base: await tailwind([]),
  button: await tailwind(["btn", "btn-primary"]),
  all: await tailwind(allClasses),
  glass: await tailwind(allClasses, "languages: glass;"),
  clay: await tailwind(allClasses, "languages: clay;"),
};

const byName = new Map(results.map((r) => [r.name, r]));
const cssBrotli = (n: string): number => byName.get(n)?.css?.brotli ?? 0;
const jsBrotli = (n: string): number => byName.get(n)?.js.reduce((a, c) => a + c.brotli, 0) ?? 0;
/** Size of the chunk of a fixture that holds a module. */
const chunkWith = (fixture: string, module: string): number =>
  byName.get(fixture)?.js.find((c) => c.modules.some((m) => m.endsWith(`/${module}`)))?.brotli ?? 0;
const entry = (fixture: string): number =>
  byName
    .get(fixture)
    ?.js.filter((c) => c.kind === "entry")
    .reduce((a, c) => a + c.brotli, 0) ?? 0;
/**
 * What each widget and each design adds to the parent. An app loads the few it uses, so the largest one has a budget and
 * not all of them together: a package with twice as many costs a page nothing.
 */
const widgetSizes: { name: string; brotli: number }[] = [];
for (const file of readdirSync(join(ROOT, "packages", "widgets", "dist"))) {
  if (!file.endsWith(".css") || file === "base.css") continue;
  const name = file.slice(0, -4);
  const entryFile = join(BUILD, "widget.css");
  writeFileSync(entryFile, `@import "@abgin/widgets/base.css";\n@import "@abgin/widgets/${file}";\n`);
  const { sizes, code } = await buildCss(`widget-${name}`, entryFile);
  if (GLASS_RULES.test(code)) distributionViolations.push(`widgets: ${file} contains glass rules`);
  widgetSizes.push({ name, brotli: sizes.brotli - cssBrotli("widgets-base") });
}
widgetSizes.sort((a, b) => b.brotli - a.brotli);

const measured: Record<string, number> = {
  "css-empty": cssBrotli("empty"),
  "css-button": cssBrotli("button") - cssBrotli("empty"),
  ...Object.fromEntries(
    componentSizes.filter((c) => c.name !== "button").map((c) => [`css-${c.name}`, c.standard.brotli]),
  ),
  "css-glass-base": bareGlass.brotli - bare.brotli,
  ...Object.fromEntries(
    componentSizes.flatMap((c) => (c.glass ? [[`css-glass-${c.name}`, Math.max(0, c.glass.brotli)]] : [])),
  ),
  ...Object.fromEntries(applicationSizes.map((a) => [`css-app-${a.name}`, a.standard.brotli])),
  "css-standard": cssBrotli("standard-css"),
  "css-glass-lite": cssBrotli("glass-lite") - cssBrotli("standard-css"),
  "css-pack": pack.brotli,
  "css-all": cssBrotli("glass-lite"),
  "js-core": jsBrotli("core-only"),
  "js-core-root": jsBrotli("core-root"),
  "js-ui-single": jsBrotli("ui-single"),
  "js-ui-accessibility": jsBrotli("ui-accessibility"),
  "js-standard-runtime": jsBrotli("standard-runtime"),
  "app-standard": cssBrotli("standard-runtime") + jsBrotli("standard-runtime"),
  "js-no-glass-consumer": jsBrotli("no-glass-consumer"),
  ...Object.fromEntries(Object.keys(BEHAVIORS).map((name) => [`js-${name}`, behaviorBrotli(name)])),
  "js-combobox": entryBrotli("combobox"),
  "js-combobox-select": laterBrotli("combobox", /^combobox-(select|chip)-/),
  "js-combobox-tags": laterBrotli("combobox", /^combobox-(tags|chip)-/),
  "js-date-field": entryBrotli("date-field"),
  "js-code-entry": entryBrotli("code-entry"),
  "js-crop-field": entryBrotli("crop-field"),
  "js-behaviors-all": entryBrotli("all"),
  "js-auto": auto.filter((c) => c.kind === "entry").reduce((a, c) => a + c.brotli, 0),
  "glass-components": behaviorBrotli("glass-components"),
  "glass-loader": entry("glass-loader"),
  "glass-loader-webgl": entry("glass-webgl"),
  "glass-engine": chunkWith("glass-webgl", "engine.js"),
  "glass-optics": chunkWith("glass-webgl", "optics.js"),
  "glass-backend-webgl": chunkWith("glass-webgl", "webgl-backend.js"),
  "glass-motion": chunkWith("glass-webgl", "motion-scene.js"),
  "glass-text": chunkWith("glass-webgl", "text-field.js"),
  "glass-total": jsBrotli("glass-webgl"),
  "dist-abgin-js": distributed(/^abgin\.js$/)?.brotli ?? 0,
  "dist-abgin-glass-chunk": distributed(/^chunks\/glass-[\w-]+\.js$/)?.brotli ?? 0,
  "dist-standard-css": distributed(/^css\/standard\.css$/)?.brotli ?? 0,
  "dist-abgin-css": distributed(/^css\/abgin\.css$/)?.brotli ?? 0,
  "dist-background-css": distributed(/^css\/background\.css$/)?.brotli ?? 0,
  ...Object.fromEntries(styleSizes.map((st) => [`style-${st.name}`, st.css.brotli])),
  ...Object.fromEntries(
    styleParts.flatMap((s): [string, number][] => [
      [`style-${s.name}-core`, s.core],
      ...(s.fixedCore === null ? [] : [[`style-${s.name}-fixed-core`, s.fixedCore] as [string, number]]),
      ...(s.largestSlice ? [[`style-${s.name}-largest-slice`, s.largestSlice.brotli] as [string, number]] : []),
    ]),
  ),
  "style-engine": styleEngine,
  "tailwind-base": tailwindSizes.base.brotli,
  "tailwind-button": tailwindSizes.button.brotli - tailwindSizes.base.brotli,
  "tailwind-all": tailwindSizes.all.brotli,
  "tailwind-all-glass": tailwindSizes.glass.brotli,
  "tailwind-all-clay": tailwindSizes.clay.brotli,
  // @abgin/move: the engine with what it takes from @abgin/core and @abgin/ui, what each part with all it exports adds
  // to it, its stylesheets, and everything together.
  "js-move": jsBrotli("move-engine"),
  "js-move-resize": jsBrotli("move-resize") - jsBrotli("move-engine"),
  "js-move-snap": jsBrotli("move-snap") - jsBrotli("move-engine"),
  "js-move-menu": jsBrotli("move-menu") - jsBrotli("move-engine"),
  "js-move-arrange": jsBrotli("move-arrange") - jsBrotli("move-engine"),
  "js-move-drop": jsBrotli("move-drop") - jsBrotli("move-engine"),
  "js-move-layout": jsBrotli("move-layout") - jsBrotli("move-engine"),
  "js-move-history": jsBrotli("move-history") - jsBrotli("move-engine"),
  "js-move-window": jsBrotli("move-window") - jsBrotli("move-engine"),
  "js-move-snap-layouts": jsBrotli("move-snap-layouts") - jsBrotli("move-window"),
  "css-move": cssBrotli("move-css"),
  "css-move-window": cssBrotli("move-window-css"),
  "css-move-snap-layouts": cssBrotli("move-snap-layouts-css"),
  "move-all": jsBrotli("move-all") + cssBrotli("move-all"),
  // @abgin/widgets: the parent, what one widget that only shows adds to it, the largest widget, and all scripts.
  "css-widgets-base": cssBrotli("widgets-base"),
  "css-widgets-number": cssBrotli("widgets-number") - cssBrotli("widgets-base"),
  "css-widgets-largest": widgetSizes[0]?.brotli ?? 0,
  "js-widgets": jsBrotli("widgets-scripts"),
  // @abgin/taste: the largest set and the largest effect.
  "taste-set": largestTaste(true, "first"),
  "taste-set-pictures": largestTaste(true, "later"),
  "css-taste-set": largestTaste(true, "css"),
  "taste-effect": largestTaste(false, "first"),
};
const budgetFile = JSON.parse(readFileSync(BUDGETS, "utf8")) as BudgetFile;
if (process.argv.includes("--accept"))
  writeFileSync(BUDGETS, `${JSON.stringify(accept(measured, budgetFile), null, 2)}\n`);
const budgets = evaluate(measured, budgetFile);
const violations = [
  ...results.flatMap((r) => r.violations),
  ...componentViolations,
  ...behaviorViolations,
  ...distributionViolations,
];

const report = {
  schema: "abgin-size-report/2",
  method:
    "Rolldown 1.x (minify) for JavaScript, Lightning CSS bundle (minify, targets: baseline widely available with downstream) for CSS; gzip level 9; Brotli quality 11; bytes",
  fixtures: results,
  components: componentSizes,
  behaviors: behaviorSizes,
  applications: applicationSizes,
  distribution: { standalone: standalone.files, tailwind: tailwindSizes },
  styles: styleParts,
  widgets: widgetSizes,
  tastes: tasteSizes,
  measures: measured,
  budgets,
  standardOnlyFixtures: results.filter((r) => !GLASS_FIXTURES.has(r.name)).map((r) => r.name),
  violations,
};
mkdirSync(REPORT_DIR, { recursive: true });
writeFileSync(join(REPORT_DIR, "size-report.json"), `${JSON.stringify(report, null, 2)}\n`);

const kb = (n: number): string => `${n} B`;
const rows = results.flatMap((r) => [
  ...(r.css ? [`| ${r.name} | CSS | ${kb(r.css.min)} | ${kb(r.css.gzip)} | ${kb(r.css.brotli)} | - |`] : []),
  ...r.js.map(
    (c) =>
      `| ${r.name} | JS ${c.kind} (${c.file}) | ${kb(c.min)} | ${kb(c.gzip)} | ${kb(c.brotli)} | ${c.modules.join("<br>")} |`,
  ),
]);
const md = `# Size report

Generated by \`node tools/size.ts\`. ${report.method}. Budgets and accepted sizes: \`tests/size/budgets.json\`.

${table(budgets)}

Components: the increment of one component over tokens, themes, and base styles, and of its glass rules over the glass base
with that component. Components share declarations, so a page with several is smaller than their sum.

| Component | Standard: minified | gzip | Brotli | Glass: minified | gzip | Brotli |
|---|---|---|---|---|---|---|
${componentSizes
  .map((c) => {
    const cells = (s: Sizes | null): string => (s ? `${kb(s.min)} | ${kb(s.gzip)} | ${kb(s.brotli)}` : "- | - | -");
    return `| ${c.name} | ${cells(c.standard)} | ${cells(c.glass)} |`;
  })
  .join("\n")}

Behaviors: everything an application bundles for one of them, with the parts of the core package it needs. Several share these.

| Behavior | Output | Minified | gzip | Brotli | Modules |
|---|---|---|---|---|---|
${behaviorSizes
  .flatMap((b) =>
    b.chunks.map(
      (c) =>
        `| ${b.name} | ${c.kind} | ${kb(c.min)} | ${kb(c.gzip)} | ${kb(c.brotli)} | ${c.modules.filter((m) => !m.startsWith("tests/")).join("<br>")} |`,
    ),
  )
  .join("\n")}

Applications: complete CSS that class discovery selects for a page.

| Application | Components | Standard (Brotli) | With glass lite (Brotli) | Complete standard | Complete |
|---|---|---|---|---|---|
${applicationSizes
  .map(
    (a) =>
      `| ${a.name} | ${a.components.join(", ")} | ${kb(a.standard.brotli)} | ${kb(a.glass.brotli)} | ${kb(cssBrotli("standard-css"))} | ${kb(cssBrotli("glass-lite"))} |`,
  )
  .join("\n")}

Styles in parts: the core every page of a style loads, the core of its fixed build, and its slices, one per component
that needs one (Brotli). The core, the fixed core and the largest slice have budgets of their own.

| Style | Core | Fixed core | Slices | Largest slice | All slices |
|---|---|---|---|---|---|
${styleParts
  .map(
    (s) =>
      `| ${s.name} | ${kb(s.core)} | ${s.fixedCore === null ? "-" : kb(s.fixedCore)} | ${String(Object.keys(s.slices).length)} | ${s.largestSlice ? `${s.largestSlice.component} ${kb(s.largestSlice.brotli)}` : "-"} | ${kb(Object.values(s.slices).reduce((x, y) => x + y, 0))} |`,
  )
  .join("\n")}

Widgets: what each one adds to the parent (Brotli), the largest first. An app loads only those it uses.

${widgetSizes.map(({ name, brotli }) => `${name} ${kb(brotli)}`).join(", ")}.

Tastes: what one line of code loads at once, the pictures that load later where the page has a place for them, and the
stylesheet for a page that wears the set from its first frame (Brotli). An app wears one set, and one effect.

| Taste | At once | Pictures, later | Stylesheet |
|---|---|---|---|
${tasteSizes
  .map((t) => `| ${t.name} | ${kb(t.first)} | ${t.set ? kb(t.later) : "-"} | ${t.set ? kb(t.css) : "-"} |`)
  .join("\n")}

| Fixture | Output | Minified | gzip | Brotli | Modules |
|---|---|---|---|---|---|
${rows.join("\n")}

Standard-only fixtures (no glass module, no GPU API reference, no glass CSS allowed): ${report.standardOnlyFixtures.join(", ")}.
Violations: ${violations.length ? violations.join("; ") : "none"}.
`;
writeFileSync(join(REPORT_DIR, "size-report.md"), md);
console.log(md);
console.log(`Reports: ${relative(ROOT, REPORT_DIR).replaceAll("\\", "/")}/size-report.{json,md}`);
const failed = failures(budgets);
for (const row of failed)
  console.error(
    `Size: ${row.id} is ${row.status}: ${String(row.current)} B, accepted ${String(row.previous)} B, budget ${String(row.budget)} B.`,
  );
if (violations.length || failed.length) process.exit(1);
