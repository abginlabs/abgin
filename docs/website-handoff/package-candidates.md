# Abgin package candidates

The review archive contains six `0.1.0` tarballs under `package-candidates/`. Use
`website-framework-reference.json` to identify their Core commit, versions, and public exports. Compare the
tarballs with the SHA-256 and SHA-512 digests in `package-hashes.json` before installing them.

| Package | Tarball | Where to start |
| --- | --- | --- |
| `@abgin/core` | `abgin-core-0.1.0.tgz` | Import `@abgin/core` or use `/config`, `/lifecycle`, `/features`, and `/scheduler`. |
| `@abgin/css` | `abgin-css-0.1.0.tgz` | Start with `/standard.css` or the root stylesheet for Standard and CSS Glass together. `/select` and the JSON exports support build-time selection and reference pages. |
| `@abgin/ui` | `abgin-ui-0.1.0.tgz` | Import individual subpaths such as `/tabs`, `/drawer`, `/clipboard`, or `/auto`. The package exports subpaths only. |
| `@abgin/glass` | `abgin-glass-0.1.0.tgz` | Use `/loader` and `/webgl` for an opt-in optical route. Supply the matching `@abgin/css/surfaces.json` and keep CSS Glass available. |
| `@abgin/tailwind` | `abgin-tailwind-0.1.0.tgz` | The root export is the Tailwind CSS 4 plugin. Its peer range is `^4.3.5`, with `4.3.5` as the verified baseline. |
| `abgin` | `abgin-0.1.0.tgz` | The root export is the browser-ready module with `start()`. `/manifest.json` describes the packaged files. |

## Install the reviewed tarballs

Place `package-candidates/` beside the consumer's `package.json`. The example uses npm and installs all six
packages so the consumer can exercise each distribution. The Website can choose the packages it needs.

```json
{
  "name": "abgin-website-candidate-check",
  "private": true,
  "type": "module",
  "dependencies": {
    "@abgin/core": "file:./package-candidates/abgin-core-0.1.0.tgz",
    "@abgin/css": "file:./package-candidates/abgin-css-0.1.0.tgz",
    "@abgin/glass": "file:./package-candidates/abgin-glass-0.1.0.tgz",
    "@abgin/ui": "file:./package-candidates/abgin-ui-0.1.0.tgz",
    "abgin": "file:./package-candidates/abgin-0.1.0.tgz"
  },
  "devDependencies": {
    "@abgin/tailwind": "file:./package-candidates/abgin-tailwind-0.1.0.tgz",
    "tailwindcss": "4.3.5"
  },
  "overrides": {
    "@abgin/core": "$@abgin/core"
  }
}
```

`@abgin/ui` and `@abgin/glass` depend on `@abgin/core@0.1.0` in their packed manifests. The override
points both to the same local tarball. Run `npm install`, keep the generated `package-lock.json` with the
tarball references, and use `npm ci` to repeat the install. Keep the tarballs available at those relative
paths in every checkout that uses that lockfile. The public `tailwindcss` peer comes from the registry or
its cache. The Abgin packages come from the review archive.

## Load styles and behavior

In a bundled reading page, import Standard CSS and opt into the article and example styles you use.

```css
@import "@abgin/css/standard.css";
@import "@abgin/css/prose.css";
@import "@abgin/css/components/code.css";
@import "@abgin/css/components/kbd.css";
```

For selective CSS, start with `/layers.css`, `/tokens.css`, and `/base.css`. Add `/utilities.css`, theme
files under `/themes/`, and individual `/components/*.css` as needed. Add `/background.css` for decorative
scenes. `/abgin.css` includes Standard and CSS Glass together. For a selective Glass build, use `/glass.css`
or the matching `/glass/base.css` and component files under `/glass/`. Apply `data-appearance="glass"`
where the page uses that appearance. The `abgin` package exports the same named CSS subpaths, including
`/abgin.css`, `/standard.css`, and the optional sheets. When serving its standalone module directly, retain
the `chunks/` directory next to `abgin.js`.

On an enhanced page, mount the behavior on its component and release it when the view is removed.

```js
import { tabs } from "@abgin/ui/tabs";

const exampleTabs = document.querySelector("#example-tabs");
if (exampleTabs) tabs.mount(exampleTabs);
// On teardown, call tabs.unmount(exampleTabs) for the mounted element.
```

The `examples/documentation/` fixture in the pinned Core source shows the selective CSS, standalone, and
Tailwind setups against the same markup. Use the [documentation consumption guide](documentation-consumption-guide.md)
to keep examples and their API references aligned with the package candidate.
