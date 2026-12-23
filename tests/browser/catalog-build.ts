// Builds pages of the docs catalog (examples/documentation) for the browser tests: Fern, the sample app, the
// component playground with its frame, and the theme builder. Their stylesheets come from the built packages, and each
// script is bundled with the packages into one file, the way the docs catalog bundles it with the published packages.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rolldown } from "rolldown";

/** Builds `<name>.html` and its script `src/catalog/<name>.ts` into `out`. */
export async function buildCatalogPage(root: string, out: string, name: string): Promise<void> {
  const example = join(root, "examples", "documentation");
  const bundle = await rolldown({
    input: join(example, "src", "catalog", `${name}.ts`),
    platform: "browser",
    logLevel: "warn",
    plugins: [
      {
        name: "abgin-workspace",
        resolveId(id) {
          const json = /^@abgin\/css\/([a-z-]+\.json)$/.exec(id);
          if (json) return join(root, "packages", "css", "dist", json[1]!);
          const script = /^@abgin\/css\/(select|theme)$/.exec(id);
          if (script) return join(root, "packages", "css", "dist", `${script[1]!}.js`);
          if (id === "@abgin/styles/look") return join(root, "packages", "styles", "dist", "look.js");
          const match = /^@abgin\/(core|ui)\/(.+)$/.exec(id);
          return match ? join(root, "packages", match[1]!, "dist", `${match[2]!}.js`) : null;
        },
      },
    ],
  });
  await bundle.write({ file: join(out, `${name}.js`), format: "es", codeSplitting: false });
  await bundle.close();
  const page = readFileSync(join(example, `${name}.html`), "utf8")
    .replaceAll('href="@abgin/css/', 'href="/packages/css/dist/')
    .replaceAll('href="@abgin/styles/', 'href="/packages/styles/dist/')
    .replaceAll('href="./src/', 'href="/examples/documentation/src/')
    .replace(`src="./src/catalog/${name}.ts"`, `src="./${name}.js"`);
  writeFileSync(join(out, `${name}.html`), page);
}
