// A minimal element tree for unit tests in Node: attributes, parents, and shadow roots, which is all that
// configuration resolution reads. Real-browser resolution is covered by tests/browser/config.e2e.ts.

import type { ConfigNode, ConfigTarget } from "../src/config.ts";

export class FakeElement implements ConfigNode, ConfigTarget {
  readonly attributes = new Map<string, string>();
  parentElement: FakeElement | null = null;
  root: { host: FakeElement } | null = null;

  constructor(attributes: Record<string, string> = {}) {
    for (const [name, value] of Object.entries(attributes)) this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  getRootNode(): unknown {
    return this.root ?? this;
  }
  append(child: FakeElement): FakeElement {
    child.parentElement = this;
    return child;
  }
  /** Attaches `child` as the top of a shadow tree hosted by this element. */
  attachShadowChild(child: FakeElement): FakeElement {
    child.root = { host: this };
    return child;
  }
}

/** A chain root > ... > leaf with the given attributes per level; returns every level. */
export function chain(...levels: Record<string, string>[]): FakeElement[] {
  const nodes = levels.map((attrs) => new FakeElement(attrs));
  for (let i = 1; i < nodes.length; i++) nodes[i - 1]!.append(nodes[i]!);
  return nodes;
}

export const noMedia = (): boolean => false;
export const media =
  (...matching: string[]) =>
  (query: string): boolean =>
    matching.includes(query);
