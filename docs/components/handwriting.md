# Handwriting

Use handwriting for one short line that should feel personal: a greeting, a signature, the name on an invitation. The words
write themselves, stroke by stroke, once people can see them.

**Any screen.** It is as wide as its words and wraps like a title. Three words fit a phone, a sentence needs a wide page.

```html
<p class="handwriting">Good morning</p>
```

```js
import { handwriting } from "@abgin/ui/handwriting";

handwriting.mount(document.querySelector(".handwriting")); // or let @abgin/ui/auto mount it
```

The text stays in the page as text. Without the script it stands there in a script font of the device.

[Try it in the playground](../../examples/documentation/playground.html?component=handwriting). The
[meetup example](../../examples/documentation/meetup.html#thanks) ends with a line in it.

## Classes

Element: any element with words, such as `<p>` or `<h2>`. CSS: `@abgin/css/components/handwriting.css`. JavaScript:
`@abgin/ui/handwriting`.

| Class | Meaning |
|---|---|
| `handwriting` | Words in handwriting, with letters of 4rem |
| `handwriting-xs`, `handwriting-sm`, `handwriting-md`, `handwriting-lg`, `handwriting-xl` | Letters of 1.75, 2.5, 4, 6 and 9rem. `md` is the default |

## How it moves

| Moment | What you see |
|---|---|
| People scroll to it | A hand writes it, once |
| Its text changes | The new words are written from the start |
| `writeAgain(element)` | It is written again. The promise is done with the last stroke |
| `data-handwriting="still"` | All of it is there at once |

```js
import { writeAgain } from "@abgin/ui/handwriting";

name.textContent = "Leila"; // it writes the new name by itself
await writeAgain(name);
```

With reduced motion, and on paper, all of it is there at once.

## Letters

The hand knows every letter of the European languages in Latin script, with their accents, and digits and signs. A line in
another script, such as Arabic or Chinese, keeps its font, and appears from its start as if a hand passed over it. Choose
that font with `--ab-handwriting-font`.

The letters are EMS Allure by Sheldon B. Michaels, under the
[SIL Open Font License 1.1](../../packages/ui/OFL.txt). You can use them in any work, free or paid. The license is in the
package, and a comment in the script names it.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-handwriting-size` | `4rem` | The size of the letters |
| `--ab-handwriting-pen` | `0.04` | How thick the pen is, as a part of the size |
| `--ab-handwriting-speed` | `12` | How fast the hand is: how many times the size in a second |
| `--ab-handwriting-font` | `cursive` | The font without the script, and of other scripts |

It has the color of the text around it.

## Do and don't

| Do | Don't |
|---|---|
| Write one line of it on a page. | Set a paragraph in it. It is slow to read. |
| Give it room: the letters are fine and slanted. | Make it as small as text. |
| Use it for what a person would write by hand. | Use it for prices, errors, or labels of controls. |

## Accessibility

- A screen reader reads the text of the element, once, and never waits for the hand.
- People can find the words on the page and copy them.
- It is no heading by itself. Put the class on an `<h2>` where it is one.

## Direction

Latin words are written from left to right, on a right-to-left page too. A line in Arabic or Persian appears from the right.

## Standard and glass

It is ink in every style, with no surface of its own.
