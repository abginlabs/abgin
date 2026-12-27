import type { Scope } from "@abgin/core/lifecycle";
import { tourStart } from "@abgin/ui/tour";

/** Lets the first tour change with its settings, and its code with it. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("#tour-settings");
  const card = page.querySelector<HTMLElement>("#tour-try");
  if (!form || !card) return;
  const sample = form.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  scope.listen(form, "input", () => {
    const chosen = [...form.querySelectorAll<HTMLInputElement>("input:checked")].map((input) => input.value);
    card.className = ["tour", ...chosen].filter(Boolean).join(" ");
    const [before = "", after = ""] = (code?.textContent ?? "").split(/class="tour[^"]*"/);
    if (code) {
      const strong = document.createElement("b");
      strong.textContent = card.className;
      code.replaceChildren(`${before}class="`, strong, `"${after}`);
      if (copy) copy.dataset["docsCopy"] = code.textContent;
    }
    // The chip shows that it was chosen before the page goes dark.
    setTimeout(() => {
      if (!scope.disposed) tourStart(card);
    }, 160);
  });
}
