import type { Scope } from "@abgin/core/lifecycle";

/** Lets the first sample change with its settings, and its code with it. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("#to-top-settings");
  const week = page.querySelector<HTMLElement>("#to-top-try");
  const button = week?.querySelector<HTMLElement>(".to-top");
  const link = button?.querySelector("a");
  if (!form || !week || !button || !link) return;
  const icon = link.innerHTML;
  const sample = form.closest("section");
  const code = sample?.querySelector("pre code");
  const copy = sample?.querySelector<HTMLElement>("[data-docs-copy]");
  const strong = (text: string) => {
    const chosen = document.createElement("b");
    chosen.textContent = text;
    return chosen;
  };
  const draw = () => {
    const data = new FormData(form);
    const value = (name: string) => {
      const entry = data.get(name);
      return typeof entry === "string" ? entry : "";
    };
    const words = data.has("words");
    const goes = value("goes");
    const label = goes === "top" ? "Back to top" : "Back to Wednesday";
    const names = ["to-top", value("motion"), value("shows"), value("place")].filter(Boolean).join(" ");
    const up = data.has("up");
    if (up) button.dataset["toTop"] = "up";
    else delete button.dataset["toTop"];
    button.className = `${names} to-top-inside`;
    link.className = ["btn", words ? "btn-pill btn-lg" : "btn-circle btn-xl", value("color")].filter(Boolean).join(" ");
    link.setAttribute("href", goes === "top" ? "#top" : `#${week.id}-${goes}`);
    link.innerHTML = icon + (words ? label : "");
    if (words) link.removeAttribute("aria-label");
    else link.setAttribute("aria-label", label);
    if (!code) return;
    code.replaceChildren(
      '<div class="',
      strong(names),
      '"',
      up ? strong(' data-to-top="up"') : "",
      '>\n  <a class="',
      strong(link.className),
      '" href="',
      strong(`#${goes}`),
      words ? '"><svg>…</svg>' : `" aria-label="${label}"><svg>…</svg>`,
      words ? strong(label) : "",
      "</a>\n</div>",
    );
    if (copy) copy.dataset["docsCopy"] = code.textContent;
  };

  // A new motion plays once: out, and in again where the week was, or near its end when it was at the top.
  let playing = 0;
  const play = () => {
    clearTimeout(playing);
    const back = Math.max(week.scrollTop, week.clientHeight);
    week.scrollTo({ top: back, behavior: "instant" });
    playing = window.setTimeout(() => {
      week.scrollTo({ top: 0, behavior: "instant" });
      playing = window.setTimeout(() => {
        week.scrollTo({ top: back, behavior: "instant" });
      }, 1100);
    }, 60);
  };
  scope.listen(form, "input", (event) => {
    draw();
    if ((event.target as HTMLInputElement).name === "motion") play();
  });
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  scope.onDispose(() => {
    clearTimeout(playing);
  });
}
