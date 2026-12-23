// The preview of labels centered by their letters (center-preview.css). Development only: with ?center=on the page
// marks its root, and the parts that hold an icon or another element next to bare text get that text wrapped in a span,
// which is what a page would write. Without ?center=on nothing changes.
import "./center-preview.css";

const CONTROLS = ".btn, .chip, .tab, .segmented-item, .pagination li > a, .pagination li > button, .menu-item";

export const centerAsked = (): boolean => new URLSearchParams(location.search).get("center") === "on";

/** Wraps the bare text of a control that also holds an element, so the text can be trimmed on its own. */
function wrapLabels(root: ParentNode): void {
  for (const control of root.querySelectorAll(CONTROLS)) {
    if (!control.firstElementChild) continue;
    for (const node of [...control.childNodes])
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const span = document.createElement("span");
        node.replaceWith(span);
        span.append(node);
      }
  }
}

/** Turns the preview on for `root` and keeps wrapping what is added to it later. */
export function watchCenter(root: HTMLElement): void {
  document.documentElement.dataset["center"] = "on";
  wrapLabels(root);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      wrapLabels(root);
    });
  }).observe(root, { childList: true, subtree: true });
}

/** The Before / After switch: it reloads the page with or without ?center=on. */
export function centerSwitch(): HTMLElement {
  const on = centerAsked();
  const box = document.createElement("div");
  box.className = "center-switch";
  box.innerHTML = `<span id="center-switch-name">Labels</span>
    <fieldset class="segmented segmented-sm" aria-labelledby="center-switch-name">
      <label class="segmented-item"><input type="radio" name="center-preview" value="off"${on ? "" : " checked"} />Before</label>
      <label class="segmented-item"><input type="radio" name="center-preview" value="on"${on ? " checked" : ""} />After</label>
    </fieldset>`;
  box.addEventListener("change", (event) => {
    const next = (event.target as HTMLInputElement).value;
    const url = new URL(location.href);
    if (next === "on") url.searchParams.set("center", "on");
    else url.searchParams.delete("center");
    location.assign(url);
  });
  document.body.append(box);
  return box;
}
