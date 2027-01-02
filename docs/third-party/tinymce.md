# TinyMCE

[TinyMCE](https://www.tiny.cloud) is a text editor. `tinymceLook` gives it the look of Abgin: its buttons are `btn`, its menus
`dropdown-menu`, its dialogs `modal-box`, its fields `input`. So every style, every theme, dark mode and the density reach
it, and so does a theme of your own. TinyMCE does the editing, and you keep all of its options.

It works with TinyMCE 8. TinyMCE is not a part of Abgin: you install it, and it has [a license of its own](#license).

## Add it

```sh
npm install @abgin/abgin tinymce
```

```js
import tinymce from "tinymce";
import "tinymce/models/dom";
import "tinymce/themes/silver";
import "tinymce/icons/default";
import "tinymce/skins/ui/oxide/skin.js";
import "tinymce/skins/ui/oxide/content.js";
import "tinymce/plugins/lists";
import "tinymce/plugins/link";

import "@abgin/abgin/css";
import "@abgin/abgin/css/third-party/tinymce.css";
import { tinymceLook } from "@abgin/abgin";

tinymce.init(
  tinymceLook({
    selector: "#story",
    license_key: "gpl",
    plugins: "lists link",
  }),
);
```

`standard.css` has every component the editor wears. With single stylesheets, take `button`, `menu`, `dropdown`, `modal`,
`input`, `textarea`, `checkbox`, `tooltip`, `toolbar` and `alert`. In Glass, add `@abgin/abgin/styles/glass.css` as for any
other page.

The small packages have the same: `@abgin/ui/tinymce` and `@abgin/css/third-party/tinymce.css`.

### Without a build step

`dist/tinymce.js` of `@abgin/abgin` is one file with nothing to import. TinyMCE finds its skin and plugins beside
`tinymce.min.js`.

```html
<script src="/tinymce/tinymce.min.js"></script>
<script type="module">
  import { tinymceLook } from "/abgin/tinymce.js";

  tinymce.init(tinymceLook({ selector: "textarea", license_key: "gpl" }));
</script>
```

### With Tailwind

Import the stylesheet after the plugin. The word `tinymceLook` in your sources brings the classes, with a space or a quote on
both sides, as in `import { tinymceLook } from`. In an import over several lines, add `@source inline("tinymceLook");`.

```css
@import "tailwindcss";
@plugin "@abgin/abgin/tailwind";
@import "@abgin/abgin/css/third-party/tinymce.css";
```

### In React, Vue, Angular and Svelte

TinyMCE has a component for each. Give it what `tinymceLook` returns. Make the options once, outside of the component.

```jsx
import { Editor } from "@tinymce/tinymce-react";

const options = tinymceLook({ plugins: "lists link", menubar: false });

<Editor licenseKey="gpl" init={options} />;
```

## What it sets

| Option | Value |
|---|---|
| `skin` | TinyMCE's own (`oxide`, or the one you name), in a layer under Abgin's components |
| `content_css` | `false`. Yours is loaded if you give one |
| `content_style` | The look of [Prose](../PROSE.md), then yours |
| `body_class` | `prose`, and yours. Add `prose-lg` for larger text |
| `directionality` | The direction around the editor, unless you say one |
| `preview_styles` | The letters of a format in the list of formats, without its color |

`icons` in the second argument replaces drawings by TinyMCE's names: `tinymceLook(options, { icons: { bold: "<svg …>" } })`.

## The text

The page inside the editor is a document of its own, in a frame. It gets the values that the tokens have around the editor, and
again when the theme, the style or the density changes, on the page or on any part around the editor.

Show the saved HTML in `<article class="prose">`, and it looks as it did in the editor. Clean it on your server before you show
it: anyone can send you any HTML.

With `inline: true` the text is a part of your page. Give that element the class `prose` yourself. With a build step, import
`tinymce/skins/ui/oxide/content.inline.js` too.

## In a dialog

An editor in a `<dialog>` or a popover opens its menus and dialogs in there, because nothing else on the page can be reached
meanwhile. Escape closes what TinyMCE opened first, and your dialog next.

## Right-to-left

The text follows the direction around the editor. The menus follow the language: load a language pack of TinyMCE and set
`language`.

## License

TinyMCE is under the GNU General Public License, version 2 or later, or under a commercial license of Tiny. `license_key: "gpl"`
says that you use the first. Abgin is MIT, and has no code of TinyMCE in it. Which license your app needs is between you and
Tiny: [TinyMCE's license page](https://www.tiny.cloud/legal/tinymce-licensing/) explains it.
