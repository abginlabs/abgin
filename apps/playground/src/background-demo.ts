const root = document.documentElement;
const images = document.querySelectorAll<HTMLElement>("#image-scene, #glass-cover");
const appearance = document.querySelector<HTMLSelectElement>("#appearance");
const status = document.querySelector("#glass-backend");
const labels = document.querySelectorAll("[data-rendering-for]");
let optics: { refresh(): void; close(): void } | null = null;

function showPath(text: string): void {
  if (status) status.textContent = text;
  for (const label of labels) label.textContent = text;
}

function setAppearance(mode: string): void {
  root.dataset["appearance"] = mode === "standard" ? "standard" : "glass";
  if (mode !== "optical") {
    optics?.close();
    optics = null;
    showPath(mode === "standard" ? "Standard appearance" : "CSS Glass");
    return;
  }
  showPath("Checking WebGL availability");
  root.dataset["quality"] = document.querySelector<HTMLSelectElement>("#quality")?.value ?? "balanced";
  void import("./background-glass.ts")
    .then(({ enableBackgroundGlass }) => {
      if (appearance?.value === "optical" && !optics) optics = enableBackgroundGlass();
    })
    .catch(() => {
      if (appearance?.value === "optical") showPath("CSS Glass · WebGL could not start");
    });
}

for (const select of document.querySelectorAll<HTMLSelectElement>(".background-demo-controls select")) {
  select.addEventListener("change", () => {
    switch (select.id) {
      case "theme":
        root.dataset["theme"] = select.value;
        break;
      case "appearance":
        setAppearance(select.value);
        break;
      case "quality":
        root.dataset["quality"] = select.value;
        break;
      case "direction":
        root.dir = select.value;
        break;
      case "fit":
        for (const image of images) {
          image.classList.toggle("background-cover", select.value === "cover");
          image.classList.toggle("background-contain", select.value === "contain");
        }
        break;
      case "focal":
        for (const image of images) image.style.setProperty("--ab-background-position", select.value);
        break;
    }
    optics?.refresh();
  });
}

const recovery = document.querySelector<HTMLImageElement>("#glass-recovery img");
const retry = document.querySelector<HTMLButtonElement>("#retry-background");
const wide = document.querySelector<HTMLImageElement>("#glass-cover img");
if (recovery && retry && wide) {
  const broken = recovery.src;
  retry.addEventListener("click", () => {
    const restore = recovery.src === broken;
    recovery.src = restore ? wide.src : broken;
    retry.textContent = restore ? "Break image again" : "Restore image";
    optics?.refresh();
  });
}
