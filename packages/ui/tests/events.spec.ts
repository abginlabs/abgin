// The typed list of events (src/events.ts) against what the behaviors really send, both ways: every event a behavior
// dispatches is in the list with the detail type it sends, and every event in the list is sent somewhere.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "src");
const files = readdirSync(SRC).filter((f) => f.endsWith(".ts") && f !== "events.ts");
const code = new Map(files.map((f) => [f, readFileSync(join(SRC, f), "utf8")]));

/** The names behind constants: `export const CONFIRM_EVENT = "abgin:confirm"`. */
const constants = new Map<string, string>();
for (const text of code.values())
  for (const [, name, value] of text.matchAll(/export const ([A-Z_]+) = "(abgin:[a-z-]+)"/g))
    constants.set(name!, value!);

/** What the behaviors send: event name to the detail types it is sent with. */
const sent = new Map<string, Set<string>>();
for (const [file, text] of code)
  for (const [, type, name] of text.matchAll(/new CustomEvent(?:<(\w+)>)?\(\s*("abgin:[a-z-]+"|[A-Z_]+)/g)) {
    const event = name!.startsWith('"') ? name!.slice(1, -1) : constants.get(name!);
    if (!event) continue;
    expect(type, `${file} sends ${event} without a detail type`).toBeDefined();
    sent.set(event, (sent.get(event) ?? new Set()).add(type!));
  }

/** The list: event name to the detail types it names. */
const listed = new Map<string, Set<string>>();
for (const [, event, types] of readFileSync(join(SRC, "events.ts"), "utf8").matchAll(
  /"(abgin:[a-z-]+)": CustomEvent<([^>]+)>;/g,
))
  listed.set(event!, new Set(types!.split("|").map((t) => t.trim())));

describe("the typed list of events", () => {
  it("names every event a behavior sends, with the detail it sends", () => {
    expect(sent.size).toBeGreaterThanOrEqual(12);
    for (const [event, types] of sent) expect(listed.get(event), event).toEqual(types);
  });

  it("names no event that no behavior sends", () => {
    expect([...listed.keys()].filter((event) => !sent.has(event))).toEqual([]);
  });
});
