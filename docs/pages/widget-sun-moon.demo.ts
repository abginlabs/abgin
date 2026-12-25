import { start as run } from "@abgin/widgets";
import { sunMoon } from "@abgin/widgets/sun-moon";
import type { Start } from "./kit/page.ts";

export const start: Start = (_page, scope) => {
  scope.onDispose(run(sunMoon));
};
