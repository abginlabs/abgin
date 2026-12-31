# Fog

Use fog for the first picture of a place that is warm inside: a bakery, a hotel, a greenhouse, a story in winter. A photo
stands behind a cold window. The glass is fogged, people wipe it clear with the pointer or a finger, and it fogs up again.

**Any screen.** On a phone the fog stands at the top and the bottom, where words usually are, and one finger still scrolls
the page.

```html
<div class="fog">
  <img src="/window.jpg" alt="A lit window in the evening" />
  <p class="fog-words">Good<br />morning</p>
</div>
```

```css
.fog {
  block-size: 70vh;
}
.fog-words {
  position: absolute;
  inset: 12% 50% 40% 5%;
}
```

```js
import { fog } from "@abgin/abgin";

fog.mount(document.querySelector(".fog")); // or let start() mount it
```

Without the script, or without WebGL 2, the photo has a plain mist where the words are, and the words stand in it as text.

[Try it in the playground](../../examples/documentation/playground.html?component=fog). The
[meetup example](../../examples/documentation/meetup.html#window) has a window.

## Classes

Element: a `<div>` with an `<img>` in it, or a `<picture>`. CSS: `@abgin/abgin/css/components/fog.css`. JavaScript:
`@abgin/abgin/ui/fog`.

| Class | Meaning |
|---|---|
| `fog` | The pane. It is as large as you make it, and the photo fills it |
| `fog-page` | It stands behind the whole page |
| `fog-words` | A finger writes these words into the fog. They fill the box you give this element |
| `fog-pane` | Made by the script: the canvas over the photo |
| `fog-clear` | An empty box: a hand has wiped this place, so what matters in the photo is easy to see |

Everything else in it lies in front of the glass: a title, a button, a card. In pure glass those bend the fogged photo behind
them.

## Settings

| Attribute | Meaning |
|---|---|
| `data-fog-wipe="none"` | On the pane: nobody can wipe it. The fog, the words and the drops stay |

Where the fog is comes from its tokens. Which part of the photo shows is `object-position` on the `<img>`, as for any
photo.

## How it moves

| Moment | What you see |
|---|---|
| The pane comes into view | A finger writes the words, and drops begin to run |
| The pointer or a finger passes | The glass is clear there, and the water runs down below it. After half a minute it is fogged again |
| The photo changes | A breath covers the glass, and the new photo comes out of it |
| The words change | The old ones fog up, and a finger writes the new ones |

## Another photo

Give the `<img>` another `src`. The pane waits until the photo is there, a breath covers the glass from the place where the
pointer was last, and the new photo comes out of it. The words are written again.

```js
document.querySelector(".fog img").src = "/oven.jpg";
```

## Draw on it

```js
import { breatheOn, wipeFog } from "@abgin/abgin";

breatheOn(pane); // all of it fogs up for 14 seconds, so there is room to draw

wipeFog(pane, [{ x: 40, y: 60 }, { x: 200, y: 90 }], { radius: 12, stays: true });
```

The places are in px from the corner of the pane. With `stays` a line stays clear until another photo comes.

## What it needs

- WebGL 2, which every browser has since 2022. A browser that can't, or a computer that has no graphics, shows a plain mist.
- A photo from your own address, or one that its server lets other pages read (`crossorigin` on the `<img>`). From any other
  address the browser doesn't hand out its pixels: the plain mist stays, and the console says why.
- One pane on a page is enough. A browser keeps only a few such pictures alive at once.

It draws only while people can see it: every frame while something moves, half of them while only drops run, and none when the
glass is still. Water gathers for 20 seconds after someone touches the glass or it comes into view. Then the drops come to
rest, the wiped places fog up, and nothing is drawn until the next touch. With `--ab-fog-drops: 0` it is still sooner.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-fog-start` | `0.9` | How much fog there is at the start, on a phone at the top, from 0 to 1 |
| `--ab-fog-bottom` | `0.5` | At the bottom |
| `--ab-fog-edges` | `0.7` | At the edges |
| `--ab-fog-amount` | `0.12` | Everywhere |
| `--ab-fog-color` | A white mist | The milk in the fog. More of it makes words in front easier to read |
| `--ab-fog-finger` | `20px` | Half as wide as a finger |
| `--ab-fog-seconds` | `26` | How long a wiped place needs to fog up again |
| `--ab-fog-drops` | `1` | `0`: no drops |
| `--ab-fog-pen` | `0.036` | The width of the writing, as a part of the size of its letters |

There is always fog behind `fog-words`, so people can read them.

## Do and don't

| Do | Don't |
|---|---|
| Choose a photo with a warm light and a calm side for the words. | Fog a photo people came to look at. Use a [gallery](gallery.md). |
| Leave what matters clear, with `fog-clear`. | Hide something that people have to wipe free to go on. |
| Put a plain button in front of it. | Ask for a drawing as the only way to do something. |

## Accessibility

- The photo stays an `<img>` with its `alt`, and the words are text. Wiping does nothing that anyone needs.
- With reduced motion there are no drops, the photo doesn't lean, and a new photo fades in. Wiping still works, because people
  do it themselves.
- A finger that moves up or down scrolls the page and wipes on its way.
- Words in front of the fog need contrast with the photo and its fog. Check them, or raise the milk with `--ab-fog-color`.

## Direction

In right-to-left pages the fog at the start is on the right. Words in Arabic or Persian are written in the font of the element.

## Standard and glass

The pane is a photo and has the same look in every style. In pure glass, buttons, tiles and cards in front of it bend it.

The writing uses the letters of [handwriting](handwriting.md#letters), under the SIL Open Font License 1.1.
