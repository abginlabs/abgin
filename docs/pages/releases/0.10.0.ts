import type { Release } from "../kit/release.ts";

export const release: Release = {
  date: "2026-12-31",
  lead: "All of Abgin in one install.",
  improved: [
    ["installation", "`@abgin/abgin` has every component, style and widget. Visitors get only what you import."],
    ["installation", "`css/all.css` has all components in one file, for a quick start."],
    ["use-with-ai", "`@abgin/mcp` answers with the one install line."],
  ],
  fixed: [["installation", "The phone app of `npm create @abgin` builds again."]],
  // Only a type note in its script, nothing a person sees.
  quiet: "tour",
};
