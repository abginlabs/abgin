// What a password needs: `<ul class="input-rules">` with a `<li data-pattern="\d">` for each rule, in the `.field` of its
// input. A rule gets its check once the text matches its pattern, and a progress over the rules (`progress input-strength`,
// which this writes) fills up, in the color of danger, warning or success. It only shows: the `pattern` and `minlength`
// of the input, and the server, decide. A screen reader hears a rule when it is met, after the word in `data-done`; the
// progress is named by `data-strength` ("Strength" without it) and says how many rules are met when someone goes to it,
// not on every letter.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Mount it on each `input-rules`, or let `@abgin/ui/auto` do it. */
export const inputRules: Behavior = /* @__PURE__ */ defineBehavior({
  name: "input-rules",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const found = element.closest(`.${prefix}field`)?.querySelector("input");
    const rules = [...element.querySelectorAll<HTMLElement>("[data-pattern]")].map(
      (item) => [item, new RegExp(item.dataset["pattern"] ?? "", "u")] as const,
    );
    if (!element.matches(`.${prefix}input-rules`) || !found || !rules.length) return;
    const input = found;
    const announcer = createAnnouncer(scope, doc.body);
    const progress = doc.createElement("progress");
    progress.className = `${prefix}progress ${prefix}input-strength`;
    progress.max = rules.length;
    progress.setAttribute("aria-label", element.dataset["strength"] ?? "Strength");
    element.before(progress);
    const TONES = { weak: "error", fair: "warning", strong: "success" } as const;

    const update = (): void => {
      const news: string[] = [];
      let met = 0;
      for (const [item, pattern] of rules) {
        if (!pattern.test(input.value)) {
          delete item.dataset["met"];
          continue;
        }
        met++;
        if (item.dataset["met"] === undefined) news.push(item.textContent.trim());
        item.dataset["met"] = "";
      }
      const part = met / rules.length;
      const level = part === 1 ? "strong" : part >= 0.5 ? "fair" : "weak";
      element.dataset["level"] = level;
      progress.value = met;
      progress.setAttribute("aria-valuetext", `${String(met)} / ${String(rules.length)}`);
      for (const [each, tone] of Object.entries(TONES))
        progress.classList.toggle(`${prefix}progress-${tone}`, each === level);
      if (news.length && doc.activeElement === input)
        announcer.announce(`${element.dataset["done"] ?? "Done"}: ${news.join(", ")}`);
    };
    scope.listen(input, "input", update);
    scope.listen(input, "change", update);
    update();
    scope.onDispose(() => {
      progress.remove();
      delete element.dataset["level"];
      for (const [item] of rules) delete item.dataset["met"];
    });
  },
});
