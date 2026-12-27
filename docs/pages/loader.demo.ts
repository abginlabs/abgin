import type { Scope } from "@abgin/core/lifecycle";
import { loaderClose, loaderOpen, loaderWait } from "@abgin/ui/loader";

const sleep = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));

/** Loads the small pages of the samples again, and lets the first one change with its settings, and its code with it. */
export function start(page: HTMLElement, scope: Scope) {
  const busy = new Set<HTMLElement>();
  // What people chose while a loader was still moving: the last choice plays next.
  const next = new Map<HTMLElement, () => void>();
  const play = async (cover: HTMLElement, speed = "1.2", before?: () => void) => {
    if (busy.has(cover)) {
      next.set(cover, () => void play(cover, speed, before));
      return;
    }
    busy.add(cover);
    const never = speed === "never";
    before?.();
    cover.style.setProperty("--ab-loader-most", never ? "4s" : "10s");
    await loaderClose(cover);
    // Eight things that come one after the other, like the pictures of a real page.
    for (let i = 1; i <= 8; i++)
      loaderWait(never && i === 8 ? new Promise(() => {}) : sleep(((never ? 2 : Number(speed)) * i) / 8), cover);
    await loaderOpen(cover);
    busy.delete(cover);
    const again = next.get(cover);
    next.delete(cover);
    again?.();
  };

  const form = page.querySelector<HTMLFormElement>("#loader-settings");
  const first = page.querySelector<HTMLElement>("#loader-try");
  const middles = page.querySelector("#loader-middles");
  const sample = form?.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  const strong = (text: string) => {
    const chosen = document.createElement("b");
    chosen.textContent = text;
    return chosen;
  };
  const written: Record<string, string> = {
    breathe: '<img class="loader-breathe" src="/logo.svg" alt="Loading" width="96" height="96" />',
    fill: '<img class="loader-fill" src="/logo.svg" alt="Loading" width="96" height="96" />\n  <span class="loader-percent"></span>',
    draw: '<svg class="loader-draw" role="img" aria-label="Loading">…</svg>',
    spinner: '<span class="spinner spinner-orbit spinner-xl" aria-hidden="true"></span>\n  <span>One moment</span>',
    words:
      '<strong>Sail and Oar</strong>\n  <progress class="progress progress-primary" max="1" aria-label="Loading"></progress>',
  };
  const value = (name: string) => {
    const entry = form ? new FormData(form).get(name) : null;
    return typeof entry === "string" ? entry : "";
  };
  const draw = () => {
    if (!first) return;
    const [kind, middle, color] = [value("kind"), value("middle"), value("color")];
    const names = ["loader", kind].filter(Boolean).join(" ");
    first.className = `${names} loader-inside`;
    first.innerHTML = middles?.querySelector(`[data-middle="${middle}"]`)?.innerHTML ?? "";
    first.style.removeProperty("--ab-loader-logo");
    const [cover, words] = color === "page" ? ["base-100", "base-content"] : [color, `${color}-content`];
    first.style.setProperty("--ab-loader-color", `var(--ab-color-${cover})`);
    first.style.setProperty("--ab-loader-content", `var(--ab-color-${words})`);
    first.style.setProperty("--ab-loader-layer", `var(--ab-color-${color === "primary" ? "accent" : "primary"})`);
    if (!code) return;
    code.replaceChildren(
      '<div class="',
      strong(names),
      '" role="status">\n  ',
      strong(written[middle] ?? ""),
      "\n</div>",
    );
    if (copy) copy.dataset["docsCopy"] = code.textContent;
  };

  if (form && first)
    scope.listen(form, "input", () => {
      void play(first, value("speed"), draw);
    });
  if (form)
    scope.listen(form, "submit", (event) => {
      event.preventDefault();
    });
  for (const button of page.querySelectorAll<HTMLElement>("[data-loader-play]"))
    scope.listen(button, "click", () => {
      const cover = button.closest("[data-loader-demo]")?.querySelector<HTMLElement>(".loader");
      if (cover) void play(cover, cover === first ? value("speed") : undefined);
    });
}
