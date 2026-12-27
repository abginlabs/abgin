import type { Scope } from "@abgin/core/lifecycle";
import { openGallery } from "@abgin/ui/gallery";

/** Lets the first gallery change with its settings, and its code with it, and opens three photos from data. */
export function start(page: HTMLElement, scope: Scope) {
  const own = page.querySelector<HTMLElement>("#gallery-own");
  if (own)
    scope.listen(own, "click", () => {
      openGallery(
        [
          {
            src: "/valley.jpg",
            small: "/valley-small.jpg",
            alt: "Fog between two granite walls",
            caption: "First light",
          },
          { src: "/boat.jpg", small: "/boat-small.jpg", alt: "A wooden boat on a green mountain lake" },
          { src: "/haze.jpg", small: "/haze-small.jpg", alt: "Hills fading into morning mist" },
        ],
        { look: "gallery-iris" },
      );
    });

  const form = page.querySelector<HTMLFormElement>("#gallery-settings");
  const gallery = page.querySelector<HTMLElement>("#gallery-try");
  if (!form || !gallery) return;
  const sample = form.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  scope.listen(form, "input", () => {
    const chosen = ["layout", "opens", "around"].map(
      (name) => form.querySelector<HTMLInputElement>(`[name="${name}"]:checked`)?.value,
    );
    gallery.className = ["gallery", ...chosen].filter(Boolean).join(" ");
    const [before = "", after = ""] = (code?.textContent ?? "").split(/class="gallery[^"]*"/);
    if (!code) return;
    const strong = document.createElement("b");
    strong.textContent = gallery.className;
    code.replaceChildren(`${before}class="`, strong, `"${after}`);
    if (copy) copy.dataset["docsCopy"] = code.textContent;
  });
}
