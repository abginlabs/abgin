import type { Scope } from "@abgin/core/lifecycle";
import type { Site } from "./kit/page.ts";

/** The styles of the second card are not on the page until somebody chooses them, so they are fetched now. */
export function start(_page: HTMLElement, _scope: Scope, site: Site) {
  void site.prepare();
}
