# @abgin/taste

One line dresses a whole [Abgin](https://github.com/abginlabs/abgin) app for a day, a season or a flavor, and one setting
takes it off again. A taste brings three things:

- **A template:** the colors of your app, the corners of its buttons and cards, and its depth.
- **Pictures:** grass on the cards, a branch under the navbar, a figure on the card that matters most.
- **An effect:** something that falls for five seconds, once in a visit.

Your HTML stays as it is, and nothing on the page moves when a taste goes on. Only an empty state grows, for its picture.

The package is new. It has one taste, Nowruz, the first day of spring, and names may still change.

```sh
npm install @abgin/css @abgin/core @abgin/taste
```

```js
import "@abgin/taste/nowruz";
```

## Turn it off

Everything, the template alone or the effect alone, before or after the import:

```js
import { configure } from "@abgin/core/config";

configure({ taste: "off" });
configure({ tasteTemplate: "off" });
configure({ tasteEffect: "off" });
```

`null` turns each on again. In HTML the same settings are `data-taste="off"`, `data-taste-template="off"` and
`data-taste-effect="off"` on `<html>`. `data-taste="off"` on any other element keeps the pictures out of that part.

The template lies over your own theme. `data-theme` stays as you wrote it, so your light and dark switch works as before,
and your theme is back the moment the template is off.

## Where the pictures go

| Component | What it gets |
|---|---|
| Card | Grass along its top edge, drawn for its width and its corners. A card with an error or another message stays plain |
| The first card with a main button | A goldfish on its edge, and an apple on the button |
| Navbar | A branch in blossom below it, and a flower on your app's name |
| Hero | A garden at its foot, as large as your words leave room for |
| Empty state | A table for the new year in place of the icon |
| Range and toggle | An apple as the handle |

Each of the six styles has its own grass. No picture covers a word, takes a click or is read aloud by a screen reader.
People who ask for less motion get the pictures without the movement, and print and high contrast show none.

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

## Let it fall again

```js
import nowruz from "@abgin/taste/nowruz";

nowruz.play();
nowruz.remove(); // takes the taste off the page for good
```
