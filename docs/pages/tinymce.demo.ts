import type { Scope } from "@abgin/core/lifecycle";
import { tinymceLook } from "@abgin/ui/tinymce";
import type { Site } from "./kit/page.ts";

interface Editor {
  remove(): void;
}
interface Tinymce {
  init(options: object): Promise<Editor[]>;
}

const tools = "undo redo | blocks | bold italic underline | align bullist numlist | link image table | code";
const small = { plugins: "lists link", menubar: false };

const editors: Record<string, object> = {
  recipe: { plugins: "lists link image table code searchreplace wordcount", toolbar: tools, height: 420 },
  comment: { ...small, toolbar: "bold italic | bullist numlist | link", statusbar: false, height: 200 },
  letter: { ...small, toolbar: "blocks | bold italic | link", inline: true },
  note: { ...small, toolbar: "bold italic | bullist numlist | link", height: 240 },
};

/** The editors start when the page comes near them. Without TinyMCE on the website, the plain fields stay. */
export function start(page: HTMLElement, scope: Scope, site: Site) {
  const begin = async (target: HTMLElement) => {
    const tinymce = (await scope.settle(site.library?.("tinymce") ?? Promise.resolve())) as Tinymce | undefined;
    if (!tinymce) return;
    const made = await tinymce.init(
      tinymceLook({ ...editors[target.id], target, license_key: "gpl", promotion: false, convert_urls: false }),
    );
    scope.onDispose(() => {
      for (const editor of made) editor.remove();
    });
  };
  const near = scope.track(
    new IntersectionObserver(
      (seen) => {
        for (const { isIntersecting, target } of seen) {
          if (!isIntersecting) continue;
          near.unobserve(target);
          // Leaving the page while it loads is no mistake.
          begin(target as HTMLElement).catch(() => undefined);
        }
      },
      { rootMargin: "400px" },
    ),
  );
  for (const id of Object.keys(editors)) {
    const field = page.querySelector(`#${id}`);
    if (field) near.observe(field);
  }
}
