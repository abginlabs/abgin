// Builds Fern, the sample app of the examples (examples/documentation/sample-app.html), for the browser tests. Its
// stylesheets come from the built packages, and its script is bundled with them into one file, the way the docs catalog
// bundles it with the published packages.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rolldown } from "rolldown";

export async function buildSampleApp(root: string, out: string): Promise<void> {
  const example = join(root, "examples", "documentation");
  const bundle = await rolldown({
    input: join(example, "src", "catalog", "sample-app.ts"),
    platform: "browser",
    logLevel: "warn",
    plugins: [
      {
        name: "abgin-workspace",
        resolveId(id) {
          const match = /^@abgin\/(core|ui)\/(.+)$/.exec(id);
          return match ? join(root, "packages", match[1]!, "dist", `${match[2]!}.js`) : null;
        },
      },
    ],
  });
  await bundle.write({ file: join(out, "sample-app.js"), format: "es", codeSplitting: false });
  await bundle.close();
  const page = readFileSync(join(example, "sample-app.html"), "utf8")
    .replaceAll('href="@abgin/css/', 'href="/packages/css/dist/')
    .replaceAll('href="./src/', 'href="/examples/documentation/src/')
    .replace('src="./src/catalog/sample-app.ts"', 'src="./sample-app.js"');
  writeFileSync(join(out, "sample-app.html"), page);
}
