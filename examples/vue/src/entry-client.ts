import "@abgin/css/standard.css";
import "./app.css";
import { createSSRApp } from "vue";
import App from "./App.vue";

const app = createSSRApp(App);
app.config.warnHandler = (message) => {
  // Hydration mismatches are warnings in Vue; the smoke test fails on any console error.
  console.error(`Vue: ${message}`);
};
app.mount("#app");
