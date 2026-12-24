// Abgin's colors use light-dark(). Every browser here has it, so the build leaves it as it is: rewritten for older
// browsers, it would follow only the light and dark modes set in the stylesheets the build saw.
/** @type {import("vite").UserConfig} */
export default {
  build: { cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"] },
};
