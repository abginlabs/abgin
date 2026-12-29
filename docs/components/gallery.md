# Gallery

Use it wherever people want a photo larger: an album, the photos of a product, a picture in an article, the pictures of a
chat. A press opens the photo over the page. From there people swipe through all of them, zoom, and pull the photo away.

**Any screen.** On a phone the photo has the whole screen, and the buttons float over it. On a computer it keeps room for
the arrows, the caption and the row of small photos.

```html
<div class="gallery gallery-grid">
  <a href="valley-2000.jpg"><img src="valley-500.jpg" alt="Fog between two granite walls" /></a>
  <a href="boat-2000.jpg"><img src="boat-500.jpg" alt="A wooden boat on a green lake" /></a>
</div>
```

```js
import { gallery } from "@abgin/ui/gallery";

gallery.mount(document.querySelector(".gallery")); // or let @abgin/ui/auto mount it
```

Each small photo is a link to the large one. Without the script the link opens the photo as a page of its own.

[Try it in the playground](../../examples/documentation/playground.html?component=gallery), with every look. The
[meetup example](../../examples/documentation/meetup.html#pictures) shows the last evening.

## Classes

Element: any element around links with an `<img>` inside, such as `<div>`, `<ul>` or `<figure>`. JavaScript:
`@abgin/ui/gallery`.

| Class | Meaning |
|---|---|
| `gallery` | Base class, on the element around the links |
| `gallery-grid` | The small photos stand in squares |
| `gallery-rows` | In rows of one height, and each keeps its shape |
| `gallery-columns` | In columns of one width, and each keeps its shape. The order goes down each column; with [`masonry`](masonry.md) it goes from side to side |
| `gallery-iris` | The view opens as a circle around the press, in place of a photo that grows out of its place |
| `gallery-curtain` | It opens from the middle to both sides |
| `gallery-sharp` | The photo comes out of a blur |
| `gallery-fade` | It fades in |
| `gallery-page` | Around the photo is the color of the page, in place of the colors of the photo itself |
| `gallery-dark` | It is dark, in a light theme too |
| `gallery-blur` | It is the page, out of focus |
| `gallery-view` `gallery-room` `gallery-track` `gallery-slide` `gallery-photo` | Made by the script: the view, what is around the photo, the row of photos, and each photo |
| `gallery-bar` `gallery-count` `gallery-in` `gallery-out` `gallery-close` `gallery-previous` `gallery-next` | Made by the script: the count and the buttons |
| `gallery-foot` `gallery-caption` `gallery-strip` | Made by the script: the caption, and the row of small photos |

Without `gallery-grid`, `-rows` or `-columns` the photos stand as your own layout says.

## Settings

| Attribute | Meaning |
|---|---|
| `data-gallery-caption="First light"` | On a link: the words under the photo. In a `<figure>` its `<figcaption>` is taken |
| `data-gallery-alt="…"` | On a link: what the large photo shows, when the `alt` of the small one is not enough |
| `data-gallery-srcset="a.jpg 1000w, b.jpg 2000w"` | On a link: the large photo in several sizes. The browser takes the one that fits |
| `data-gallery-size="2000x1335"` | On a link: its size. Only useful when the small photo is cut to another shape |
| `data-gallery-more="+5"` | On the last photo of the page, when the others have `hidden` |
| `data-gallery-src="a.jpg"` | On an element that is not a link, such as a `<button>`: the large photo |
| `data-gallery-ignore` | On a link, or around some: it stays a normal link |
| `data-label` `data-label-count` `data-label-close` `data-label-previous` `data-label-next` `data-label-in` `data-label-out` `data-label-error` | On the gallery: its words. The count has `{index}` and `{count}` in it |

## JavaScript

The links are read at the moment of a press. When React, Vue or Livewire draws other photos, nothing has to be told.

**Open it yourself,** from a gallery on the page or from your own data:

```js
import { closeGallery, openGallery } from "@abgin/ui/gallery";

openGallery(document.querySelector(".gallery"), { index: 2 });

openGallery(
  [{ src: "valley-2000.jpg", small: "valley-500.jpg", alt: "Fog in the valley", caption: "First light" }],
  { look: "gallery-iris gallery-dark" },
);

closeGallery();
```

A photo in your data has `src`, and may have `small`, `srcset`, `alt`, `caption`, `ratio` and `element`, the place on the
page it grows out of.

**The event `abgin:gallery`** is sent on the gallery when a photo opens and with every new one. `event.detail` has the
`index`, counted from 0, the `count`, and the `item`.

## Keyboard and gestures

| What people do | What happens |
|---|---|
| Swipe, or drag with the mouse | The next photo |
| Two fingers, a double tap, a click, or the wheel | Zoom, around that point |
| Drag a zoomed photo | It moves. At its edge the next photo comes |
| Pull it up or down, or press beside it | It goes back to its place |
| One tap | Only the photo stays on the screen, until the next tap |
| Slide over the row of small photos | Runs through all of them |
| Left and right arrow | The photo before or after. In a zoomed photo they look around first |
| Home, End | The first and the last photo |
| `+`, `-`, `0` | Zoom in, out, and back to the whole photo |
| Escape, or the back gesture of a phone | Closes it |

## How it moves

| Moment | What you see |
|---|---|
| It opens | The photo grows out of its place on the page, on a spring, and its colors spread around it |
| People swipe | The photo follows the finger, and the small ones below follow the photo |
| They pull it | It gets smaller under the finger, and the page shines through |
| It closes | It flies back to its place, also when that is another photo than the first one |
| A photo loads | The small one stands in for it, then the large one fades over it |

With reduced motion the view fades in and out, and photos change at once.

## Customize it

| Token | Default | What it changes |
|---|---|---|
| `--ab-gallery-size` | `11rem` | The width of the squares and columns, or the height of the rows |
| `--ab-gallery-gap` | `--ab-gap-related` | The room between the small photos |
| `--ab-gallery-radius` | 60% of `--ab-radius-container` | The corners of the small photos |
| `--ab-gallery-room` | `--ab-color-base-100` | The color around the large photo, and the veil over its own colors |
| `--ab-gallery-picture-radius` | 60% of `--ab-radius-container`, `0` on a phone | The corners of the large photo |
| `--ab-gallery-filter` | none, or a blur with `gallery-blur` | What happens to the page behind the view |

Set the last three on `.gallery-view`.

## Do and don't

| Do | Don't |
|---|---|
| Give every photo an `alt` that says what it shows. | Name them "Photo 1" and "Photo 2". |
| Link to a photo of about 2000 pixels, or give several sizes. | Link to the file of the camera with its 12 MB. |
| Use `loading="lazy"` on the small photos of a long album. | Put the large photos on the page and make them small there. |

## Accessibility

- The view is a modal `<dialog>`. The page behind it can't be reached, and the focus goes back to the photo that was open
  last.
- A screen reader hears "3 of 12" and the `alt` of each new photo.
- Nobody has to swipe or pinch: buttons and keys do the same.
- The buttons of a phone's arrows are hidden from the eye only. They show when the keyboard reaches them.

## Direction

In right-to-left pages the next photo comes from the left, and the arrow buttons turn around.

## Standard and glass

The buttons are [buttons](button.md) and look like all others of the style. In Glass they are glass over the photo.
