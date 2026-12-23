// Glass, the one style whose base is generated: its materials, presets, legibility floors and text shares come from the
// token model of @abgin/css (tokens/material.json and the themes), so the build writes it from that model. Its patches
// are stylesheets like every style's, in src/glass/patches, with the includes of @abgin/css (shared/) and its own
// (src/glass/shared). An opt-in component's patch carries the surface rules the bundled base has for the others.
//
//   dist/glass/base.css         the switch, the presets, the preferences, the material of every bundled surface
//   dist/glass/<component>.css  one patch
//   dist/glass/<preset>.css     an opt-in material (vivid), loaded after the base
//   dist/glass.css              the base and the patch of every bundled component

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  glassBaseBody,
  LAYERS,
  loadTokens,
  lower,
  NARROW_PRESETS,
  narrowPresetBody,
  optionalSurfaceCss,
  readComponents,
} from "../../css/scripts/build.ts";
import { expand } from "../../css/scripts/components.ts";
import { checkLayers, checkPseudo, checkSpecial, readParts, unusedCases, type Special } from "./special.ts";

export interface GlassBuild {
  /** Built files, by their path under dist/. */
  readonly files: Map<string, string>;
  /** The components that have a patch, in order. */
  readonly patched: string[];
  readonly problems: string[];
}

const read = (file: string): string => readFileSync(file, "utf8");

export function buildGlass(dir: string, coreShared: string): GlassBuild {
  const problems: string[] = [];
  const model = loadTokens();
  const components = readComponents();
  const own = join(dir, "shared");
  const shared = (name: string): string =>
    read(existsSync(join(own, `${name}.css`)) ? join(own, `${name}.css`) : join(coreShared, `${name}.css`));
  // Lightning CSS shortens a layer statement that is followed by layer blocks, so the order goes in front afterwards.
  const file = (body: string, name: string): string => `${LAYERS}\n\n${lower(body, name)}`;

  const files = new Map<string, string>();
  const base = glassBaseBody(
    model,
    components.filter((c) => !c.meta.optional).map((c) => c.meta),
  );
  files.set("glass/base.css", file(base, "glass/base.css"));
  for (const name of NARROW_PRESETS) files.set(`glass/${name}.css`, file(narrowPresetBody(model, name), `${name}.css`));

  const names = new Set(components.map((c) => c.meta.name));
  for (const patch of readdirSync(join(dir, "patches")))
    if (patch.endsWith(".css") && !names.has(patch.slice(0, -".css".length)))
      problems.push(`glass: patches/${patch} is not a component of @abgin/css`);

  // Glass's special cases (scripts/special.ts): the real properties its patches set, each with why.
  const special = JSON.parse(read(join(dir, "special.json"))) as Record<string, Special>;
  const patched: string[] = [];
  const bundled: string[] = [base];
  const parts = readParts(join(coreShared, "..", "..", "dist"));
  const layers = new Map<string, Set<"before" | "after">>();
  for (const { meta } of components) {
    const path = join(dir, "patches", `${meta.name}.css`);
    if (!existsSync(path)) continue;
    problems.push(...checkSpecial(`glass/patches/${meta.name}.css`, meta.name, read(path), special));
    const css = expand(read(path), meta, shared);
    problems.push(...checkPseudo(`glass/patches/${meta.name}.css`, meta.name, css, parts, special, layers));
    const body = meta.optional ? `${optionalSurfaceCss(meta.surfaces)}\n${css}` : css;
    files.set(`glass/${meta.name}.css`, file(body, `glass/${meta.name}.css`));
    patched.push(meta.name);
    if (!meta.optional) bundled.push(css);
  }
  problems.push(...unusedCases("glass", special, new Set(patched)));
  problems.push(...checkLayers("glass", layers));
  files.set("glass.css", file(bundled.join("\n"), "glass.css"));
  return { files, patched, problems };
}
