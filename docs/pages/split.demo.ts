import type { Scope } from "@abgin/core/lifecycle";

/** Lets the first split change its line, and its code with it. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("#split-settings");
  const panes = page.querySelector<HTMLElement>("#split-try");
  if (!form || !panes) return;
  const sample = form.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  scope.listen(form, "input", () => {
    const line = form.querySelector<HTMLInputElement>("[name=line]:checked")?.value ?? "";
    const gap = line === "split-gap";
    for (const split of [panes, ...panes.querySelectorAll<HTMLElement>(".split")]) {
      split.classList.remove("split-grip", "split-gap", "split-quiet");
      if (line) split.classList.add(line);
    }
    // With room between them, each pane is a card, and the split is none.
    panes.classList.toggle("card", !gap);
    for (const pane of panes.querySelectorAll(".split-pane:not(.split)")) pane.classList.toggle("card", gap);
    const [before = "", after = ""] = (code?.textContent ?? "").split(
      /class="split(?: split-(?:grip|gap|quiet))?(?: card)?"/,
    );
    if (!code) return;
    const strong = document.createElement("b");
    strong.textContent = ["split", line, gap ? "" : "card"].filter(Boolean).join(" ");
    code.replaceChildren(`${before}class="`, strong, `"${after}`);
    if (copy) copy.dataset["docsCopy"] = code.textContent;
  });
}
