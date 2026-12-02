import { describe, expect, it, vi } from "vitest";
import { defineBehavior } from "../src/behavior.ts";

class Node extends EventTarget {
  isConnected = true;
}

describe("defineBehavior: navigation teardown", () => {
  it("prune() releases listeners of elements removed without unmount()", () => {
    const clicks = vi.fn();
    const behavior = defineBehavior<Node>({
      name: "demo",
      setup: (el, scope) => {
        scope.listen(el, "click", clicks);
      },
    });
    const stays = new Node();
    const leaves = new Node();
    behavior.mount(stays);
    behavior.mount(leaves);
    leaves.isConnected = false;
    expect(behavior.prune()).toBe(1);
    leaves.dispatchEvent(new Event("click"));
    stays.dispatchEvent(new Event("click"));
    expect(clicks).toHaveBeenCalledOnce();
    expect(behavior.isMounted(leaves)).toBe(false);
    expect(behavior.isMounted(stays)).toBe(true);
  });
});
