// Server rendering: the same components to HTML. Importing @abgin/abgin on the server is safe; nothing runs until an effect.

import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App.tsx";

export function render(): string {
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
