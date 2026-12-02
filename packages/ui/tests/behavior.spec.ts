import { describe, expect, it, vi } from "vitest";
import { defineBehavior } from "../src/behavior.ts";

describe("defineBehavior", () => {
  it("mounts idempotently, releases listeners on unmount, and refuses mounts after dispose", () => {
    const clicks = vi.fn();
    const setup = vi.fn(
      (el: EventTarget, scope: { listen: (t: EventTarget, type: string, l: () => void) => unknown }) => {
        scope.listen(el, "click", clicks);
      },
    );
    const behavior = defineBehavior<EventTarget>({ name: "demo", setup });
    const el = new EventTarget();
    behavior.mount(el);
    behavior.mount(el);
    expect(setup).toHaveBeenCalledOnce();
    el.dispatchEvent(new Event("click"));
    behavior.unmount(el);
    el.dispatchEvent(new Event("click"));
    expect(clicks).toHaveBeenCalledOnce();
    behavior.dispose();
    behavior.mount(el);
    expect(behavior.isMounted(el)).toBe(false);
  });

  it("validates the behavior name", () => {
    expect(() => defineBehavior({ name: "Tabs", setup: () => {} })).toThrow(TypeError);
  });
});
