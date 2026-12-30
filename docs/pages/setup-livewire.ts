import { indent, setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.9.0",
  name: "livewire",
  title: "Livewire",
  source: "examples/laravel/README.md",
  lead: "Livewire changes the page, Abgin keeps it in shape. The setup is the one of Laravel, and nothing on top.",
  install: "composer require livewire/livewire\nnpm install [[@abgin/tailwind @abgin/core @abgin/ui]]",
  styles: `/* resources/css/app.css */
@import 'tailwindcss';
[[@plugin '@abgin/tailwind';]]`,
  script: `// resources/js/app.js
${start}`,
  scriptNote: "Livewire brings its own script by itself. This one is for tabs, menus and a few more.",
  where: "the view of a component, such as resources/views/livewire/orders.blade.php",
  check: (tabs) => `<div>
  ${indent(tabs, 2)}
</div>`,
  samples: [
    {
      title: "A switch that saves",
      note: "It is a real checkbox, so wire:model knows it.",
      code: `<label class="field-inline">
  <input class="toggle" type="checkbox" role="switch" [[wire:model.live="express"]]>
  <span class="field-label">Express delivery</span>
</label>`,
      live: `<label class="field-inline">
  <input class="toggle" type="checkbox" role="switch" checked>
  <span class="field-label">Express delivery</span>
</label>`,
    },
    {
      title: "A button that waits",
      note: "While the server works, the button shows it and takes no second press.",
      code: `<button class="btn btn-primary" [[wire:click="save" wire:loading.attr="aria-busy"]]>Save</button>`,
      live: `<button class="btn btn-primary" aria-busy="true">Save</button>`,
    },
    {
      title: "A field with an error",
      columns: true,
      code: `<div class="field">
  <label class="field-label" for="task">New task</label>
  <input [[@class(['input', 'input-error' => $errors->has('task')])]] id="task" wire:model="task">
  [[@error('task')]]
    <p class="field-error">{{ $message }}</p>
  @enderror
</div>`,
      live: `<div class="field">
  <label class="field-label" for="task">New task</label>
  <input class="input input-error" id="task" aria-invalid="true" aria-describedby="task-error">
  <p class="field-error" id="task-error">The task field is required.</p>
</div>`,
    },
    {
      title: "Tabs that stay open",
      note: "After an update Livewire writes the HTML of the server again. This keeps the tab people chose.",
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
composer require livewire/livewire
composer run dev`,
  tailwind: {
    title: "Without Tailwind",
    text: "Install @abgin/css in the place of @abgin/tailwind. This is the whole of resources/css/app.css then.",
    code: `@import "[[@abgin/css]]";`,
  },
  points: [
    "Every component works after an update and after wire:navigate. You start nothing again.",
    "What people typed or chose stays. An open calendar closes, and a voice recording ends: put wire:ignore around those.",
    "Parts that an @if brings later work by themselves.",
    'An app in Persian or Arabic needs dir="rtl" on the html element, and nothing else.',
  ],
});
