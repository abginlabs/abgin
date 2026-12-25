import { start as run } from "@abgin/widgets";
import { month } from "@abgin/widgets/month";
import type { Start } from "./kit/page.ts";

/** The dots stand in the month people see now, whenever they read this. */
export const start: Start = (page, scope) => {
  const now = new Date();
  const marks = [4, 11, 17, 26].map((day) =>
    [now.getFullYear(), now.getMonth() + 1, day].map((part) => String(part).padStart(2, "0")).join("-"),
  );
  for (const widget of page.querySelectorAll<HTMLElement>("[data-marks]")) widget.dataset["marks"] = marks.join(" ");
  scope.onDispose(run(month));
};
