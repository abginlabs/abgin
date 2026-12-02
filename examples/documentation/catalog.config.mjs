import inventory from "./examples.json" with { type: "json" };

export default {
  base: "./",
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: { input: ["index.html", ...inventory.examples.map(({ page }) => page)] },
  },
};
