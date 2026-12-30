<div align="center">

<p>
<a href="https://abgin.dev/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/abgin-dark.svg">
    <img src=".github/readme/abgin-light.svg" width="104" alt="Abgin">
  </picture>
</a>
</p>

**The open-source UI framework that changes its whole look with one word.**

[![npm](https://img.shields.io/npm/v/@abgin/css?style=flat-square&label=npm&color=6E41DB)](https://www.npmjs.com/package/@abgin/css)
[![MIT license](https://img.shields.io/badge/license-MIT-C62685?style=flat-square)](LICENSE)

**[Website](https://abgin.dev/)** ·
**[Docs](https://abgin.dev/docs/)** ·
**[Components](https://abgin.dev/docs/components/)** ·
**[Styles](https://abgin.dev/styles/)** ·
**[Themes](https://abgin.dev/themes/)** ·
**[Showcase](https://abgin.dev/showcase/)**

<a href="https://abgin.dev/styles/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/one-word-still.webp">
    <img src=".github/readme/one-word.webp" width="864" alt="One UI, endless styles. The word in data-style changes, and the same card with a knob, a slider and a button turns from glass to standard, clay, jelly, skeuo and neumorphism.">
  </picture>
</a>

</div>

## Change one word

```html
<html data-style="glass">
```

Make it `clay`, `jelly`, `skeuo`, `neumorphism` or `standard`. The rest of your HTML stays exactly as it is.
Put the word on the whole page, or on a single card. **[Try all six →](https://abgin.dev/styles/)**

## Start

A new app, in the style you pick:

```sh
npm create @abgin@latest my-app
```

Or add Abgin to the app you have:

```sh
npm install @abgin/css @abgin/styles
```

```css
@import "@abgin/css";
@import "@abgin/styles/glass.css";
```

```html
<body data-style="glass">
  <button class="btn btn-primary">Save scene</button>
</body>
```

It works wherever HTML does:
[Laravel](https://abgin.dev/docs/installation/laravel/) ·
[Livewire](https://abgin.dev/docs/installation/livewire/) ·
[React](https://abgin.dev/docs/installation/react/) ·
[Next.js](https://abgin.dev/docs/installation/nextjs/) ·
[Vue](https://abgin.dev/docs/installation/vue/) ·
[Nuxt](https://abgin.dev/docs/installation/nuxt/) ·
[Svelte](https://abgin.dev/docs/installation/svelte/) ·
[Angular](https://abgin.dev/docs/installation/angular/) ·
[Astro](https://abgin.dev/docs/installation/astro/) ·
[Django](https://abgin.dev/docs/installation/django/) ·
[Vite](https://abgin.dev/docs/installation/vite/) ·
[plain HTML](https://abgin.dev/docs/installation/html/)

## What you get

<table>
  <tr>
    <td><a href="https://abgin.dev/docs/components/"><b>100+&nbsp;components</b></a></td>
    <td>From a button to a calendar, charts, a command palette and split panes. Many are pure CSS.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/styles/"><b>6&nbsp;styles</b></a></td>
    <td>Standard, Glass, Neumorphism, Clay, Jelly and Skeuo. Each is a whole look, not only a color.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/themes/"><b>20&nbsp;themes</b></a></td>
    <td>Named after saffron, turquoise and the longest night, each by day and by night. Or <a href="https://abgin.dev/themes/generator/">mix your own</a>.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/widgets/"><b>33&nbsp;widgets</b></a></td>
    <td>Weather, music, orders, goals. <a href="https://abgin.dev/widgets/generator/">Design one</a> and copy its HTML.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/docs/move/"><b>Move</b></a></td>
    <td>Windows and cards people drag, resize and snap, with a mouse, a finger or the keyboard.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/taste/"><b>Taste</b></a></td>
    <td>One line dresses the whole app for Nowruz, winter or Halloween. One setting takes it off again.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/docs/accessibility/"><b>For&nbsp;everyone</b></a></td>
    <td>Keyboard, screen readers, less motion, light and dark, and <a href="https://abgin.dev/docs/right-to-left/">right to left</a>.</td>
  </tr>
  <tr>
    <td><a href="https://abgin.dev/docs/use-with-ai/"><b>Ready&nbsp;for&nbsp;AI</b></a></td>
    <td>The whole documentation as plain text, for the assistant that writes with you.</td>
  </tr>
</table>

<p align="center">
  <a href="https://abgin.dev/widgets/"><img src=".github/readme/widgets.webp" width="864" alt="Nine widgets in color: weather, revenue, a clock, a monthly goal, a music player, batteries, a calendar, orders and a to-do list."></a>
</p>

## Made with Abgin

A candy shop, a DJ deck, a whole desktop. All of them are made of the same components.

<table>
  <tr>
    <td width="50%">
      <a href="https://abgin.dev/showcase/lollop/"><img src=".github/readme/lollop.webp" alt="The Lollop website. The name stands there in large red jelly letters with jelly rabbits on them."></a><br>
      <a href="https://abgin.dev/showcase/lollop/"><b>Lollop</b></a>, a candy maker, in Jelly
    </td>
    <td width="50%">
      <a href="https://abgin.dev/showcase/lacquer/"><img src=".github/readme/lacquer.webp" alt="The Lacquer DJ deck, with two wheels, a mixer and orange lights."></a><br>
      <a href="https://abgin.dev/showcase/lacquer/"><b>Lacquer</b></a>, a DJ deck, in Skeuo
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="https://abgin.dev/showcase/madder/"><img src=".github/readme/madder.webp" alt="The Madder shop. A woman wears a red lipstick, with its shades to choose from beside her."></a><br>
      <a href="https://abgin.dev/showcase/madder/"><b>Madder</b></a>, a cosmetics shop, in Glass
    </td>
    <td width="50%">
      <a href="https://abgin.dev/showcase/orosi/"><img src=".github/readme/orosi.webp" alt="The Orosi dashboard, with colorful cards for sales, orders and people at work."></a><br>
      <a href="https://abgin.dev/showcase/orosi/"><b>Orosi</b></a>, a dashboard, in all six styles
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="https://abgin.dev/showcase/hormoz/"><img src=".github/readme/hormoz.webp" alt="The Hormoz desktop. A music window stands over a photo of red hills, with a dock below it."></a><br>
      <a href="https://abgin.dev/showcase/hormoz/"><b>Hormoz</b></a>, a desktop, in Glass
    </td>
    <td width="50%">
      <a href="https://abgin.dev/showcase/reshteh/"><img src=".github/readme/reshteh.webp" alt="Seven strings of colorful glass beads hang from the top of a dark green screen, one for each person."></a><br>
      <a href="https://abgin.dev/showcase/reshteh/"><b>Reshteh</b></a>, a messenger, in Jelly
    </td>
  </tr>
</table>

**[See all 14 →](https://abgin.dev/showcase/)**

## Is it for you?

Take Abgin when the look may change, or has to be like nobody else's. It is new, and before 1.0 a name can still
change. We hold it up to the light beside daisyUI, shadcn/ui and Bootstrap, weak points included:
**[Why&nbsp;Abgin?&nbsp;→](https://abgin.dev/why/)**

## Join in

Found a bug, or have an idea? [Open an issue](https://github.com/abginlabs/abgin/issues). To work on Abgin itself, read
the [contributing guide](CONTRIBUTING.md). For a security problem, see the [security policy](SECURITY.md).

If you like where this is going, a star helps other people find it.

[MIT license](LICENSE)
