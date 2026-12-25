// The scripts of every widget that lives, for the pages that show all of them. An app imports the few it uses.

import type { Widget } from "@abgin/widgets";

const files = import.meta.glob<Record<string, unknown>>(
  ["../../../packages/widgets/dist/*.js", "!../../../packages/widgets/dist/index.js"],
  { eager: true },
);
const isWidget = (value: unknown): value is Widget => typeof value === "object" && value !== null && "setup" in value;

export const SCRIPTS: readonly Widget[] = Object.values(files).flatMap((file) => Object.values(file).filter(isWidget));
