// Stylelint 18 with core rules only. COMPONENT_STANDARD.md section 8 requires logical properties for RTL.
// Explain intentionally physical properties in a `/* stylelint-disable-next-line */` comment.
const physical = [
  /^(margin|padding|border)-(left|right)(-|$)/,
  /^(left|right)$/,
  /^border-(top|bottom)-(left|right)-radius$/,
  /^(float|clear)$/,
];

export default {
  // An exception says why it is one, and goes when it is no longer needed.
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  plugins: ["./tools/stylelint-named-gap.js"],
  rules: {
    "property-disallowed-list": physical,
    "declaration-property-value-disallowed-list": { "text-align": ["left", "right"], float: ["left", "right"] },
    "color-no-invalid-hex": true,
    "declaration-block-no-duplicate-properties": [true, { ignore: ["consecutive-duplicates-with-different-values"] }],
    "property-no-unknown": [true, { ignoreProperties: ["text-size-adjust"] }],
    // A style names a role, :--control, which the styles build turns into the components that have it.
    "selector-pseudo-class-no-unknown": [true, { ignorePseudoClasses: ["/^--[a-z]+$/"] }],
    "selector-pseudo-element-no-unknown": true,
    "at-rule-no-unknown": true,
    "unit-no-unknown": true,
    "function-calc-no-unspaced-operator": true,
    "length-zero-no-unit": [true, { ignore: ["custom-properties"] }],
    "no-invalid-double-slash-comments": true,
    "comment-no-empty": true,
  },
  overrides: [
    {
      // What we ship, and the pages people start from. The playground's own pages are not held to it.
      files: ["packages/*/src/**/*.css", "examples/documentation/src/catalog/**/*.css"],
      rules: { "abgin/named-gap": true },
    },
  ],
};
