import { start as run } from "@abgin/widgets";
import { analogClock } from "@abgin/widgets/analog-clock";
import type { Start } from "./kit/page.ts";

export const start: Start = (_page, scope) => {
  scope.onDispose(run(analogClock));
};
