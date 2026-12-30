// The class prefix (`src/prefix.ts`) with the Lightning CSS of this repository, for the builds and the tests.

import { transform } from "lightningcss";
import { prefixCss as rewrite } from "../src/prefix.ts";

export { CONFIG_ATTRIBUTES } from "../src/prefix.ts";

export const prefixCss = (css: string, prefix: string, filename?: string): string =>
  rewrite(css, prefix, transform, filename);
