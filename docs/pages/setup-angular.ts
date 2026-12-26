import { imports, setupPage } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.6.0",
  name: "angular",
  title: "Angular",
  source: "examples/README.md",
  lead: "Abgin is classes on the elements you already write. There is no module to import.",
  styles: `/* src/styles.css */
[[@import "@abgin/css";]]`,
  script: `// src/main.ts
import { bootstrapApplication } from "@angular/platform-browser";
import { appConfig } from "./app/app.config";
import { App } from "./app/app";
${imports}

bootstrapApplication(App, appConfig)
  [[.then(() => autoInit(createScope()))]]
  .catch((error) => console.error(error));`,
  where: "src/app/app.html",
  check: (tabs) => tabs,
  samples: [
    {
      title: "A field with an error",
      note: "Bind the class to the state of the control.",
      codeOnly: true,
      code: `<div class="field">
  <label class="field-label" for="email">Email</label>
  <input class="input" [[[class.input-error]="email.touched && email.invalid"]]
    id="email" type="email" [formControl]="email" />
  @if (email.touched && email.invalid) {
    <p class="field-error">Write an address such as sara@example.com.</p>
  }
</div>`,
    },
  ],
  app: `npx @angular/cli@latest new shop
cd shop
npm start`,
  points: [
    "Tabs and menus that @if or @for adds later start by themselves.",
    "Put Abgin into src/styles.css, not into the styles of one component. Those reach only that component.",
  ],
});
