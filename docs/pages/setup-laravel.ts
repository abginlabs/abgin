import { setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "next",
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
    {
      title: "Livewire",
      note: "There is nothing to set up. After an update Livewire writes the HTML of the server again, and this keeps the tab people chose.",
      codeOnly: true,
      code: `<button class="tab" role="tab" [[wire:ignore.self]] id="open"
  aria-controls="open-panel" aria-selected="true">Open {{ count($open) }}</button>

<div class="tabs-panel" role="tabpanel" [[wire:ignore.self]] id="open-panel">
  @foreach ($open as $task)
    <p wire:key="{{ $task->id }}">{{ $task->name }}</p>
  @endforeach
</div>`,
    },
  ],
  app: `laravel new shop
cd shop
composer run dev`,
  tailwind: {
    title: "Without Tailwind",
    text: "Install @abgin/css in the place of @abgin/tailwind. This is the whole of resources/css/app.css then.",
    code: `@import "[[@abgin/css]]";`,
  },
  points: [
    "You need no PHP package. Abgin is CSS and a little JavaScript, and Vite puts both into your app.",
    "Menus, dialogs and tabs keep working after a Livewire update and after wire:navigate.",
    "With Inertia the two files stay the same. The guides for React and Vue show the components.",
    'An app in Persian or Arabic needs dir="rtl" on the html element, and nothing else.',
  ],
});
