// The frame of the playground: an ordinary page with every Abgin stylesheet and the behaviors, so a component in it acts
// the way it would on your own page. The playground writes the markup into #stage, sets the look on <html>, and adds
// your CSS. The frame tells the playground how tall its content is.

import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";

export interface Stage {
  /** Resolves when the behaviors of what is in the stage are mounted. */
  refresh(): Promise<void>;
  /** Your CSS: what the markup needs, and the tokens you changed. */
  style(css: string): void;
}

const scope = createScope();
const auto = autoInit(scope);
const own = new CSSStyleSheet();
document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
const backdrop = document.getElementById("backdrop")!;
const content = document.getElementById("stage")!;

const stage: Stage = {
  refresh: async () => {
    await auto.ready;
    await auto.refresh(content);
  },
  style: (css) => own.replaceSync(css),
};
Object.assign(window, { abginStage: stage });

const size = new ResizeObserver(() => {
  const room = getComputedStyle(backdrop);
  const height = Math.ceil(
    content.getBoundingClientRect().height + parseFloat(room.paddingBlockStart) + parseFloat(room.paddingBlockEnd),
  );
  dispatchEvent(new CustomEvent("abgin:stage-size", { detail: height }));
});
size.observe(content);
addEventListener("pagehide", () => {
  size.disconnect();
  scope.dispose();
});
