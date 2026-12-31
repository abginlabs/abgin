// The whole integration: behaviors start after React has rendered (and hydrated), follow what React adds, changes, and
// removes, and stop with the component. In Strict Mode React runs the effect twice; the first start is stopped before
// the second, so every behavior is mounted once.

import { useEffect } from "react";
import { start } from "@abgin/abgin";

export function useAbgin(): void {
  useEffect(() => {
    const abgin = start();
    return () => {
      abgin.stop();
    };
  }, []);
}
