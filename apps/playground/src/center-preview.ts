// The preview of labels centered by their letters (center-preview.css). Development only: with ?center=on the page
// marks its root, and the parts that hold an icon or another element next to bare text get that text wrapped in a span,
// which is what a page would write. The gallery opens on it; ?center=off shows the labels as they are today.
import "./center-preview.css";

const CONTROLS = ".btn, .chip, .tab, .segmented-item, .pagination li > a, .pagination li > button, .menu-item, .avatar";

export const centerAsked = (): boolean => new URLSearchParams(location.search).get("center") !== "off";

// The controls the first rule of center-preview.css leaves as they are: a mark drawn in their flow, or an element next
// to the text. Told by selectors, not by computed styles, so wrapping costs no style work.
const KEPT =
  '[aria-busy="true"], .btn-external, .btn-copy, .btn-hold, .chip-reset, .chip-remove, .chip-filter > .chip, [role="menuitemcheckbox"], [role="menuitemradio"], [aria-haspopup="menu"], [popovertarget], summary';
const OWN = ':scope > :not(input[type="checkbox"], input[type="radio"], b, i, strong, em)';

/** Wraps the bare text of the controls in `root` (and `root` itself) that can't be trimmed themselves, so the text
 *  can be trimmed on its own. */
function wrapLabels(root: Element): void {
  const controls = [...root.querySelectorAll(CONTROLS)];
  if (root.matches(CONTROLS)) controls.push(root);
  for (const control of controls) {
    if (!control.matches(KEPT) && !control.querySelector(OWN)) continue;
    for (const node of [...control.childNodes])
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const span = document.createElement("span");
        node.replaceWith(span);
        span.append(node);
      }
  }
}

/** Turns the preview on for `root` and wraps what is added to it later: only the parts that changed. */
export function watchCenter(root: HTMLElement): void {
  document.documentElement.dataset["center"] = "on";
  wrapLabels(root);
  new MutationObserver((records) => {
    const changed = new Set<Element>();
    for (const record of records) {
      const control = record.target instanceof Element ? record.target.closest(CONTROLS) : null;
      if (control) changed.add(control);
      for (const node of record.addedNodes) if (node instanceof Element) changed.add(node);
    }
    for (const element of changed) if (element.isConnected) wrapLabels(element);
  }).observe(root, { childList: true, subtree: true });
}

/** The Before / After switch: it reloads the page with or without ?center=off. */
export function centerSwitch(): HTMLElement {
  const on = centerAsked();
  const box = document.createElement("div");
  box.className = "center-switch";
  box.innerHTML = `<span id="center-switch-name">Centered labels</span>
    <fieldset class="segmented segmented-sm" aria-labelledby="center-switch-name">
      <label class="segmented-item"><input type="radio" name="center-preview" value="off"${on ? "" : " checked"} />Before</label>
      <label class="segmented-item"><input type="radio" name="center-preview" value="on"${on ? " checked" : ""} />After</label>
    </fieldset>`;
  box.addEventListener("change", (event) => {
    const next = (event.target as HTMLInputElement).value;
    const url = new URL(location.href);
    if (next === "on") url.searchParams.delete("center");
    else url.searchParams.set("center", "off");
    location.assign(url);
  });
  document.body.append(box);
  return box;
}
