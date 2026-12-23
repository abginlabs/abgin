// The theme builder. Pick a brand color, grays, corners, density, glass, and motion; the page makes a complete light and
// dark theme with @abgin/css/theme, loads it, and shows the kit in both. Every color is checked for contrast the way the
// built-in themes are, and the theme can be copied as CSS or as the few lines of JavaScript that make it.
//
// The choices live in the address, such as `?primary=oklch(62%25%200.21%20255)&grays=warm`, so a link opens the same theme.

import { createScope } from "@abgin/core/lifecycle";
import {
  createTheme,
  DEFAULT_CHOICES,
  formatHex,
  formatOklch,
  parseColor,
  themeCss,
  toOklch,
  type ContrastCheck,
  type Theme,
  type ThemeChoices,
  type TokenData,
} from "@abgin/css/theme";
import tokens from "@abgin/css/tokens.json" with { type: "json" };
import { autoInit } from "@abgin/ui/auto";
import { mountClipboard } from "@abgin/ui/clipboard";

type Picked = "primary" | "secondary" | "accent";
type Choices = { -readonly [K in keyof ThemeChoices]-?: NonNullable<ThemeChoices[K]> };

const data = tokens as unknown as TokenData;
const PICKED: readonly Picked[] = ["primary", "secondary", "accent"];
const OPTIONS = {
  grays: ["cool", "neutral", "warm", "brand"],
  density: ["compact", "regular", "roomy"],
  glass: ["clear", "regular", "frosted"],
  motion: ["relaxed", "regular", "quick"],
} as const;
const COLOR_TITLES: Readonly<Record<Picked, string>> = { primary: "Primary", secondary: "Secondary", accent: "Accent" };

const scope = createScope();
const form = document.querySelector<HTMLFormElement>("#choices")!;
const style = document.head.appendChild(document.createElement("style"));
style.id = "theme";

const $ = <T extends Element>(selector: string, root: ParentNode = document): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`theme builder: no ${selector}`);
  return element;
};
const radio = (name: string): string => $<HTMLInputElement>(`input[name="${name}"]:checked`).value;
const setRadio = (name: string, value: string): void => {
  const input = document.querySelector<HTMLInputElement>(`input[name="${name}"][value="${CSS.escape(value)}"]`);
  if (input) input.checked = true;
};
const builtInColor = (role: Picked) =>
  parseColor(data.themes.light.tokens[`--ab-color-${role}`] ?? "") ?? { l: 0.5, c: 0, h: 0, alpha: 1 };
/** The built-in color of a role, as the field shows it: oklch(). */
const builtIn = (role: Picked): string => formatOklch(builtInColor(role));

// ---- The kit, once in light and once in dark ----

for (const [index, pane] of [...document.querySelectorAll<HTMLElement>(".pane")].entries()) {
  const kit = $<HTMLTemplateElement>("#kit").content.cloneNode(true) as DocumentFragment;
  // Ids, label targets, and radio groups get the pane's number, so the two copies don't share them.
  const suffix = `-${String(index + 1)}`;
  for (const element of kit.querySelectorAll("[id]")) element.id += suffix;
  for (const element of kit.querySelectorAll("label[for]"))
    element.setAttribute("for", element.getAttribute("for") + suffix);
  for (const element of kit.querySelectorAll("[aria-describedby]"))
    element.setAttribute("aria-describedby", element.getAttribute("aria-describedby") + suffix);
  for (const element of kit.querySelectorAll<HTMLInputElement>("input[name]")) element.name += suffix;
  const label = document.createElement("h3");
  label.className = "pane-label";
  label.textContent = pane.getAttribute("aria-label");
  pane.append(label, kit);
}
// Links in the preview go nowhere.
document.querySelector("#panes")?.addEventListener("click", (event) => {
  if ((event.target as Element).closest("a")) event.preventDefault();
});

// ---- Choices ----

function read(): { choices: Choices; invalid: Picked[] } {
  const invalid: Picked[] = [];
  const colors = Object.fromEntries(
    PICKED.map((role) => {
      const value = $<HTMLInputElement>(`#${role}`).value.trim();
      // A hex or rgb() typed or pasted in counts, as the same color in oklch(): the one form a theme takes.
      const oklch = value ? toOklch(value) : null;
      if (value && !oklch) invalid.push(role);
      return [role, oklch ?? ""];
    }),
  ) as Record<Picked, string>;
  return {
    choices: {
      ...colors,
      grays: radio("grays") as Choices["grays"],
      roundness: Number($<HTMLInputElement>("#roundness").value),
      density: radio("density") as Choices["density"],
      glass: radio("glass") as Choices["glass"],
      motion: radio("motion") as Choices["motion"],
    },
    invalid,
  };
}

/** Fills the controls from the address. Anything it doesn't know stays as the built-in theme has it. */
function restore(params: URLSearchParams): void {
  for (const role of PICKED) {
    const value = params.get(role) ?? "";
    $<HTMLInputElement>(`#${role}`).value = (value && toOklch(value)) || "";
  }
  for (const [name, values] of Object.entries(OPTIONS)) {
    const value = params.get(name);
    setRadio(
      name,
      value && (values as readonly string[]).includes(value)
        ? value
        : String(DEFAULT_CHOICES[name as keyof typeof OPTIONS]),
    );
  }
  const roundness = Number(params.get("roundness") ?? 1);
  $<HTMLInputElement>("#roundness").value = String(
    Number.isFinite(roundness) ? Math.min(2, Math.max(0, roundness)) : 1,
  );
  const look = params.get("look");
  setRadio("look", look === "glass" ? "glass" : "standard");
}

function address(choices: Choices): void {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(choices))
    if (value !== "" && value !== DEFAULT_CHOICES[key as keyof Choices])
      parts.push(`${key}=${encodeURIComponent(value)}`);
  if (radio("look") === "glass") parts.push("look=glass");
  history.replaceState(null, "", parts.length ? `?${parts.join("&")}` : location.pathname);
}

// ---- Showing the theme ----

const ratio = (value: number): string => `${value.toFixed(2)}:1`;
const swatch = (color: string): HTMLElement => {
  const cell = document.createElement("span");
  cell.className = "tone";
  cell.style.setProperty("--swatch", color);
  return cell;
};
const cell = (row: HTMLTableRowElement, ...content: (string | Node)[]): HTMLTableCellElement => {
  const td = row.insertCell();
  td.append(...content);
  return td;
};

function report(theme: Theme, choices: Choices): void {
  const checks = [theme.light, theme.dark].map((s) => s.derived.checks);
  const total = checks[0]!.length + checks[1]!.length;
  $("#summary").textContent = theme.problems.length
    ? `${String(theme.problems.length)} of ${String(total)} checks fail. The list below says which.`
    : `All ${String(total)} contrast checks pass, in light and in dark.`;

  const notes = $<HTMLUListElement>("#notes");
  notes.replaceChildren();
  const note = (text: string): void => {
    notes.append(Object.assign(document.createElement("li"), { textContent: text }));
  };
  for (const problem of theme.problems) note(problem.replace(/^(light|dark): /, (_, s: string) => `In ${s}: `));
  for (const hint of theme.hints) note(hint.replace(/^(light|dark): /, (_, s: string) => `In ${s}, `));
  for (const role of PICKED) {
    if (!choices[role]) continue;
    const picked = formatHex(parseColor(choices[role])!);
    const light = formatOklch(theme.light.colors[role]);
    const dark = formatOklch(theme.dark.colors[role]);
    if (formatHex(theme.light.colors[role]) !== picked)
      note(`${COLOR_TITLES[role]} is a little deeper in light (${light}), so its button text reads.`);
    if (formatHex(theme.dark.colors[role]) !== picked)
      note(`${COLOR_TITLES[role]} is lighter in dark (${dark}), so it stands out on the dark page.`);
  }

  const rows = $<HTMLTableSectionElement>("#color-rows");
  rows.replaceChildren();
  for (const role of PICKED) {
    const row = rows.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = COLOR_TITLES[role];
    row.append(th);
    for (const s of [theme.light, theme.dark]) {
      const fill = formatOklch(s.colors[role]);
      cell(row, swatch(fill), fill);
    }
  }

  const checkRows = $<HTMLTableSectionElement>("#check-rows");
  checkRows.replaceChildren();
  const dark = new Map(checks[1]!.map((c) => [c.what, c]));
  for (const light of checks[0]!) {
    const other: ContrastCheck | undefined = dark.get(light.what);
    const row = checkRows.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = light.what;
    row.append(th);
    for (const c of [light, other]) {
      const fails = c !== undefined && c.ratio < c.min;
      const td = cell(row, c ? `${ratio(c.ratio)}${fails ? ", too low" : ""}` : "");
      if (fails) td.dataset["fails"] = "";
    }
    cell(row, ratio(light.min));
  }
}

function code(theme: Theme, choices: Choices): void {
  const named = radio("use") === "named";
  $<HTMLElement>("#name-field").hidden = !named;
  const name = $<HTMLInputElement>("#theme-name").value.replace(/[^\w-]/g, "") || "brand";
  $("#name-hint").textContent =
    `Set data-theme="${name}" for light and data-theme="${name}-dark" for dark on any element.`;
  const js = radio("format") === "js";
  const picked = Object.fromEntries(
    Object.entries(choices).filter(([key, value]) => value !== "" && value !== DEFAULT_CHOICES[key as keyof Choices]),
  );
  $("#theme-code").textContent = js
    ? `import { createTheme, themeCss } from "@abgin/css/theme";
import tokens from "@abgin/css/tokens.json" with { type: "json" };

const theme = createTheme(${JSON.stringify(picked, null, 2).replace(/"(\w+)":/g, "$1:")}, tokens);
const css = themeCss(theme${named ? `, { name: "${name}" }` : ""});
`
    : themeCss(theme, named ? { name } : {});
  $("#how").textContent = js
    ? "Run it in your build and save the CSS it returns. The theme follows the tokens of the Abgin version you install."
    : "Save it as theme.css and load it after the Abgin stylesheets, the glass ones included.";
}

function update(): void {
  const { choices, invalid } = read();
  for (const role of PICKED) {
    const field = $<HTMLInputElement>(`#${role}`);
    field.setAttribute("aria-invalid", String(invalid.includes(role)));
    const row = field.closest<HTMLElement>(".color-row")!;
    // The browser's color well takes its value only as #rrggbb.
    $<HTMLInputElement>(`#${role}-picker`).value = formatHex(
      (choices[role] ? parseColor(choices[role]) : null) ?? builtInColor(role),
    );
    $<HTMLButtonElement>("[data-reset]", row).hidden = !field.value;
    field.placeholder = builtIn(role);
  }
  const roundness = choices.roundness;
  const percent = `${String(Math.round(roundness * 100))}%`;
  $("#roundness-value").textContent =
    roundness === 1 ? `${percent}, as built in` : roundness === 0 ? `${percent}, square` : percent;

  const theme = createTheme(choices, data);
  // The page loads the theme the way a site would: after the Abgin stylesheets, in place of light and dark.
  style.textContent = themeCss(theme);
  for (const pane of document.querySelectorAll<HTMLElement>(".pane")) pane.dataset["style"] = radio("look");
  report(theme, choices);
  code(theme, choices);
  address(choices);
}

// ---- Wiring ----

restore(new URLSearchParams(location.search));
form.addEventListener("input", (event) => {
  const target = event.target as HTMLInputElement;
  // The color well writes into the text field next to it.
  if (target.type === "color")
    $<HTMLInputElement>(`#${target.id.replace(/-picker$/, "")}`).value = toOklch(target.value) ?? "";
  update();
});
form.addEventListener("click", (event) => {
  const reset = (event.target as Element).closest<HTMLButtonElement>("[data-reset]");
  if (!reset) return;
  const field = $<HTMLInputElement>("input[type=text]", reset.closest(".color-row")!);
  field.value = "";
  update();
  field.focus();
});
$("#start-over").addEventListener("click", () => {
  restore(new URLSearchParams());
  update();
});
for (const selector of ['input[name="look"]', 'input[name="format"]', 'input[name="use"]', "#theme-name"])
  for (const input of document.querySelectorAll(selector)) input.addEventListener("input", update);

update();
void autoInit(scope);
mountClipboard(document, scope);
document.documentElement.dataset["ready"] = "";
