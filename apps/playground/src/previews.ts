// Before / After previews of looks the owner has not chosen yet (previews.css). Development only: with
// ?preview=delete,meter… the gallery and its frames mark their root with each one asked for, and the few that need
// markup or a color worked out get it here. Without ?preview= nothing changes, and the packages are untouched.
import "./previews.css";

/** Each preview: its name in the address, and what it changes, in the words of the switch. */
export const PREVIEWS = [
  ["delete", "Delete in a dialog: red words on a soft fill, not the filled main button"],
  ["meter", "A meter in its fair or poor part shows stripes, not color alone"],
  ["small-text", "No text under 11 px: tab bar labels and the smallest tooltip"],
  ["field-font", "Field text in Segoe UI with balanced room above and below (Windows)"],
  ["light", "Clay, Jelly and Skeuo take their light from the theme's page"],
  ["neu-dark", "Neumorphism on a very dark page lifts the page, so both sides show"],
  ["neu-focus", "Neumorphism shows a field's focus as a 2 px edge inside the well"],
] as const;
export type PreviewName = (typeof PREVIEWS)[number][0];

/** The previews the address asks for. */
export function previewsAsked(search = location.search): PreviewName[] {
  const asked = (new URLSearchParams(search).get("preview") ?? "").split(",");
  return PREVIEWS.map(([name]) => name).filter((name) => asked.includes(name));
}

/** The dialogs' filled red buttons become soft: what a page would write for a Delete that is not the main action. */
function softDelete(root: ParentNode): void {
  for (const button of root.querySelectorAll<HTMLElement>(
    ":is(dialog, .modal-box) .btn.btn-error:not(.btn-soft, .btn-outline, .btn-ghost, .btn-link, .btn-dash)",
  ))
    button.classList.add("btn-soft");
}

/** OKLCH lightness, chroma and hue of a color the browser works out, read through a probe. */
function oklchOf(probe: HTMLElement, value: string): [number, number, number] | null {
  probe.style.color = `oklch(from ${value} l c h)`;
  const m = /oklch\(([\d.]+%?) ([\d.]+) ([\d.]+|none)/.exec(getComputedStyle(probe).color);
  if (!m?.[1] || !m[2] || !m[3]) return null;
  const l = m[1].endsWith("%") ? Number.parseFloat(m[1]) / 100 : Number.parseFloat(m[1]);
  return [l, Number.parseFloat(m[2]), m[3] === "none" ? 0 : Number.parseFloat(m[3])];
}

/** The lightest a dark Neumorphism page may be before its shade side can't be seen. */
const DARK_FLOOR = 0.27;

/**
 * On a very dark Neumorphism page the shade side of a raised thing can't be darker than the page, so cards nearly
 * vanish. The page and its two deeper steps are lifted together, by the same amount, to a floor; hue and color stay.
 */
const lookedAt = new WeakSet<Element>();
function liftDarkNeumorphism(): void {
  for (const box of document.querySelectorAll<HTMLElement>(
    '[data-style="neumorphism"], [data-style="neumorphism"] [data-theme]',
  )) {
    // Each box once: the probe it takes is a change to the page, which would call this again.
    if (lookedAt.has(box)) continue;
    lookedAt.add(box);
    if (getComputedStyle(box).colorScheme !== "dark") continue;
    const probe = document.createElement("span");
    box.append(probe);
    const steps = (["base-100", "base-200", "base-300"] as const).map(
      (step) => [step, oklchOf(probe, `var(--ab-color-${step})`)] as const,
    );
    probe.remove();
    const page = steps[0]?.[1];
    if (!page || page[0] >= DARK_FLOOR) continue;
    const by = DARK_FLOOR - page[0];
    for (const [step, color] of steps)
      if (color)
        box.style.setProperty(
          `--ab-color-${step}`,
          `oklch(${(color[0] + by).toFixed(4)} ${color[1].toFixed(4)} ${color[2].toFixed(2)})`,
        );
  }
}

/** Turns on the previews asked for, on `root` and what is added to it later. */
export function watchPreviews(root: HTMLElement): void {
  const asked = previewsAsked();
  if (!asked.length) return;
  document.documentElement.dataset["preview"] = asked.join(" ");
  const apply = (): void => {
    if (asked.includes("delete")) softDelete(root);
    if (asked.includes("neu-dark")) liftDarkNeumorphism();
  };
  apply();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      apply();
    });
  }).observe(root, { childList: true, subtree: true });
}

/** The switch: one After per preview; a change reloads the page with the new list in ?preview=. */
export function previewSwitch(): HTMLElement {
  const asked = previewsAsked();
  const box = document.createElement("details");
  box.className = "preview-switch";
  // Folded unless it was open on the last page, so it covers nothing it isn't asked to.
  box.open = sessionStorage.getItem("abgin-preview-switch") === "open";
  box.addEventListener("toggle", () => {
    sessionStorage.setItem("abgin-preview-switch", box.open ? "open" : "folded");
  });
  box.innerHTML = `<summary>Previews, ${String(asked.length)} of ${String(PREVIEWS.length)} after</summary>
    <ul>${PREVIEWS.map(
      ([name, what]) =>
        `<li><label class="preview-switch-row"><input type="checkbox" class="toggle toggle-sm" value="${name}"${asked.includes(name) ? " checked" : ""} /><span>${what}</span></label></li>`,
    ).join("")}</ul>`;
  box.addEventListener("change", () => {
    const on = [...box.querySelectorAll<HTMLInputElement>("input:checked")].map((input) => input.value);
    const url = new URL(location.href);
    if (on.length) url.searchParams.set("preview", on.join(","));
    else url.searchParams.delete("preview");
    location.assign(url);
  });
  document.body.append(box);
  return box;
}
