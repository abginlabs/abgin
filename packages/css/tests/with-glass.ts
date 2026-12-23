// Glass is a style of @abgin/styles, generated from the tokens of @abgin/css by the same model, so these tests still
// check it beside Standard: the output of @abgin/css with Glass's files under the paths a page loads them by
// (glass.css, glass/base.css, glass/<component>.css, glass/vivid.css), and abgin.css, Standard and Glass in one, as the
// no-build package publishes it.

import { fileURLToPath } from "node:url";
import { buildGlass } from "../../styles/scripts/glass.ts";
import { readParts } from "../../styles/scripts/special.ts";
import type { BuildOutput } from "../scripts/build.ts";
import type { DesignPack } from "../src/select.ts";

export interface WithGlass extends BuildOutput {
  /** Glass as a pack whose files are paths in `files`, for `selectCss`. */
  readonly glass: DesignPack;
  /** The files of @abgin/css alone. */
  readonly css: ReadonlyMap<string, string>;
}

export function withGlass(out: BuildOutput): WithGlass {
  const built = buildGlass(
    fileURLToPath(new URL("../../styles/src/glass/", import.meta.url)),
    fileURLToPath(new URL("../src/shared/", import.meta.url)),
    readParts(fileURLToPath(new URL("../dist/", import.meta.url))),
  );
  if (built.problems.length) throw new Error(built.problems.join("\n"));
  const files = new Map([...out.files, ...built.files]);
  files.set("abgin.css", `${out.files.get("standard.css") ?? ""}\n${built.files.get("glass.css") ?? ""}`);
  return {
    ...out,
    files,
    css: out.files,
    glass: {
      version: 1,
      name: "glass",
      label: "Glass",
      css: "glass/base.css",
      patches: Object.fromEntries(built.patched.map((name) => [name, `glass/${name}.css`])),
    },
  };
}
