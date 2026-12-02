// Abgin in a Laravel application: plain ES modules from npm, bundled by Vite. Automatic mounting follows Livewire's
// morphs and wire:navigate's page swaps, so no Livewire hook is needed. With wire:navigate this module runs once.

import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { createToaster } from "@abgin/ui/toast";

window.abginStarts = (window.abginStarts ?? 0) + 1;
if (!window.abgin) {
  const scope = createScope();
  const auto = autoInit(scope);
  const toaster = createToaster(scope, { label: "Notifications" });
  window.abgin = { scope, auto, toaster };
  // `$this->dispatch('notify', message: '...')` in a Livewire component arrives as a browser event.
  window.addEventListener("notify", (event) => {
    toaster.show({ message: event.detail.message, color: "success" });
  });
}
