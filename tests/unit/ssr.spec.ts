// SSR safety (ARCHITECTURE.md section 5 and 7): importing any JavaScript entry point in Node.js must not throw
// or touch browser globals. Each entry is imported in a fresh Node process in which every browser global is a
// getter that records the access. Requires the packages to be built (pnpm run build).

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PACKAGES = join(ROOT, "packages");

/** Every widget with a script has an entry of its own: src/NAME.ts is @abgin/widgets/NAME. A new one is in here by itself. */
const WIDGET_SCRIPTS = readdirSync(join(PACKAGES, "widgets", "src"))
  .filter((file) => file.endsWith(".ts") && file !== "index.ts")
  .map((file) => `@abgin/widgets/${file.slice(0, -3)}`);

interface ExportTarget {
  types?: string;
  /** What Node.js gets instead of `default`, for a module that acts on the page as soon as it is imported. */
  node?: string;
  default?: string;
}

function entries(): { name: string; file: string; types?: string }[] {
  const list: { name: string; file: string; types?: string }[] = [];
  for (const dir of readdirSync(PACKAGES)) {
    const manifest = JSON.parse(readFileSync(join(PACKAGES, dir, "package.json"), "utf8")) as {
      name: string;
      exports: Record<string, string | ExportTarget>;
    };
    for (const [key, target] of Object.entries(manifest.exports)) {
      if (typeof target === "string" || !target.default?.endsWith(".js")) continue;
      // The paths of `@abgin/abgin` with a star pass on these same modules (one-package.spec.ts).
      if (key.includes("*")) continue;
      list.push({
        name: `${manifest.name}${key === "." ? "" : key.slice(1)}`,
        file: join(PACKAGES, dir, target.node ?? target.default),
        ...(target.types ? { types: join(PACKAGES, dir, target.types) } : {}),
      });
    }
  }
  return list;
}

const GLOBALS = [
  "window",
  "document",
  "navigator",
  "location",
  "self",
  "matchMedia",
  "getComputedStyle",
  "requestAnimationFrame",
  "CSS",
  "HTMLElement",
  "Element",
  "customElements",
  "localStorage",
];

const PROBE = `
const touched = [];
for (const name of ${JSON.stringify(GLOBALS)}) {
  Object.defineProperty(globalThis, name, { configurable: true, get() { touched.push(name); return undefined; } });
}
const failures = [];
for (const url of JSON.parse(process.argv[1])) {
  try { await import(url); } catch (error) { failures.push(url + ": " + error); }
}
process.stdout.write(JSON.stringify({ touched, failures }));
`;

describe("SSR-safe imports", () => {
  const list = entries();

  it("finds the JavaScript entry points of every package", () => {
    expect(list.map((e) => e.name).sort()).toEqual([
      "@abgin/abgin",
      "@abgin/abgin/abgin.js",
      "@abgin/abgin/core",
      "@abgin/abgin/glass",
      "@abgin/abgin/icons",
      "@abgin/abgin/move",
      "@abgin/abgin/tailwind",
      "@abgin/abgin/taste",
      "@abgin/abgin/widgets",
      "@abgin/core",
      "@abgin/core/config",
      "@abgin/core/features",
      "@abgin/core/lifecycle",
      "@abgin/core/motion",
      "@abgin/core/scheduler",
      "@abgin/create",
      "@abgin/create/theme",
      "@abgin/css/select",
      "@abgin/css/theme",
      "@abgin/css/theme-build",
      "@abgin/css/theme-file",
      "@abgin/css/vite",
      "@abgin/glass",
      "@abgin/glass/components",
      "@abgin/glass/diagnostic",
      "@abgin/glass/loader",
      "@abgin/glass/webgl",
      "@abgin/icons",
      "@abgin/icons/element",
      "@abgin/icons/react",
      "@abgin/move",
      "@abgin/move/arrange",
      "@abgin/move/drop",
      "@abgin/move/history",
      "@abgin/move/layout",
      "@abgin/move/menu",
      "@abgin/move/resize",
      "@abgin/move/snap",
      "@abgin/move/snap-layouts",
      "@abgin/move/window",
      "@abgin/styles/engine",
      "@abgin/styles/light",
      "@abgin/styles/look",
      "@abgin/tailwind",
      "@abgin/taste",
      "@abgin/taste/halloween",
      "@abgin/taste/midsummer",
      "@abgin/taste/nowruz",
      "@abgin/taste/orange",
      "@abgin/taste/petals",
      "@abgin/taste/rain",
      "@abgin/taste/snow",
      "@abgin/taste/stars",
      "@abgin/taste/valentine",
      "@abgin/taste/winter",
      "@abgin/taste/yalda",
      "@abgin/ui/announce",
      "@abgin/ui/appbar",
      "@abgin/ui/auto",
      "@abgin/ui/auto-mount",
      "@abgin/ui/auto-where",
      "@abgin/ui/beads",
      "@abgin/ui/behavior",
      "@abgin/ui/button",
      "@abgin/ui/calendar",
      "@abgin/ui/carousel",
      "@abgin/ui/chart",
      "@abgin/ui/chip-filter",
      "@abgin/ui/clipboard",
      "@abgin/ui/code-entry",
      "@abgin/ui/color-field",
      "@abgin/ui/combobox",
      "@abgin/ui/command",
      "@abgin/ui/compare",
      "@abgin/ui/composer",
      "@abgin/ui/context-menu",
      "@abgin/ui/countdown",
      "@abgin/ui/crop-field",
      "@abgin/ui/cropper",
      "@abgin/ui/data-table",
      "@abgin/ui/date-field",
      "@abgin/ui/direction",
      "@abgin/ui/display-text",
      "@abgin/ui/dock",
      "@abgin/ui/drawer",
      "@abgin/ui/dropdown",
      "@abgin/ui/events",
      "@abgin/ui/field",
      "@abgin/ui/file-input",
      "@abgin/ui/file-tabs",
      "@abgin/ui/focus",
      "@abgin/ui/fog",
      "@abgin/ui/gallery",
      "@abgin/ui/glass-tint",
      "@abgin/ui/handwriting",
      "@abgin/ui/icon-grid",
      "@abgin/ui/input-format",
      "@abgin/ui/input-group",
      "@abgin/ui/input-rules",
      "@abgin/ui/keyboard",
      "@abgin/ui/knob",
      "@abgin/ui/knob-menu",
      "@abgin/ui/loader",
      "@abgin/ui/masonry",
      "@abgin/ui/menu",
      "@abgin/ui/menubar",
      "@abgin/ui/meter",
      "@abgin/ui/modal",
      "@abgin/ui/overlay",
      "@abgin/ui/page-control",
      "@abgin/ui/picker",
      "@abgin/ui/popover",
      "@abgin/ui/position",
      "@abgin/ui/range-lens",
      "@abgin/ui/range-pair",
      "@abgin/ui/refresh",
      "@abgin/ui/screen",
      "@abgin/ui/sheet",
      "@abgin/ui/show-after",
      "@abgin/ui/sidebar",
      "@abgin/ui/sidebar-parts",
      "@abgin/ui/smooth-scroll",
      "@abgin/ui/sortable",
      "@abgin/ui/split",
      "@abgin/ui/status",
      "@abgin/ui/stepper",
      "@abgin/ui/swipe",
      "@abgin/ui/tabbar",
      "@abgin/ui/tabs",
      "@abgin/ui/theme-behind",
      "@abgin/ui/theme-switch",
      "@abgin/ui/tinymce",
      "@abgin/ui/to-top",
      "@abgin/ui/toast",
      "@abgin/ui/toc",
      "@abgin/ui/toggle",
      "@abgin/ui/toolbar",
      "@abgin/ui/tooltip",
      "@abgin/ui/tour",
      "@abgin/ui/tree",
      "@abgin/ui/voice",
      "@abgin/ui/voice-recorder",
      "@abgin/ui/window-bar",
      "@abgin/widgets",
      "@abgin/widgets/about",
      ...WIDGET_SCRIPTS,
    ]);
    for (const e of list) {
      expect(existsSync(e.file), `${e.name} is built`).toBe(true);
      if (e.types) expect(existsSync(e.types), `${e.name} has types`).toBe(true);
    }
  });

  it("imports every entry point in Node without touching a browser global", () => {
    const urls = list.map((e) => pathToFileURL(e.file).href);
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", PROBE, JSON.stringify(urls)], {
      encoding: "utf8",
    });
    const result = JSON.parse(output) as { touched: string[]; failures: string[] };
    expect(result.failures).toEqual([]);
    expect(result.touched).toEqual([]);
  });
});
