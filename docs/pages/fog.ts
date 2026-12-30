import type { Page } from "./kit/page.ts";

const words = "position: absolute; inset: 10% 45% 40% 5%";

export const page: Page = {
  since: "0.8.1",
  title: "Fog",
  lead: "A photo behind a cold window. Wipe the glass clear with the pointer or a finger.",
  tile: {
    also: "window glass steam breath mist condensation wipe drops rain photo hero scratch reveal",
    html: `<div class="fog" style="inline-size: 100%; block-size: 9rem; border-radius: 1rem">
  <img src="/valley-small.jpg" alt="" />
</div>`,
  },
  sheets: ["fog"],
  samples: [
    {
      title: "Basic",
      note: "Wipe over it. After half a minute it is fogged again. A finger has written the words, and they fill the box you give them.",
      wide: true,
      code: `<div class="[[fog]]" style="inline-size: 100%; block-size: 24rem; border-radius: 1rem">
  <img src="/window.jpg" alt="A window of colored glass" />
  <p class="[[fog-words]]" style="${words}">Good<br />morning</p>
</div>`,
    },
    {
      title: "Leave a place clear",
      note: "A hand has wiped this box, so what matters is easy to see.",
      wide: true,
      code: `<div class="fog" style="inline-size: 100%; block-size: 22rem; border-radius: 1rem; --ab-fog-amount: 0.8">
  <img src="/boat.jpg" alt="A wooden boat on a green lake" />
  <div class="[[fog-clear]]" style="position: absolute; inset: 38% 22% 12% 30%"></div>
</div>`,
    },
    {
      title: "Another photo",
      note: "Change the photo, and it comes with a breath on the glass, from where the pointer was.",
      wide: true,
      code: `<div class="fog" id="window" style="inline-size: 100%; block-size: 22rem; border-radius: 1rem">
  <img src="/lake.jpg" alt="The view today" />
</div>
<div class="join" role="group" aria-label="Photo">
  <button class="btn join-item" type="button" data-view="/lake.jpg">Lake</button>
  <button class="btn join-item" type="button" data-view="/tulips.jpg">Tulips</button>
  <button class="btn join-item" type="button" data-view="/waves.jpg">Waves</button>
</div>
<script>
  document.querySelector("#window img").[[src]] = "/tulips.jpg";
</script>`,
      live: `<div class="fog" id="window" style="inline-size: 100%; block-size: 22rem; border-radius: 1rem">
  <img src="/lake.jpg" alt="The view today" />
</div>
<div class="join" role="group" aria-label="Photo">
  <button class="btn join-item" type="button" data-view="/lake.jpg">Lake</button>
  <button class="btn join-item" type="button" data-view="/tulips.jpg">Tulips</button>
  <button class="btn join-item" type="button" data-view="/waves.jpg">Waves</button>
</div>`,
    },
    {
      title: "Something in front",
      note: "Everything else in it lies in front of the glass. In pure glass it bends the fogged photo.",
      wide: true,
      code: `<div class="fog" style="inline-size: 100%; block-size: 22rem; border-radius: 1rem">
  <img src="/valley.jpg" alt="Fog in the valley, a river in front" />
  <div class="card" style="position: absolute; inset: auto auto 1.5rem 1.5rem; max-inline-size: 18rem">
    <div class="card-body">
      <h3 class="card-title">The hut is open</h3>
      <p>Soup from noon, beds from four.</p>
      <div class="card-actions"><button class="btn btn-primary" type="button">Book a bed</button></div>
    </div>
  </div>
</div>`,
    },
    {
      title: "Behind the whole page",
      note: "Put it first in the page.",
      codeOnly: true,
      code: `<body>
  <div class="fog [[fog-page]]">
    <img src="/window.jpg" alt="" />
  </div>
  <main>…</main>
</body>`,
    },
    {
      title: "Draw on it",
      note: "Breathe on the glass, and there is room to draw. The places are in px from the corner of the pane.",
      codeOnly: true,
      code: `import { [[breatheOn]], [[wipeFog]] } from "@abgin/ui/fog";

breatheOn(pane); // all of it fogs up for 14 seconds

wipeFog(pane, [{ x: 40, y: 60 }, { x: 200, y: 90 }], { radius: 12, stays: true });`,
    },
    {
      title: "In React",
      note: "Give the photo another address, and the pane does the rest.",
      codeOnly: true,
      code: `import { useEffect, useRef } from "react";
import { fog } from "@abgin/ui/fog";

export function Fog({ photo, alt, children }) {
  const root = useRef(null);
  useEffect(() => {
    const pane = root.current;
    fog.mount(pane);
    return () => fog.unmount(pane);
  }, []);
  return (
    <div className="fog" ref={root}>
      <img src={photo} alt={alt} />
      {children}
    </div>
  );
}`,
    },
  ],
  classes: [
    ["Element", "fog fog-page"],
    ["Parts", "fog-words fog-clear"],
    ["Made by the script", "fog-pane"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [["data-fog-wipe", "`none`: nobody can wipe it. The fog, the words and the drops stay"]],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-fog-start", "How much fog there is at the start, on a phone at the top, from 0 to 1"],
        ["--ab-fog-bottom", "At the bottom"],
        ["--ab-fog-edges", "At the edges"],
        ["--ab-fog-amount", "Everywhere"],
        ["--ab-fog-color", "The milk in the fog. More of it makes words in front easier to read"],
        ["--ab-fog-finger", "Half as wide as a finger"],
        ["--ab-fog-seconds", "How long a wiped place needs to fog up again"],
        ["--ab-fog-drops", "`0`: no drops"],
        ["--ab-fog-pen", "The width of the writing, as a part of the size of its letters"],
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. It draws with WebGL 2, only while people can see it. Without the script, or without WebGL, a plain mist lies on the photo, and the words stand in it. To start it yourself:",
      code: `import { fog } from "@abgin/ui/fog";

fog.mount(document.querySelector(".fog"));`,
    },
    {
      title: "Photos from another address",
      text: "A browser hands out the pixels of a photo only when its server allows it. Put the photo on your own address, or add `crossorigin` to the `<img>` when the other server sends the header for it. Else the plain mist stays, and the console says why.",
    },
    {
      title: "Accessibility",
      points: [
        "The photo keeps its `alt`, and the words are text. Nobody needs to wipe anything to go on.",
        "With less motion there are no drops and no writing hand, and a new photo fades in.",
        "A finger that moves up or down still scrolls the page.",
        "Check the contrast of words in front of it, or raise the milk with `--ab-fog-color`.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The fog at the start is on the right. Words in another script than Latin are written in the font of their element.",
    },
  ],
};
