import type { Scope } from "@abgin/core/lifecycle";
import type { Site } from "./kit/page.ts";

const OURS: Readonly<Record<string, readonly string[]>> = {
  "cropper-first": ["boat.jpg"],
  "cropper-round": ["tree.jpg"],
  "cropper-many": ["falls.jpg", "poppies.jpg"],
};

/** The buttons choose a photo of ours, as if people had picked it from their own. */
export function start(page: HTMLElement, scope: Scope, site: Site) {
  for (const button of page.querySelectorAll<HTMLElement>("[data-cropper-try]"))
    scope.listen(button, "click", () => {
      const name = button.dataset["cropperTry"] ?? "";
      const input = page.querySelector<HTMLInputElement>(`#${name}`);
      if (!input) return;
      void Promise.all(
        (OURS[name] ?? []).map(
          async (photo) =>
            // It gets the time of now, so the field asks again about a photo it had before.
            new File([await (await fetch(site.picture(photo))).blob()], photo, { type: "image/jpeg" }),
        ),
      ).then((files) => {
        if (scope.disposed) return;
        const chosen = new DataTransfer();
        for (const file of files) chosen.items.add(file);
        input.files = chosen.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
}
