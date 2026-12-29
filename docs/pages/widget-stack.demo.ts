import { start as run } from "@abgin/widgets";
import { stack } from "@abgin/widgets/stack";
import type { Start } from "./kit/page.ts";

export const start: Start = (_page, scope) => {
  scope.onDispose(run(stack));
};
