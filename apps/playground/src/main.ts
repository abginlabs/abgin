// Reference page script: writes root attributes with `configure()` and shows what `resolve()` reports for
// each sample region. It imports only `@abgin/core/config`; no glass module is ever loaded.

import { configure, resolve, type Appearance, type Direction } from "@abgin/core/config";

const form = document.querySelector<HTMLFormElement>("#controls");
const output = document.querySelector<HTMLElement>("#resolved");

function render(): void {
  if (!output) return;
  const samples = [...document.querySelectorAll<HTMLElement>("[data-sample]")];
  output.textContent = samples
    .map((el) => {
      const r = resolve(el);
      return `${(el.dataset["sample"] ?? "").padEnd(18)} appearance=${r.appearance} theme=${r.theme} scheme=${String(r.colorScheme)} dir=${r.direction}`;
    })
    .join("\n");
}

form?.addEventListener("change", () => {
  const data = new FormData(form);
  const value = (name: string): string => {
    const entry = data.get(name);
    return typeof entry === "string" ? entry : "";
  };
  configure({
    theme: value("theme"),
    direction: value("direction") as Direction,
    appearance: value("appearance") as Appearance,
  });
  render();
});

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", render);
render();
document.documentElement.dataset["ready"] = "true";
