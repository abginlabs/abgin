import type { Page } from "./kit/page.ts";

const chips = (
  label: string,
  name: string,
  list: readonly (readonly [value: string, label: string])[],
  first: string = "",
) =>
  `<fieldset class="chip-group"><legend>${label}</legend>${list
    .map(
      ([value, words]) =>
        `<label class="chip chip-sm"><input type="radio" name="${name}" value="${value}"${value === first ? " checked" : ""} />${words}</label>`,
    )
    .join("")}</fieldset>`;

const photos = {
  valley: ["Fog between two granite walls, a river in front", "First light, seven minutes before the sun"],
  falls: ["A waterfall in two steps with a stone bridge across", "The bridge is from 1914"],
  tree: ["A lone tree standing in a purple lake", "The tree that everybody drives five hours for"],
  poppies: ["Orange poppies against a blue sky", "Down on the knees for this one"],
  tower: ["A white building of stacked blocks", "Corner of the new library"],
  boat: ["A wooden boat on a green mountain lake", "Nobody else was up yet"],
  stars: ["The Milky Way over snowy peaks", "Twenty seconds, and very cold hands"],
  haze: ["Hills fading into morning mist", "Eleven ridges, I counted"],
} as const;
type Photo = keyof typeof photos;

const link = (name: Photo, more = "", caption = false) =>
  `<a href="/${name}.jpg"${caption ? ` data-gallery-caption="${photos[name][1]}"` : ""}${more}><img src="/${name}-small.jpg" alt="${photos[name][0]}" /></a>`;
const row = (names: readonly Photo[], caption = false) =>
  names.map((name) => `  ${link(name, "", caption)}`).join("\n");
const all = Object.keys(photos) as Photo[];

export const page: Page = {
  since: "0.7.0",
  title: "Gallery",
  lead: "Press a photo and it opens large. Then swipe, zoom, and pull it down to put it back.",
  tile: {
    also: "lightbox photo viewer fancybox photoswipe image zoom slideshow",
    html: `<div class="gallery"><img src="/valley-small.jpg" alt="" width="160" style="border-radius: 0.75rem" /></div>`,
  },
  sheets: ["gallery", "chip", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Swipe or drag to the next photo. Zoom with two fingers, a double tap, a click or the wheel.",
      wide: true,
      code: `<div class="[[gallery gallery-rows]]">
  <a href="/valley.jpg">
    <img src="/valley-small.jpg" alt="Fog between two granite walls" />
  </a>
  …
</div>`,
      live: `<form class="stack" id="gallery-settings">
  ${chips("How it opens", "opens", [
    ["", "Grows out of its place"],
    ["gallery-iris", "Iris"],
    ["gallery-curtain", "Curtain"],
    ["gallery-sharp", "Blur to sharp"],
    ["gallery-fade", "Fade"],
  ])}
  ${chips("Around the photo", "around", [
    ["", "Colors of the photo"],
    ["gallery-page", "Page color"],
    ["gallery-dark", "Dark"],
    ["gallery-blur", "Blurred page"],
  ])}
  ${chips(
    "On the page",
    "layout",
    [
      ["gallery-rows", "Rows"],
      ["gallery-grid", "Squares"],
      ["gallery-columns", "Columns"],
    ],
    "gallery-rows",
  )}
</form>
<div class="gallery gallery-rows" id="gallery-try" style="inline-size: 100%; --ab-gallery-size: 9rem">
${row(all, true)}
</div>`,
    },
    {
      title: "A product",
      note: "Any layout of your own works. The gallery only makes the photos open.",
      columns: true,
      code: `<div class="[[gallery]]">
  <a href="/tower.jpg"><img src="/tower-small.jpg" alt="The front" /></a>
  <a href="/poppies.jpg"><img src="/poppies-small.jpg" alt="The side" /></a>
  …
</div>`,
      live: `<div class="gallery" style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; inline-size: 100%; max-inline-size: 22rem">
  ${link("tower", ' style="grid-column: 1 / -1; aspect-ratio: 4 / 3"')}
${(["poppies", "boat", "tree", "valley"] as const).map((name) => `  ${link(name, ' style="aspect-ratio: 1"')}`).join("\n")}
</div>`,
    },
    {
      title: "More than you show",
      note: "Four of eight are on the page. The others are `hidden`, and people reach them inside.",
      columns: true,
      code: `<div class="gallery">
  <a href="/boat.jpg"><img src="/boat-small.jpg" alt="A wooden boat" /></a>
  …
  <a href="/tree.jpg" [[data-gallery-more="+4"]]><img src="/tree-small.jpg" alt="A lone tree" /></a>
  <a href="/stars.jpg" [[hidden]]><img src="/stars-small.jpg" alt="The Milky Way" loading="lazy" /></a>
  …
</div>`,
      live: `<div class="gallery" style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem; inline-size: 100%; max-inline-size: 16rem; border-radius: 1.25rem; overflow: hidden; --ab-gallery-radius: 0px">
${(["boat", "valley", "haze"] as const).map((name) => `  ${link(name, ' style="aspect-ratio: 1"')}`).join("\n")}
  ${link("tree", ' style="aspect-ratio: 1" data-gallery-more="+4"')}
${(["stars", "poppies", "falls", "tower"] as const).map((name) => `  ${link(name, " hidden")}`).join("\n")}
</div>`,
    },
    {
      title: "In an article",
      note: "The words under the photo go along. One photo alone has no count and no arrows.",
      columns: true,
      code: `<figure class="[[gallery]]">
  <a href="/stars.jpg"><img src="/stars-small.jpg" alt="The Milky Way over snowy peaks" /></a>
  <figcaption>Twenty seconds, and very cold hands</figcaption>
</figure>`,
    },
    {
      title: "Captions",
      codeOnly: true,
      code: `<a href="/falls.jpg" [[data-gallery-caption]]="The bridge is from 1914">
  <img src="/falls-small.jpg" alt="A waterfall with a stone bridge" />
</a>`,
    },
    {
      title: "Large photos in several sizes",
      note: "The browser takes the one that fits the screen. With `data-gallery-size` the shape is right before the photo is there.",
      codeOnly: true,
      code: `<a
  href="/valley-2000.jpg"
  [[data-gallery-srcset]]="/valley-1000.jpg 1000w, /valley-2000.jpg 2000w, /valley-4000.jpg 4000w"
  [[data-gallery-size]]="2000x1335"
>
  <img src="/valley-500.jpg" alt="Fog between two granite walls" />
</a>`,
    },
    {
      title: "Open it from your own button",
      note: "The photos can come from your data. Nothing of them has to be on the page.",
      wide: true,
      code: `import { [[openGallery]] } from "@abgin/ui/gallery";

button.addEventListener("click", () => {
  openGallery([
    { src: "/valley.jpg", small: "/valley-small.jpg", alt: "Fog between two walls", caption: "First light" },
    { src: "/boat.jpg", small: "/boat-small.jpg", alt: "A wooden boat" },
  ], { look: "gallery-iris" });
});`,
      live: `<button type="button" class="btn btn-primary" id="gallery-own">Open three photos</button>`,
    },
    {
      title: "Know which photo is open",
      codeOnly: true,
      code: `gallery.addEventListener("[[abgin:gallery]]", (event) => {
  const { index, count, item } = event.detail;
  history.replaceState(null, "", \`#photo-\${index + 1}\`);
});`,
    },
    {
      title: "Livewire",
      note: "The links are read when one is pressed. New photos need nothing.",
      codeOnly: true,
      code: `<div class="[[gallery gallery-grid]]">
  @foreach ($photos as $photo)
    <a href="{{ $photo->url }}" wire:key="{{ $photo->id }}" data-gallery-caption="{{ $photo->caption }}">
      <img src="{{ $photo->thumbnail }}" alt="{{ $photo->alt }}" loading="lazy" />
    </a>
  @endforeach
</div>`,
    },
    {
      title: "React",
      codeOnly: true,
      code: `import { [[gallery]] } from "@abgin/ui/gallery";

const album = useRef(null);
useEffect(() => {
  const element = album.current;
  gallery.mount(element);
  return () => gallery.unmount(element);
}, []);

return (
  <div ref={album} className="gallery gallery-grid">
    {photos.map((photo) => (
      <a key={photo.id} href={photo.url}><img src={photo.small} alt={photo.alt} /></a>
    ))}
  </div>
);`,
    },
    {
      title: "Vue",
      codeOnly: true,
      code: `<div ref="album" class="gallery gallery-grid">
  <a v-for="photo in photos" :key="photo.id" :href="photo.url"><img :src="photo.small" :alt="photo.alt" /></a>
</div>

<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { [[gallery]] } from "@abgin/ui/gallery";

const album = ref();
onMounted(() => gallery.mount(album.value));
onBeforeUnmount(() => gallery.unmount(album.value));
</script>`,
    },
  ],
  classes: [
    ["On the page", "gallery-grid gallery-rows gallery-columns"],
    ["How it opens", "gallery-iris gallery-curtain gallery-sharp gallery-fade"],
    ["Around the photo", "gallery-page gallery-dark gallery-blur"],
    [
      "Made by the script",
      "gallery-view gallery-room gallery-track gallery-slide gallery-photo gallery-bar gallery-count gallery-close gallery-in gallery-out gallery-previous gallery-next gallery-foot gallery-caption gallery-strip",
    ],
  ],
  rows: [
    {
      title: "For a photo",
      settings: [
        ["data-gallery-caption", "The words under it. In a `figure` its `figcaption` is taken"],
        ["data-gallery-alt", "What it shows, when the large one needs other words than the small one"],
        ["data-gallery-srcset", "The large photo in several sizes"],
        ["data-gallery-size", "Its size, such as `2000x1335`, so its shape is known at once"],
        ["data-gallery-more", "Words over the last photo on the page, such as `+4`"],
        ["data-gallery-src", "The large photo, on an element that is not a link, such as a button"],
        ["data-gallery-ignore", "This link stays a normal link"],
      ],
    },
    {
      title: "Words",
      text: "On the gallery, in the language of your page:",
      settings: [
        ["data-label", "What it is called. `Pictures` is the default"],
        ["data-label-count", "`{index} of {count}`"],
        ["data-label-close", "The button that closes it"],
        ["data-label-previous", "The button to the photo before"],
        ["data-label-next", "The button to the next photo"],
        ["data-label-in", "Zoom in"],
        ["data-label-out", "Zoom out"],
        ["data-label-error", "What stands on a photo that did not load"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-gallery-size", "How large the small photos are"],
        ["--ab-gallery-gap", "The room between them"],
        ["--ab-gallery-radius", "Their corners"],
        ["--ab-gallery-picture-radius", "The corners of the large photo. On a phone it has none"],
        ["--ab-gallery-room", "The color around the large photo"],
      ],
    },
    {
      title: "Many photos",
      points: [
        "Only the open photo and its two neighbors load large.",
        'Give the small ones loading="lazy". A gallery of 300 opens as smoothly as one of three.',
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. Without the script a press opens the large photo as a page. To start it yourself:",
      code: `import { gallery } from "@abgin/ui/gallery";

gallery.mount(document.querySelector(".gallery"));`,
    },
    {
      title: "Accessibility",
      points: [
        "The arrow keys go on, + and - zoom, 0 shows the whole photo, and Escape closes it.",
        "In a zoomed photo the arrow keys look around first.",
        "A screen reader hears the number of each photo and what it shows, so give every photo an `alt`.",
        "The focus goes back to the photo that was open last.",
        "With less motion photos fade in place of flying.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The next photo comes from the left, and the arrows turn around.",
    },
  ],
};
