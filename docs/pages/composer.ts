import type { Page } from "./kit/page.ts";

const send = (more = "") =>
  `<button class="btn btn-primary btn-circle [[composer-send]]" aria-label="Send"${more}>
        <span class="swap" aria-hidden="true">{{arrow-up}}{{stop}}</span>
      </button>`;
const add = `<label class="btn btn-ghost btn-circle [[composer-add]]">{{plus}}<input type="file" multiple aria-label="Add a file" /></label>`;
const field = (words: string, inside: string) => `<div class="input input-group input-group-grow">
    <textarea rows="1" aria-label="${words}" placeholder="${words}"></textarea>
    <div class="input-bar">
      ${inside}
    </div>
  </div>`;

export const page: Page = {
  since: "0.11.0",
  title: "Composer",
  lead: "The field at the foot of a chat, for a question to an AI or a message to a person.",
  tile: {
    also: "prompt box ask ai chat input message field send stop attach file assistant",
    size: "small",
    html: `<form class="composer" style="inline-size: 13rem"><div class="input input-group input-group-grow"><textarea rows="1" aria-label="Ask" placeholder="Ask anything"></textarea><div class="input-bar"><span class="btn btn-primary btn-circle composer-send">{{arrow-up}}</span></div></div></form>`,
  },
  sheets: ["composer", "input-group", "chip", "swap", "chat", "avatar", "prose", "segmented", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Enter sends, and Shift with Enter starts a new line. While the answer comes, the round button stops it.",
      wide: true,
      code: `<form class="[[composer]]" [[aria-busy="false"]]>
  ${field(
    "Ask about your garden",
    `${add}
      ${send()}`,
  )}
</form>`,
      live: `<div class="stack" id="composer-try" style="inline-size: 100%">
<ol class="chat" aria-label="Your garden" style="max-inline-size: 48rem; margin-inline: auto; inline-size: 100%"><li class="chat-group chat-mine"><div class="chat-stack"><p class="chat-bubble">When do I plant tulips?</p></div></li><li class="chat-group"><div class="chat-stack"><div class="chat-answer prose"><p>In October or November, before the first frost. Put them about 15 cm deep, with the point up.</p></div></div></li></ol>
<form class="composer">
  ${field("Ask about your garden", `${add}\n${send()}`)}
</form></div>`,
    },
    {
      title: "With a choice",
      note: "Put a quiet button that opens a menu, or a small segmented control, beside the round one.",
      wide: true,
      code: `<form class="composer">
  ${field(
    "Ask anything",
    `${add}
      <fieldset class="segmented segmented-sm" aria-label="How long to think">
        <label class="segmented-item"><input type="radio" name="depth" checked />Fast</label>
        <label class="segmented-item"><input type="radio" name="depth" />Careful</label>
      </fieldset>
      ${send()}`,
  )}
</form>`,
    },
    {
      title: "Large",
      note: "For the start of a chat, where the field is the page.",
      wide: true,
      code: `<form class="composer [[composer-large]]">
  ${field(
    "What are we growing today?",
    `${add}
      ${send()}`,
  )}
</form>`,
    },
    {
      title: "A message to a person",
      note: "Only the text and the button. Nothing is sent while there is nothing to send.",
      wide: true,
      code: `<form class="composer">
  ${field("Message to Sara", send())}
</form>`,
    },
  ],
  classes: [
    ["Parts", "composer-send composer-add composer-files"],
    ["At the start of a chat", "composer-large"],
  ],
  rows: [
    {
      title: "From your own code",
      text: "The form is a plain form. Listen to submit, say that an answer is coming with aria-busy, and stop when people ask you to.",
      code: `form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = new FormData(form); // the text, and the files
  form.reset();
  form.ariaBusy = "true";
  await answer(question, stop.signal);
  form.ariaBusy = "false";
});
form.addEventListener("abgin:stop", () => stop.abort());`,
    },
    {
      title: "Files",
      text: "People choose them, paste them or drop them on the field. Each shows as a chip that can be removed, and the form sends them. The accept of the file field says which ones you take.",
    },
    {
      title: "Upload before sending",
      text: "When your app uploads a file as soon as it is chosen, say how far it is. The chip shows a bar, then a check, or what went wrong.",
      code: `import { setFileState } from "@abgin/abgin";

setFileState(input, file, { progress: 0.4 });
setFileState(input, file, { state: "done" });
setFileState(input, file, { state: "error", message: "Larger than 10 MB" });`,
    },
    {
      title: "On a phone",
      text: 'The words get the whole width, and the buttons stand under them. Enter starts a new line there, because its keyboard has no Shift with Enter. Write enterkeyhint="send" on the text to send with it.',
    },
    {
      title: "Customize",
      settings: [
        ["--ab-composer-width", "How wide it gets"],
        ["--ab-composer-font-size", "The size of the text"],
        ["--ab-composer-padding", "The room between the edge and the buttons"],
        ["--ab-composer-radius", "The corners. They follow the round button by themselves"],
        ["--ab-composer-bg", "The fill"],
        ["--ab-composer-hint", "The color of the words in an empty field"],
        ["--ab-composer-shadow", "The shadow"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "The text needs a name, such as “Your question”: the words in an empty field are not one.",
        "The round button says what it does now, “Send” or “Stop”. Write data-stop-label for your own word.",
        "When a file is removed, the focus goes to the next one.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The round button stands on the left. There is nothing to set.",
    },
  ],
};
