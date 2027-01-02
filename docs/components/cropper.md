# Cropper

A cropper lets people choose which part of a photo to keep: a square for a profile, a wide strip for the top of a page.
It works in two places. A [file input](file-input.md) opens it in a dialog as soon as someone chooses a photo, or it stands
on the page by itself. Everything happens in the browser, and nothing is sent anywhere.

**Any screen.** On a phone the dialog covers the screen, and two fingers zoom.

## In a file input

Add `data-crop` with the shape you need:

```html
<label for="photo" class="field-label">Profile photo</label>
<input type="file" class="file-input" id="photo" accept="image/*" data-crop="1/1" data-crop-size="800x800">
```

```js
import "@abgin/abgin/css/components/cropper.css";
import { start } from "@abgin/abgin";

start();
```

Where people choose between several shapes, import `@abgin/abgin/css/components/segmented.css` too.

Someone chooses a photo, and the dialog opens. When they press "Use picture", the cropped photo takes the place of the
chosen one in the field, and the field fires `input` and `change`. Until then the page hears nothing. So your form,
Livewire, React or your own code gets an ordinary file, and sends it once. The original never leaves the browser.

- **Cancel** or Escape leaves the field as it was before, with the file it had.
- **Several photos** (`multiple`) open one after another, and the title says "2 of 5". It works in a
  [drop zone](file-input.md#a-zone-to-drop-files-on) and with dropped files too. Cancel lets go of all the new ones.
- **Another file**, such as a PDF, goes through as it is. So does a photo the browser can't read, such as HEIC in Chrome.
- **A photo that nobody changed** stays the same file, to the last bit, when it has the right shape, size and type already.
- **The script of the cropper** loads when someone points at the field or reaches it with the keyboard, so a page with
  the field stays light.

`data-crop-preview="#me"` shows the result in an `<img>` of the page:

```html
<img id="me" class="avatar" src="me.jpg" alt="You" />
<input type="file" class="file-input" aria-label="Your photo" accept="image/*" data-crop="round" data-crop-preview="#me">
```

## On the page

Put a picture in a `cropper`:

```html
<div class="cropper" data-crop="free 1/1 16/9" data-crop-tools="zoom straighten turn flip reset">
  <img src="lake.jpg" alt="A boat on a green lake" />
</div>
```

```js
import { cropper, cropPicture, getCrop } from "@abgin/abgin";

const element = document.querySelector(".cropper");
cropper.mount(element); // or start(), which finds every one

element.addEventListener("abgin:crop", (event) => console.log(event.detail));
const blob = await cropPicture(element, { type: "image/webp", size: "1200x1200" });
```

To crop on your server instead, put an `<input type="hidden" name="crop">` in the cropper. It always holds the crop as
JSON, and goes with the form:

```json
{ "x": 120, "y": 0, "width": 900, "height": 900, "rotate": 90, "flip": false }
```

The numbers are pixels of the original. Do it in this order: mirror the picture from side to side when `flip` is true, turn
it by `rotate` degrees to the right, and let the canvas grow so nothing is cut. Then cut `width` by `height` at `x` and `y`.

Give the hidden field a `value` in the same form, and the cropper opens with that crop, so people can change one they saved
before.

A picture from another site needs `crossorigin` on the `<img>`, and that site has to allow it. Otherwise the browser shows
it, but refuses to write the cropped one.

[Try it in the playground](../../examples/documentation/playground.html?component=cropper). The
[meetup example](../../examples/documentation/meetup.html#badge) makes the photo of a name badge.

## Settings

They work on the file input and on the `cropper`.

| Attribute | Default | What it does |
|---|---|---|
| `data-crop` | `free` | The shape of the frame: `free`, `round`, or a width and a height such as `1/1` or `16/9`. Write several, and people choose. `round` shows a circle and gives a square picture, ready for an avatar |
| `data-crop-tools` | `zoom turn` | What stands under the picture: `zoom`, `straighten`, `turn`, `flip`, `reset` |
| `data-crop-min` | none | The smallest part people may keep, in pixels of the photo, such as `400x400` |
| `data-crop-size` | none | The largest size of the result, such as `800x800`. A smaller picture is never made larger |
| `data-crop-type` | the type of the photo | `image/jpeg`, `image/png` or `image/webp` |
| `data-crop-quality` | `0.9` | For JPEG and WebP, from 0 to 1 |
| `data-crop-preview` | none | Only on a file input: the `<img>` that shows the result |

An animated GIF becomes a still picture, because a browser can't write the other frames.

### Tools of your own

Put a `cropper-tools` in the cropper, and it draws none. What has `data-crop-do` works: `turn`, `flip`, `reset`, `in` and
`out` on a button, `zoom` and `straighten` on a range input, and `shape` on radio buttons whose value is the shape.

```html
<div class="cropper" data-crop="1/1">
  <img src="lake.jpg" alt="A boat on a green lake" />
  <div class="cropper-tools">
    <button type="button" class="btn" data-crop-do="turn">Turn it</button>
  </div>
</div>
```

## From your own code

`cropFile` opens the same dialog for any file, and gives back the new one, or `null` when people cancel:

```js
import { cropFile } from "@abgin/abgin";

const photo = await cropFile(file, { crop: "1/1", size: "800x800" });
if (photo) await upload(photo);
```

It takes `crop`, `tools`, `min`, `size`, `type` and `quality`, which mean the same as the attributes, and `words`, a
function that gets the name of an attribute such as `data-label-done` and returns its text.

## Classes

Element: a `<div>` around an `<img>`, or an `<input type="file" data-crop>`. JavaScript: `@abgin/abgin/ui/cropper` and
`@abgin/abgin/ui/crop-field`. Without them the picture stands there as it is, and the field sends the whole photo.

| Class | Meaning |
|---|---|
| `cropper` | Base class, around the picture |
| `cropper-tools` | Optional: tools of your own. Without it the script draws them |
| `cropper-stage`, `cropper-picture`, `cropper-frame`, `cropper-corners` | Drawn by the script: the room, the picture in it, the frame and its four corners |
| `cropper-row`, `cropper-shapes`, `cropper-sliders`, `cropper-slider` | Drawn by the script: the tools, the shapes, and the sliders with their names |
| `cropper-turn`, `cropper-flip`, `cropper-reset` | Drawn by the script: three round [buttons](button.md) with their signs |
| `cropper-dialog` | Drawn by the script: the [modal](modal.md) around a cropper |

The script sets `data-abgin-cropper` on the cropper: `ready` once the picture is there, and `held` while a hand is on it.

## What people can do

| What you do | What happens |
|---|---|
| Drag the photo | It moves under the frame |
| Two fingers, the wheel, or a double click | It zooms at that place. On a page the wheel scrolls, until you have pressed the photo |
| Drag a corner or a side | The frame gets another size. With a fixed shape it keeps that shape |
| Arrow keys | The photo moves |
| Plus, minus and 0 | Zoom in, zoom out, start over |
| Shift and an arrow key | The frame gets wider, narrower, taller or lower |

The photo always fills the frame, turned and tilted too, so the result never has empty corners.

## How it moves

| Moment | What you see |
|---|---|
| A hand is on the photo | The photo follows at once. Lines show thirds, and the part outside gets clearer |
| The photo is pulled past its end | It follows a little, and springs back |
| A hand lets go of the frame | It glides to the middle, and the photo grows with it (`snappy` spring) |
| Turn, flip, another shape | The photo glides to its new place on the same spring |

With reduced motion everything is in its place at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-cropper-height` | `22rem` | How high the room of the photo is |
| `--ab-cropper-radius` | `--ab-radius-container` | The corners of the room |
| `--ab-cropper-room` | a soft gray of the page | The room around the photo |
| `--ab-cropper-glow` | `0.55` | How much of the photo's own colors the room takes, from 0 to 1 |
| `--ab-cropper-veil` | the page's background | What lies over the part that goes |
| `--ab-cropper-veil-strength` | `68%` | How much of it |
| `--ab-cropper-line` | nearly white, in light and dark | The frame. What lies under it is a picture, and its light doesn't follow the page |
| `--ab-cropper-line-shadow` | a soft dark | What sets the frame off from a bright photo |
| `--ab-cropper-corner`, `--ab-cropper-corner-size`, `--ab-cropper-corner-radius` | `1.375rem`, `4px`, `6px` | The corners: how long, how wide, how round |

This one is a slot of the [Look Contract](../LOOK_CONTRACT.md), for a style:

| Token | Default | What it changes |
|---|---|---|
| `--ab-cropper-depth` | Unset: the well shadow of the style | The shadow on the edge of the room |

## Do and don't

| Do | Don't |
|---|---|
| Ask for one shape when your page needs one. Most people are done with one press. | Offer five shapes when only a square fits. |
| Say in `data-crop-size` how large a picture your page really shows. The upload gets much smaller. | Send a photo of 12 megapixels for an avatar. |
| Check the file again on your server. Its size and type come from a browser. | Trust a file because it was cropped here. |

## Accessibility

- The photo is one stop of the Tab key, and its keys do everything a hand can. A screen reader hears its name, the keys,
  and the new size after each change.
- The sliders are range inputs, the shapes are radio buttons, and each round button has a name.
- The dialog gives the focus back to the field when it closes.
- Words in another language are attributes, on the file input or on the cropper: `data-label-title`, `data-label-done`,
  `data-label-cancel`, `data-label-count` (`{index} of {count}`), `data-label-picture`, `data-label-size`
  (`{width} by {height} pixels`), `data-label-shape`, `data-label-free`, `data-label-round`, `data-label-zoom`,
  `data-label-straighten`, `data-label-turn`, `data-label-flip` and `data-label-reset`.

## Direction

The tools and the actions change sides. The photo doesn't: left stays left in it, and so does the slider that
straightens it.

## Standard and glass

The photo and its frame look the same in every style. The buttons, the sliders, the shapes and the dialog are those of the
style, so in Glass they are glass.
