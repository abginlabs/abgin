import { start as run } from "@abgin/widgets";
import { worldClocks } from "@abgin/widgets/world-clocks";
import type { Start } from "./kit/page.ts";

export const start: Start = (_page, scope) => {
  scope.onDispose(run(worldClocks));
};
