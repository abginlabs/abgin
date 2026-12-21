// Stylelint rule `abgin/named-gap`: the distance between two things has a name (COMPONENT_STANDARD.md section 2.11). A
// gap, a margin, or a component token for one takes `var(--ab-gap-tight)` to `var(--ab-gap-page)`, or a token made from
// them, and no length of its own. Zero, `auto`, percentages, and the width of a line are fine. A distance inside a
// drawing, or one that isn't between two things, says why:
//   /* stylelint-disable-next-line abgin/named-gap -- the stars of one rating are a drawing */
import stylelint from "stylelint";

const ruleName = "abgin/named-gap";
const messages = stylelint.utils.ruleMessages(ruleName, {
  rejected: (property, found) =>
    `"${property}" uses ${found}. Give the distance a name, --ab-gap-tight to --ab-gap-page, or say why it has none`,
});

/** `gap`, `margin-inline`, and component tokens such as `--ab-card-gap`; not the named gaps themselves. */
const DISTANCE = /^(?:(?:row-|column-)?gap|margin(?:-.+)?|--(?!ab-gap-)[\w-]*-(?:gap|margin))$/;
/** A length with a unit, or the base step of the spacing scale. A name such as `--ab-gap-2rem` is not a length. */
const OWN_LENGTH =
  /(?<![\w.-])-?(\d*\.?\d+)(?:rem|em|px|ch|ex|lh|rlh|cap|ic|vw|vh|vi|vb|cm|mm|in|pt|pc|q)\b|var\(\s*--ab-space\s*[,)]/gi;

const rule = (enabled) => (root, result) => {
  if (!stylelint.utils.validateOptions(result, ruleName, { actual: enabled, possible: [true] })) return;
  root.walkDecls(DISTANCE, (decl) => {
    const value = decl.value.replace(/\/\*[^]*?\*\//g, " ");
    // The safe area of a phone belongs to the phone: `max(var(--ab-gap-group), env(safe-area-inset-left, 0px))`.
    const own = [...value.replace(/env\([^()]*\)/g, " ").matchAll(OWN_LENGTH)].find(
      (m) => m[1] === undefined || Number(m[1]) !== 0,
    );
    if (own)
      stylelint.utils.report({
        ruleName,
        result,
        node: decl,
        word: own[0],
        message: messages.rejected(decl.prop, own[0].replace(/[,)]$/, ")")),
      });
  });
};
rule.ruleName = ruleName;
rule.messages = messages;
rule.meta = {
  url: "https://github.com/abginlabs/abgin/blob/main/docs/spec/COMPONENT_STANDARD.md#211-grouping-and-emphasis",
};

export default stylelint.createPlugin(ruleName, rule);
