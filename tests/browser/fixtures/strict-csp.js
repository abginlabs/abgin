import { start } from "/packages/abgin/dist/abgin.js";

const root = document.documentElement;
const mode = new URLSearchParams(location.search).get("mode");
const errors = [];
document.addEventListener("securitypolicyviolation", (event) => {
  errors.push(event.effectiveDirective);
  root.dataset.errors = JSON.stringify(errors);
});
root.dataset.errors = "[]";

if (mode !== "standard") {
  root.dataset.appearance = "glass";
  root.dataset.quality = mode;
}

const app = start({
  glass: mode === "balanced" && { allowSoftware: true },
  onError: (error) => {
    errors.push(String(error));
    root.dataset.errors = JSON.stringify(errors);
  },
});
const toaster = await app.toaster();
await app.ready;

document.getElementById("surface").addEventListener("click", () => {
  toaster.show({ message: "<strong>Message as text</strong>", duration: Infinity });
});
document.getElementById("stop").addEventListener("click", () => {
  app.stop();
  root.dataset.stopped = "true";
});
root.dataset.ready = "true";
