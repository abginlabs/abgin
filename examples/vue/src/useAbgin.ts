// The whole integration: behaviors start after Vue has mounted (or hydrated) the component, follow what Vue adds,
// changes, and removes, and stop with it. Nothing runs during server rendering.

import { onBeforeUnmount, onMounted } from "vue";
import { start, type Abgin } from "@abgin/abgin";

export function useAbgin(): void {
  let abgin: Abgin | null = null;
  onMounted(() => {
    abgin = start();
  });
  onBeforeUnmount(() => {
    abgin?.stop();
    abgin = null;
  });
}
