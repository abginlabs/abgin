// One main action per area (COMPONENT_STANDARD.md, "One main action"). With ?focal=1 the gallery and the grouping check
// outline every area that holds two or more, and a small note counts them. Development only: the packages never warn.

/** The areas people take in at one look. */
export const AREAS =
  "dialog, .modal-box, .drawer, .sheet, .popover, .dropdown-menu, .card:not(.g-component), .data-table, .toolbar, .navbar, .appbar, .hero, .empty-state, .alert, .toast, form, .screen";
/** A button filled with a color. Behind a swiped row the color says which action is which, and the icons of a dock are
    the apps' own colors, so those don't count. */
export const MAIN =
  ":is(.btn-primary, .btn-secondary, .btn-accent, .btn-info, .btn-success, .btn-warning, .btn-error):not(.btn-soft, .btn-outline, .btn-ghost, .btn-link, .swipe-actions *, .dock-item)";

export const focalAsked = (): boolean => new URLSearchParams(location.search).get("focal") === "1";

/** Marks the areas in `root`, now and after every change. `screen` is what counts as a whole screen on this page. */
export function watchFocal(root: HTMLElement, screen = ""): void {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    [data-main-actions] { outline: 3px dashed oklch(60% 0.28 340) !important; outline-offset: 4px !important; }
    #focal-note { position: fixed; inset-block-end: 1rem; inset-inline-start: 1rem; z-index: 2000; margin: 0; padding: 0.5rem 0.75rem;
      border-radius: 0.5rem; background: oklch(45% 0.22 340); color: oklch(100% 0 0); font: 600 0.875rem/1.4 system-ui, sans-serif; }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const note = document.createElement("p");
  note.id = "focal-note";
  note.setAttribute("role", "status");
  document.body.append(note);
  const areas = screen ? `${AREAS}, ${screen}` : AREAS;

  const mark = (): void => {
    const found = new Map<Element, number>();
    for (const button of root.querySelectorAll(MAIN)) {
      const area = button.parentElement?.closest(areas);
      if (area && root.contains(area)) found.set(area, (found.get(area) ?? 0) + 1);
    }
    const double = new Map([...found].filter(([, count]) => count > 1));
    for (const old of root.querySelectorAll("[data-main-actions]"))
      if (!double.has(old)) old.removeAttribute("data-main-actions");
    for (const [area, count] of double) area.setAttribute("data-main-actions", String(count));
    note.textContent = double.size
      ? `Areas with more than one main action: ${String(double.size)}`
      : "Every area has one main action at most";
  };
  let asked = 0;
  new MutationObserver(() => {
    cancelAnimationFrame(asked);
    asked = requestAnimationFrame(mark);
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  mark();
}
