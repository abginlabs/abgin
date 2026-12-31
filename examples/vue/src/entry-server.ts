// Server rendering: the same components to HTML. Importing @abgin/abgin on the server is safe; nothing runs until mounted.

import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import App from "./App.vue";

export function render(): Promise<string> {
  return renderToString(createSSRApp(App));
}
