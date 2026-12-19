# @abgin/create

Start a new Abgin app with one command:

```sh
npm create @abgin@latest my-app
cd my-app
npm install
npm run dev
```

It asks which starter you want, writes a small [Vite](https://vite.dev) project into `my-app`, and tells you what to
type next. About a minute later the app is running in your browser.

## The starters

| Starter | Name | What you get |
| --- | --- | --- |
| Phone app | `app` | Fern, a plant care app for phones: screens that slide, sheets, swipe actions, a tab bar, and a switch between English and Persian. |
| Dashboard | `dashboard` | The back office of a small shop: a sidebar, figures, a sales chart, best sellers, and a table of orders with search, pages, and a menu on each row. |
| Landing page | `landing` | A product page: a hero, features, steps, stories, prices that switch between monthly and yearly, questions, and a sign-up form. |

Every starter works in Standard and Glass, in light and dark, and on a phone. Each one is an example page of this
repository with its own browser tests, so a new app starts from a page that is checked for accessibility in every look.

## Options

```sh
npm create @abgin@latest my-shop -- --template dashboard --color "#c2410c"
```

| Option | What it does |
| --- | --- |
| `--template <name>` | Picks the starter without asking: `app`, `dashboard`, or `landing`. |
| `--color <color>` | Makes `src/theme.css` from your brand color, such as `#0a84ff` or `oklch(0.6 0.2 250)`. Buttons, links, focus rings, and charts follow it, in light and dark. |
| `--force` | Writes into a folder that already has files. Files with the same names are replaced. |
| `--help`, `--version` | Shows the help or the version. |

The `--` passes the options through `npm create` to this command. With pnpm, Yarn, or Bun, use `pnpm create @abgin`,
`yarn create @abgin`, or `bun create @abgin` instead; the command then prints that tool's install and run commands.

When nobody is at the keyboard, as in a script or CI, the command doesn't ask: it uses `my-abgin-app` and the `app`
starter unless you name them.

## What's in a new app

| File | What it holds |
| --- | --- |
| `index.html` | The page: Abgin components written as plain HTML. |
| `src/main.ts` | The Abgin stylesheets, then the code that fills the page and makes it work. |
| `src/style.css` | The layout of this page. Abgin draws the components. |
| `src/theme.css` | Your colors, corners, density, glass, and motion. Empty means Abgin's built-in themes. |
| `src/icons.ts` | The icons, drawn wherever the page says `data-icon`. Use any icon set the same way. |
| `README.md` | Where everything is, and how to make it yours. |

The app depends on `@abgin/css`, `@abgin/core`, and `@abgin/ui` at the same version as this command, and on Vite and
TypeScript for building.

## From code

The same thing without the questions, for tools of your own:

```ts
import { createApp, starters } from "@abgin/create";

starters(); // [{ name: "app", title: "Phone app", ... }, ...]
const app = createApp({ directory: "my-shop", template: "dashboard", color: "#c2410c" });
app.files; // [".gitignore", "public/favicon.svg", ..., "package.json"]
```

`createApp` throws a readable error, before writing anything, for an unknown starter, a color it can't read, or a
folder that isn't empty (pass `overwrite: true` to write into it anyway).

## License

MIT
