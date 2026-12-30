# Contents list

Use a contents list beside a long article: a blog post, a help page, a set of terms. It shows the parts, lets people jump to
one, and marks the one they are reading.

**Any screen.** Beside the article on a wide screen, above it on a phone.

```html
<nav class="toc" aria-labelledby="contents">
  <p class="toc-title" id="contents">On this page</p>
  <ol class="toc-list">
    <li><a class="toc-part" href="#water">Water</a></li>
    <li>
      <a class="toc-part" href="#light">Light</a>
      <ol class="toc-list">
        <li><a class="toc-part" href="#winter">In winter</a></li>
      </ol>
    </li>
  </ol>
</nav>
```

```js
import { toc } from "@abgin/ui/toc";

toc.mount(document.querySelector(".toc")); // or let @abgin/ui/auto mount it
```

Without the script the links go to their parts, and nothing is marked.

[Try it in the playground](../../examples/documentation/playground.html?component=toc). The
[reading example](../../examples/documentation/reading.html#toc) begins with one.

## Classes

Element: `<nav>` with a name, from its title or an `aria-label`. CSS: `@abgin/css/components/toc.css`. JavaScript:
`@abgin/ui/toc`.

| Class | Meaning |
|---|---|
| `toc` | The contents list |
| `toc-title` | Its title |
| `toc-list` | An `<ol>` of links. One inside an item holds the smaller parts |
| `toc-part` | A link to a part of the page |
| `toc-sticky` | It stays in view beside the article, and scrolls in itself when it is long |
| `toc-primary`, `toc-secondary`, `toc-accent`, `toc-neutral`, `toc-info`, `toc-success`, `toc-warning`, `toc-error` | The color of the mark. `primary` is the default |
| `toc-xs`, `toc-sm`, `toc-md`, `toc-lg`, `toc-xl` | Size. `md` is the default |

## Let it write itself

Text from an editor or a server often has no list. Name the article, and the list comes from its titles, `<h2>` and `<h3>`:

```html
<nav class="toc" data-toc="story" aria-label="On this page"></nav>
<article id="story">…</article>
```

| Attribute | Meaning |
|---|---|
| `data-toc` | The id of the article |
| `data-toc-levels` | The titles that count, such as `2-4`, or `2` for `<h2>` alone. Default: `2-3` |

A title without an id gets one from its words, in any script. When the article changes, so does the list. Titles inside
`prose-exclude`, a dialog or a hidden part don't count. Load the script with `@abgin/ui/auto` or mount it yourself; the page
has no list without it, so write the list on the server where you can.

## Beside an article

```html
<main>
  <article id="story">…</article>
  <nav class="toc toc-sticky" data-toc="story" aria-label="On this page"></nav>
</main>
```

```css
main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 14rem;
  gap: var(--ab-gap-section);
}
```

Under a bar that stays at the top, set `--ab-toc-top` to its height and a gap, and give the titles the same
`scroll-margin-block-start`.

## How it moves

| Moment | What you see |
|---|---|
| People scroll to another part | The mark glides along the line to its link |
| The mark leaves a long list | The list scrolls after it. The page doesn't move |
| The last part is too short to come up | It is marked at the end of the page |
| A browser without anchor positions | The mark shrinks at one link and grows at the other |

With reduced motion the mark is at its new place at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-toc-color` | `--ab-color-primary` | The color of the mark |
| `--ab-toc-fg` | `--ab-color-base-content` | The words of the part that is read |
| `--ab-toc-muted` | `--ab-color-muted` | The words of the others |
| `--ab-toc-track` | `--ab-connector-color` | The color of the line |
| `--ab-toc-line` | `--ab-connector-width` | How thick the line is |
| `--ab-toc-mark` | the line and 1px | How thick the mark is |
| `--ab-toc-font-size` | `--ab-text-sm` | The size of the words |
| `--ab-toc-height` | `2rem` | The least height of a link |
| `--ab-toc-indent` | `1em` | How far smaller parts stand in |
| `--ab-toc-top` | `--ab-gap-group` | Where `toc-sticky` stops below the top of the window |

## Do and don't

| Do | Don't |
|---|---|
| Use it for a page of three parts or more. | Put one on a short page. |
| Keep two levels. | List every small title. |
| Use the words of the titles. | Write other words than people find in the text. |
| Use [`sidebar-parts`](sidebar.md#the-parts-of-a-page) under the open page of a sidebar. | Show the same parts twice. |

## Accessibility

- Name the `<nav>`. A page often has more than one.
- The part that is read has `aria-current="location"`. It is marked with color, a line and heavier words.
- Every link is a normal link, with the keyboard and in a new tab.
- The mark keeps 3:1 against the page, with light colors too.

## Direction

The line stands at the start: on the right in a right-to-left page.

## Standard and glass

It has no surface. In every style the line and the mark take the look of that style's lines.
