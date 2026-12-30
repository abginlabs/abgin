import { setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.8.1",
  name: "laravel",
  title: "Laravel",
  source: "examples/laravel/README.md",
  lead: "Blade and Livewire write the HTML, Abgin gives it its look. One command and two files.",
  install: "npm install [[@abgin/tailwind @abgin/core @abgin/ui]]",
  installNote: "A new Laravel app comes with Tailwind, so Abgin joins it as a plugin.",
  styles: `/* resources/css/app.css */
@import 'tailwindcss';
[[@plugin '@abgin/tailwind';]]`,
  script: `// resources/js/app.js
${start}`,
  where: "a view, such as resources/views/welcome.blade.php",
  check: (tabs) => `<!-- In the head of the page -->
[[@vite(['resources/css/app.css', 'resources/js/app.js'])]]

<!-- In its body -->
${tabs}`,
  samples: [
    {
      title: "A form with errors",
      note: "Laravel checks the form, and the field shows what it says.",
      columns: true,
      code: `<div class="field">
  <label class="field-label" for="email">Email</label>
  <input [[@class(['input', 'input-error' => $errors->has('email')])]]
    id="email" name="email" value="{{ old('email') }}">
  [[@error('email')]]
    <p class="field-error">{{ $message }}</p>
  @enderror
</div>`,
      live: `<div class="field">
  <label class="field-label" for="email">Email</label>
  <input class="input input-error" id="email" name="email" value="sara@" aria-invalid="true" aria-describedby="email-error">
  <p class="field-error" id="email-error">The email field must be a valid email address.</p>
</div>`,
    },
  ],
  app: `laravel new shop
cd shop
composer run dev`,
  tailwind: {
    title: "Without Tailwind",
    text: "Install @abgin/css in the place of @abgin/tailwind. This is the whole of resources/css/app.css then. The plugin on the page for Vite keeps only what your views use.",
    code: `@import "[[@abgin/css]]";`,
  },
  points: [
    "With daisyUI or MaryUI in the same app, read Beside another library first.",
    "You need no PHP package. Abgin is CSS and a little JavaScript, and Vite puts both into your app.",
    "Livewire needs nothing more. Its guide shows a switch that saves and tabs that stay open.",
    "With Inertia the two files stay the same. The guides for React and Vue show the components.",
    'An app in Persian or Arabic needs dir="rtl" on the html element, and nothing else.',
  ],
});
