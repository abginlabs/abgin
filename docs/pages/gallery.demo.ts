import type { Scope } from "@abgin/core/lifecycle";
import { openGallery } from "@abgin/ui/gallery";

/** Lets the first gallery change with its settings, and its code with it, and opens three photos from data. */
export function start(page: HTMLElement, scope: Scope) {
  // The website gives the pictures other addresses, so the data takes them from the links of the first sample.
  const own = page.querySelector<HTMLElement>("#gallery-own");
  if (own)
    scope.listen(own, "click", () => {
      const links = page.querySelectorAll<HTMLAnchorElement>("#gallery-try a");
      const photos = [0, 5, 7].flatMap((n) => {
        const link = links[n];
        const img = link?.querySelector("img");
        return link && img ? [{ src: link.href, small: img.src, alt: img.alt }] : [];
      });
      openGallery(photos, { look: "gallery-iris" });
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
