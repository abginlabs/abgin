import { start as run } from "@abgin/widgets";
import { digitalClock } from "@abgin/widgets/digital-clock";
import type { Start } from "./kit/page.ts";

export const start: Start = (_page, scope) => {
  scope.onDispose(run(digitalClock));
};
