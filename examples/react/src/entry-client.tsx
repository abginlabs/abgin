import "@abgin/css/standard.css";
import "./app.css";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { App } from "./App.tsx";

const container = document.getElementById("app");
if (!container) throw new Error("#app is missing");
hydrateRoot(
  container,
  <StrictMode>
    <App />
  </StrictMode>,
  {
    onRecoverableError(error) {
      // A hydration mismatch is reported here; the smoke test fails on any console error.
      console.error("Hydration error:", error);
    },
  },
);
