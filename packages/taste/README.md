# @abgin/taste

One line dresses a whole [Abgin](https://github.com/abginlabs/abgin) app for a day, a season or a flavor, and one setting
takes it off again. A taste brings three things:

- **A template:** the colors of your app, the corners of its buttons and cards, and its depth.
- **Pictures:** grass or snow on the cards, a branch or lights under the navbar, a figure on the card that matters most.
- **An effect:** something that falls for five seconds, once in a visit, and flies up in a small handful when something
  succeeds.

Your HTML stays as it is, and nothing on the page moves when a taste goes on. Only an empty state grows, for its picture.

The package is new. It has two sets, Nowruz, the first day of spring, and Winter, and four effects of their own: snow,
rain, stars and petals. Names may still change.

```sh
npm install @abgin/css @abgin/core @abgin/taste
```

```js
import "@abgin/taste/nowruz"; // or winter
```

A page wears one set at a time.

## Turn it off

Everything, the template alone or the effect alone, before or after the import:

```js
import { configure } from "@abgin/core/config";

configure({ taste: "off" });
configure({ tasteTemplate: "off" });
configure({ tasteEffect: "off" });
```

`null` turns each on again. In HTML the same settings are `data-taste="off"`, `data-taste-template="off"` and
`data-taste-effect="off"` on `<html>`. `data-taste="off"` on any other element keeps the pictures out of that part. If that
part has a `data-theme`, `data-taste-template="off"` on it keeps its own colors too.

### Let your visitors decide

Put `data-taste-switch` on a button or a checkbox, anywhere on the page. It turns the whole taste off and on, says which
it is, and their device remembers it:

```html
<label class="field-inline">
  <input class="toggle" type="checkbox" role="switch" data-taste-switch checked>
  <span class="field-label">Decorations of the season</span>
</label>
```

A button gets `aria-pressed`. After each use the switch sends the event `abgin:taste`, with `detail.on`.

## The template and your theme

The template lies over your own theme. `data-theme` stays as you wrote it, so your light and dark switch works as before,
and your theme is back the moment the template is off.

## Where the pictures go

| Component | In Nowruz | In Winter |
|---|---|---|
| Card | Grass along its top edge | Snow that hangs over the edge in soft drops |
| Tile, stat, countdown, tab bar, footer | The same grass, smaller | The same snow, thinner |
| The first card with a main button | A goldfish on its edge, and an apple on the button | A robin, and a snowflake |
| Navbar | A branch in blossom below it, and a flower on your app's name | A string of lights, and a knitted hat on the first letter |
| App bar | The branch, as soon as its large title has scrolled away | The lights |
| Hero | A garden at its foot | A village in the snow |
| Empty state | A table for the new year in place of the icon | A snowman |
| Range and toggle | An apple as the handle | A snowflake |
| Timeline | A blossom on every step that is done, a larger one on today | Snowflakes |
| Rating, page control | Blossoms in place of the stars, and for the page you are on | Snowflakes |
| Spinner, refresh | A blossom that turns | A snowflake that turns |
| A toast that says something worked, a countdown that ends | A handful of petals, once | A handful of snow |

The edge of a card is drawn for its width and its corners, as high as the space above it allows, and it ends before the
first words inside. A card with an error or a warning stays plain. The picture of a hero is as large as your words leave
room for. Each of the six styles has its own grass and its own snow. No picture covers a word, takes a click or is read aloud by a screen reader.
People who ask for less motion get the pictures without the movement, and print and high contrast show none.

It all works with a [class prefix](https://github.com/abginlabs/abgin/blob/main/docs/INSTALLATION.md) too, and on a page
that loads one fixed style.

## Without a flash

The taste comes with a script, so a slow connection may show your own theme for a moment first. A page that wants the
taste from its first frame loads the stylesheet too, and says which template it wears:

```css
@import "@abgin/css";
@import "@abgin/taste/nowruz.css";
```

```html
<html data-theme-over="nowruz">
```

A visitor who turned the taste off would see it for that first moment. A small script in the `<head>` keeps their choice:

```html
<script>
  try {
    const choice = localStorage.getItem("abgin-taste");
    if (choice === "off") document.documentElement.dataset.taste = choice;
  } catch {}
</script>
```

It does what `restoreTaste()` from `@abgin/taste` does.

## An effect of its own

```js
import "@abgin/taste/snow"; // or rain, stars, petals
```

An effect brings no template and no pictures. Next to a set it falls in place of the one the set brings, so Nowruz can
have rain. It falls behind your cards, stops after five seconds, and the settings above turn it off too.

## Let it fall again

```js
import nowruz from "@abgin/taste/nowruz";

nowruz.play();
nowruz.remove(); // takes the taste off the page for good
```
