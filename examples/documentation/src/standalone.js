import { start } from "../node_modules/@abgin/abgin/dist/abgin.js";

const optical = new URLSearchParams(location.search).has("optical");
if (optical) document.documentElement.dataset.appearance = "glass";
const app = start({ glass: optical && { allowSoftware: true } });
await app.ready;
document.getElementById("dark-theme").addEventListener("click", () => {
  document.documentElement.dataset.theme = "dark";
});
document.documentElement.dataset.ready = "true";
