import { describe, expect, it } from "vitest";
import { documentationInventory, validateDocumentationInventory } from "../../tools/documentation-inventory.ts";

describe("documentation example inventory", () => {
  it("covers the public catalog with canonical, hashed sources", () => {
    const report = validateDocumentationInventory(documentationInventory());
    expect(report.componentCount).toBe(100);
    expect(report.examples.every((example) => example.sources.every(({ sha256 }) => sha256.length === 64))).toBe(true);
  });

  it("rejects duplicate IDs", () => {
    const inventory = documentationInventory();
    inventory.examples.push(inventory.examples[0]!);
    expect(() => validateDocumentationInventory(inventory)).toThrow("duplicate example ID");
  });

  it("rejects paths outside the source root before reading them", () => {
    const inventory = documentationInventory();
    inventory.examples[0]!.sources.push("../package.json");
    expect(() => validateDocumentationInventory(inventory)).toThrow("Disallowed example path");
  });

  it("rejects a missing source", () => {
    const inventory = documentationInventory();
    inventory.examples[0]!.sources.push("src/catalog/example-missing.ts");
    expect(() => validateDocumentationInventory(inventory)).toThrow(/example-missing/);
  });

  it("rejects an undeclared stylesheet", () => {
    const inventory = documentationInventory();
    inventory.examples[0]!.sources = [];
    expect(() => validateDocumentationInventory(inventory)).toThrow("Undeclared source");
  });

  it("rejects fabricated components and missing anchors", () => {
    const inventory = documentationInventory();
    const reading = inventory.examples.find(({ id }) => id === "reading")!;
    reading.components["data-grid"] = { anchor: "prose", interaction: "static" };
    expect(() => validateDocumentationInventory(inventory)).toThrow("Unknown component data-grid");
    delete reading.components["data-grid"];
    reading.components["button"]!.anchor = "unknown-anchor";
    expect(() => validateDocumentationInventory(inventory)).toThrow("Missing button specimen");
  });

  it("rejects a gap in catalog coverage", () => {
    const inventory = documentationInventory();
    const reading = inventory.examples.find(({ id }) => id === "reading")!;
    delete reading.components["accordion"];
    expect(() => validateDocumentationInventory(inventory)).toThrow("Missing component coverage: accordion");
  });
});
