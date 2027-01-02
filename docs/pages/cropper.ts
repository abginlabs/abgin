import type { Page } from "./kit/page.ts";

const ours = (id: string, text = "Use our photo"): string =>
  `<div><button class="btn btn-soft btn-sm" type="button" data-cropper-try="${id}">${text}</button></div>`;

export const page: Page = {
  since: "next",
  title: "Cropper",
  lead: "People choose which part of their photo to keep, before your page gets it.",
  tile: {
    also: "crop image photo avatar upload cut resize rotate zoom straighten cropperjs",
    html: `<div class="cropper" data-abgin-cropper="ready" style="--ab-cropper-height: 6.5rem; inline-size: 10rem"><div class="cropper-stage"><img src="/valley-small.jpg" alt="" style="inline-size: 100%; block-size: 100%; object-fit: cover" /><div class="cropper-frame" style="inset: 14% 24%"><div class="cropper-corners"><i></i><i></i><i></i><i></i></div></div></div></div>`,
  },
  sheets: ["cropper", "segmented", "file-input", "avatar", "stack"],
  samples: [
    {
      title: "Crop before upload",
      note: "Choose a photo, and the dialog opens. Your form gets the cropped one, and the original stays with you.",
      columns: true,
      code: `<input class="file-input" type="file" accept="image/*" aria-label="Your photo" [[data-crop="1/1"]] />`,
      live: `<div class="stack"><input class="file-input" id="cropper-first" type="file" accept="image/*" aria-label="Your photo" data-crop="1/1" />
${ours("cropper-first")}</div>`,
    },
    {
      title: "Profile photo",
      note: "`round` shows a circle. The result appears in the picture you name.",
      columns: true,
      code: `<img class="avatar avatar-xl" [[id="me"]] src="/haze-small.jpg" alt="You" />
<input class="file-input" type="file" accept="image/*" aria-label="Your photo"
  [[data-crop="round"]] [[data-crop-preview="#me"]] />`,
      live: `<div class="stack stack-horizontal"><img class="avatar avatar-xl" id="cropper-me" src="/haze-small.jpg" alt="You" />
<div class="stack"><input class="file-input" id="cropper-round" type="file" accept="image/*" aria-label="Your photo" data-crop="round" data-crop-preview="#cropper-me" />
${ours("cropper-round")}</div></div>`,
    },
    {
      title: "Several photos, several shapes",
      note: "They open one after another, and people choose the shape. For that, load `segmented.css` too.",
      wide: true,
      code: `<label class="file-input-zone">
  <input class="file-input" type="file" accept="image/*" [[multiple]] [[data-crop="free 1/1 4/3 16/9"]] />
  {{image}}
  <strong>Drop photos here</strong>
  <span>or click to choose them</span>
</label>`,
      live: `<div class="stack" style="inline-size: 100%"><div><label class="file-input-zone">
  <input class="file-input" id="cropper-many" type="file" accept="image/*" multiple data-crop="free 1/1 4/3 16/9" />
  {{image}}
  <strong>Drop photos here</strong>
  <span>or click to choose them</span>
</label></div>
${ours("cropper-many", "Use two of ours")}</div>`,
    },
    {
      title: "On the page",
      note: "Drag the photo or the frame. Zoom with two fingers, a double click, or the wheel once you have pressed it.",
      wide: true,
      plain: true,
      code: `<div class="[[cropper]]">
  <img src="/valley.jpg" alt="Fog between two granite walls" />
</div>`,
      live: `<div class="cropper" style="inline-size: 100%"><img src="/valley.jpg" alt="Fog between two granite walls" /></div>`,
    },
    {
      title: "Every tool",
      note: "Name the ones you want. A tilted photo still fills the frame.",
      wide: true,
      plain: true,
      code: `<div class="cropper" data-crop="16/9" [[data-crop-tools="zoom straighten turn flip reset"]]>
  <img src="/boat.jpg" alt="A wooden boat on a green lake" />
</div>`,
      live: `<div class="cropper" data-crop="16/9" data-crop-tools="zoom straighten turn flip reset" style="inline-size: 100%"><img src="/boat.jpg" alt="A wooden boat on a green lake" /></div>`,
    },
    {
      title: "Size and type",
      note: "How large the result may be, how small a part people may keep, and how it is written.",
      codeOnly: true,
      code: `<input class="file-input" type="file" accept="image/*" aria-label="Your photo" data-crop="1/1"
  [[data-crop-size="800x800"]] [[data-crop-min="200x200"]] [[data-crop-type="image/webp"]] />`,
    },
    {
      title: "From your own code",
      note: "The same dialog for any file. It gives back `null` when people cancel.",
      codeOnly: true,
      code: `import { [[cropFile]] } from "@abgin/abgin";

const photo = await cropFile(file, { crop: "1/1", size: "800x800" });
if (photo) await upload(photo);`,
    },
  ],
  classes: [
    ["Around a picture", "cropper"],
    ["Your own tools", "cropper-tools"],
    [
      "Drawn by the script",
      "cropper-stage cropper-picture cropper-frame cropper-corners cropper-row cropper-shapes cropper-sliders cropper-slider cropper-turn cropper-flip cropper-reset cropper-dialog",
    ],
  ],
  rows: [
    {
      title: "Its script",
      text: "`start()` finds each `cropper` and each file input with `data-crop`. The field hears nothing until the photo is cropped, so a form, Livewire or React sends one file, once. To start them yourself:",
      code: `import { cropField, cropper } from "@abgin/abgin";

cropField.mount(document.querySelector("[data-crop][type=file]"));
cropper.mount(document.querySelector(".cropper"));`,
    },
    {
      title: "Crop on your server",
      text: "Put a hidden field in the cropper, and it holds the crop in pixels of the original. Flip first, then turn, then cut. With a `value` in it, the cropper opens with that crop.",
      code: `<div class="cropper">
  <img src="/valley.jpg" alt="Fog between two granite walls" />
  <input type="hidden" name="crop" />
</div>
<!-- { "x": 120, "y": 0, "width": 900, "height": 900, "rotate": 90, "flip": false } -->`,
    },
    {
      title: "Hear about a change, and take the picture",
      code: `const element = document.querySelector(".cropper");

element.addEventListener("abgin:crop", (event) => show(event.detail));
const blob = await cropPicture(element, { type: "image/webp" });`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-cropper-height", "How high the room of the photo is"],
        ["--ab-cropper-radius", "The corners of the room"],
        ["--ab-cropper-room", "The color around the photo"],
        ["--ab-cropper-glow", "How much of the photo’s colors the room takes"],
        ["--ab-cropper-veil", "What lies over the part that goes"],
        ["--ab-cropper-veil-strength", "How much of it"],
        ["--ab-cropper-line", "The color of the frame"],
        ["--ab-cropper-corner", "How long the corners are"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Arrow keys move the photo, plus and minus zoom, 0 starts over, and Shift with an arrow changes the frame.",
        "A screen reader hears the new size after each change.",
        "Set the words in another language with attributes such as data-label-done and data-label-cancel.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The tools and the buttons change sides. In the photo, left stays left.",
    },
  ],
};
