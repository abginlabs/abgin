// Stylelint rule `abgin/inner-corner`: a corner inside another corner has a name (COMPONENT_STANDARD.md section 2.11).
// When a part sits inside a rounded box with room around it, its corner is the box's corner less that room, so the two
// curves run side by side. That corner is a custom property, --ab-private-<component>-inner-radius or a component token,
// worked out where it is used, as
//   max(0px, calc(<outer corner> - <room>))
// or, for a part that must never look square, such as a row in a list you choose from,
//   max(var(--ab-radius-indicator), calc(<outer corner> - <room>))
// and the corner itself takes var() of it. One formula, read the same way everywhere, until CSS @function is in every
// browser and can be the one place for it.
import stylelint from "stylelint";

const ruleName = "abgin/inner-corner";
const messages = stylelint.utils.ruleMessages(ruleName, {
  unnamed: (property) =>
    `"${property}" works out an inner corner itself. Name it, as --ab-private-<component>-inner-radius, and use var() of it`,
  unclamped: (property) =>
    `"${property}" is an inner corner without a floor. Write it as max(0px, calc(outer - room)), or with --ab-radius-indicator`,
});

/** The corners: border-radius and its longhands, and a custom property that names one. */
const CORNER = /^(?:border(?:-[a-z]+)*-radius|--[\w-]*radius)$/;
/** A subtraction inside calc(): the outer corner less the room. */
const LESS = /calc\([^;]*\s-\s/;

const rule = (enabled) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: enabled, possible: [true] })) return;
  root.walkDecls(CORNER, (decl) => {
    const value = decl.value.replace(/\/\*[^]*?\*\//g, " ").trim();
    if (!LESS.test(value)) return;
    const named = decl.prop.startsWith("--");
    if (named && /^max\(\s*(?:0(?:px)?|var\(--ab-radius-indicator\))\s*,/.test(value)) return;
    stylelint.utils.report({
      ruleName,
      result,
      node: decl,
      message: named ? messages.unclamped(decl.prop) : messages.unnamed(decl.prop),
    });
  });
};
rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = {
  url: "https://github.com/abginlabs/abgin/blob/main/docs/spec/COMPONENT_STANDARD.md#211-grouping-and-emphasis",
};

export default stylelint.createPlugin(ruleName, rule);
