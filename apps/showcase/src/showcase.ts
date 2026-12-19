// What every language page shares: the scene, and the dials at the top that turn the whole page. The choices live in
// the address (?theme=dark&shape=round&density=compact&dir=rtl), so a look can be linked. Public API only.

import { configure, DENSITIES, SHAPES, type Density, type Direction, type Shape } from "@abgin/core/config";
import { createScope, type Scope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { sceneHtml } from "./scene.ts";

const THEMES = ["auto", "light", "dark"] as const;
const DIRECTIONS: readonly Direction[] = ["ltr", "rtl"];
type Theme = (typeof THEMES)[number];

interface Look {
  theme: Theme;
  shape: Shape;
  density: Density;
  dir: Direction;
}

const pick = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  values.find((v) => v === value) ?? fallback;

function lookFrom(search: string): Look {
  const query = new URLSearchParams(search);
  return {
    theme: pick(THEMES, query.get("theme"), "auto"),
    shape: pick(SHAPES, query.get("shape"), "regular"),
    density: pick(DENSITIES, query.get("density"), "regular"),
    dir: pick(DIRECTIONS, query.get("dir"), "ltr"),
  };
}

function apply(look: Look): void {
  configure({ theme: look.theme, shape: look.shape, density: look.density, direction: look.dir });
  const query = new URLSearchParams(location.search);
  const write = (name: string, value: string, fallback: string): void => {
    if (value === fallback) query.delete(name);
    else query.set(name, value);
  };
  write("theme", look.theme, "auto");
  write("shape", look.shape, "regular");
  write("density", look.density, "regular");
  write("dir", look.dir, "ltr");
  // Flags such as ?software keep their bare form.
  const search = query.size ? `?${query.toString().replace(/=(?=&|$)/g, "")}` : "";
  if (search !== location.search) history.replaceState(history.state, "", `${location.pathname}${search}`);
}

const LABELS: Record<string, string> = {
  auto: "Auto",
  light: "Light",
  dark: "Dark",
  square: "Square",
  soft: "Soft",
  regular: "Regular",
  round: "Round",
  compact: "Compact",
  roomy: "Roomy",
  ltr: "Left to right",
  rtl: "Right to left",
};

const group = (name: string, legend: string, values: readonly string[]): string =>
  `<fieldset class="segmented segmented-sm" aria-label="${legend}">${values
    .map(
      (v) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${v}" />${LABELS[v] ?? v}</label>`,
    )
    .join("")}</fieldset>`;

const DIALS: readonly (readonly [name: string, legend: string, values: readonly string[]])[] = [
  ["theme", "Theme", THEMES],
  ["shape", "Shape", SHAPES],
  ["density", "Density", DENSITIES],
  ["dir", "Direction", DIRECTIONS],
];

/** The dials: theme, shape, density, and direction. */
const dialsHtml = (): string =>
  DIALS.map(
    ([name, legend, values]) =>
      `<div class="dial"><span class="dial-name" aria-hidden="true">${legend}</span>${group(name, legend, values)}</div>`,
  ).join("");

/** Draws the scene, connects the dials, and starts the behaviors. Returns the page's scope. */
export function startShowcase(): Scope {
  const scope = createScope();
  const frame = document.getElementById("scene");
  const dials = document.getElementById("dials");
  if (!(frame instanceof HTMLElement) || !(dials instanceof HTMLFormElement))
    throw new Error("missing #scene or #dials");
  frame.innerHTML = sceneHtml();
  dials.innerHTML = dialsHtml();

  const look = lookFrom(location.search);
  for (const [name, value] of Object.entries(look)) {
    const input = dials.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  }
  apply(look);
  scope.listen(dials, "change", () => {
    const data = new FormData(dials);
    const read = (name: string): string | null => {
      const value = data.get(name);
      return typeof value === "string" ? value : null;
    };
    apply({
      theme: pick(THEMES, read("theme"), "auto"),
      shape: pick(SHAPES, read("shape"), "regular"),
      density: pick(DENSITIES, read("density"), "regular"),
      dir: pick(DIRECTIONS, read("dir"), "ltr"),
    });
  });
  // The scene's form is for show.
  scope.listen(frame, "submit", (event) => {
    event.preventDefault();
  });
  autoInit(scope);
  document.documentElement.dataset["ready"] = "";
  return scope;
}
