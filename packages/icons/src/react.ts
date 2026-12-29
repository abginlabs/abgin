// `@abgin/icons/react`: the icons of a set as elements of React, or of anything with the same createElement, such as
// Preact. The app hands over its own createElement, so this file needs no React and fits every version of it.
//
//   export const Icon = iconComponent(createElement, createIconSet({ icons, ...hugeicons }));
//   <Icon name="home-01" size="lg" />

import type { IconOptions, IconSet } from "./index.js";

export interface IconProps<Name extends string = string> extends IconOptions {
  readonly name: Name;
  /** Further classes, as React names them. */
  readonly className?: string;
}

/** A component that draws an icon of `set` by its name. `Name` may list the names, so a typo shows in the editor. */
export function iconComponent<Element, Name extends string = string>(
  createElement: (type: "svg", props: Record<string, unknown>) => Element,
  set: Pick<IconSet, "parts">,
): (props: IconProps<Name>) => Element {
  return ({ name, className, ...options }) => {
    const names = [options.class, className].filter(Boolean).join(" ");
    const { attributes, body } = set.parts(name, names ? { ...options, class: names } : options);
    const props: Record<string, unknown> = { dangerouslySetInnerHTML: { __html: body } };
    for (const [key, value] of Object.entries(attributes))
      props[key === "class" ? "className" : /^(aria|data)-/.test(key) ? key : camel(key)] =
        key === "style" ? styles(value) : value;
    return createElement("svg", props);
  };
}

const camel = (name: string): string => name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** `fill: red; stroke-width: 2` as the object React takes. A custom property keeps its name. */
const styles = (text: string): Record<string, string> =>
  Object.fromEntries(
    text
      .split(";")
      .map((line) => /^\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(line))
      .filter((match) => match !== null)
      .map(([, name = "", value = ""]) => [name.startsWith("--") ? name : camel(name), value]),
  );
