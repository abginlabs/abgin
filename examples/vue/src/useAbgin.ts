// The whole integration: behaviors start after Vue has mounted (or hydrated) the component, follow what Vue adds,
// changes, and removes, and stop with it. Nothing runs during server rendering.

import { onBeforeUnmount, onMounted } from "vue";
import { createScope, type Scope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";

export function useAbgin(): void {
  let scope: Scope | null = null;
  onMounted(() => {
    scope = createScope();
    autoInit(scope);
  });
  onBeforeUnmount(() => {
    scope?.dispose();
    scope = null;
  });
}
