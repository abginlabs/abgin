// `@abgin/create/theme`: a theme file as CSS, in Node, for a build or a script, as `@abgin/css/theme-build` has it. The
// `abgin-theme` command runs this. In a script: `writeFileSync("brand.css", buildTheme("brand.theme.json"))`.

export { buildTheme, readyThemes, ThemeFileError, tokenData } from "@abgin/css/theme-build";
