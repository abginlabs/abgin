import type { Scope } from "@abgin/core/lifecycle";

/** Lets the first list change with its settings, and its code with it. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("#sortable-settings");
  const list = page.querySelector<HTMLElement>("#sortable-try");
  if (!form || !list) return;
  const sample = form.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  scope.listen(form, "input", () => {
    const chosen = [...form.querySelectorAll<HTMLInputElement>("input:checked")].map((input) => input.value);
    list.className = ["list", "sortable", ...chosen].filter(Boolean).join(" ");
    const [before = "", after = ""] = (code?.textContent ?? "").split(/class="list sortable[^"]*"/);
    if (!code) return;
    const strong = document.createElement("b");
    strong.textContent = list.className;
    code.replaceChildren(`${before}class="`, strong, `"${after}`);
    if (copy) copy.dataset["docsCopy"] = code.textContent;
  });
}
