// The whole integration: behaviors start after React has rendered (and hydrated), follow what React adds, changes, and
// removes, and stop with the component. In Strict Mode React runs the effect twice; the first scope is disposed before
// the second starts, so every behavior is mounted once.

import { useEffect } from "react";
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";

export function useAbgin(): void {
  useEffect(() => {
    const scope = createScope();
    autoInit(scope);
    return () => {
      scope.dispose();
    };
  }, []);
}
