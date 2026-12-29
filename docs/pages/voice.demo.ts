import type { Scope } from "@abgin/core/lifecycle";

/** A few seconds of humming that is as loud as the bars say: no voice of a real person, and no file to load. */
function hum(bars: readonly number[], seconds: number, low: number): Blob {
  const rate = 11025;
  const count = Math.floor(rate * seconds);
  const data = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) data.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  data.setUint32(4, 36 + count * 2, true);
  text(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, "data");
  data.setUint32(40, count * 2, true);
  let turn = 0;
  let loud = 0;
  for (let i = 0; i < count; i++) {
    const part = (i / count) * bars.length;
    loud += ((bars[Math.floor(part)] ?? 0) / 100 - loud) * 0.004;
    // The voice goes up where it is loud, as people do.
    turn += (2 * Math.PI * low * (1 + loud * 0.35 + Math.sin(part * 1.7) * 0.06)) / rate;
    const wave = Math.sin(turn) + Math.sin(turn * 2) * 0.5 + Math.sin(turn * 3) * 0.3 + Math.sin(turn * 5) * 0.12;
    data.setInt16(44 + i * 2, wave * loud * 9000, true);
  }
  return new Blob([data], { type: "audio/wav" });
}

/** The messages hum, and what people record stands in the chat above the field. */
export function start(page: HTMLElement, scope: Scope) {
  const made: string[] = [];
  const address = (sound: Blob) => {
    const url = URL.createObjectURL(sound);
    made.push(url);
    return url;
  };
  Array.from(page.querySelectorAll<HTMLElement>(".voice[data-bars]"), (each, i) => {
    const audio = each.querySelector("audio");
    const bars = (each.dataset["bars"] ?? "").split(" ").map(Number);
    if (audio) audio.src = address(hum(bars, Number(each.dataset["seconds"]), i % 2 ? 128 : 205));
  });
  const box = page.querySelector<HTMLElement>("#voice-try");
  const chat = box?.querySelector(".chat");
  const add = (inside: HTMLElement) => {
    const item = document.createElement("li");
    item.className = "chat-group chat-mine";
    item.innerHTML = `<div class="chat-stack"><div class="chat-bubble"></div></div>`;
    item.querySelector(".chat-bubble")?.append(inside);
    // The last two are enough here.
    while ((chat?.children.length ?? 0) > 1) chat?.firstElementChild?.remove();
    chat?.append(item);
  };
  if (box) {
    scope.listen(box, "abgin:voice", (event) => {
      const { blob, seconds, bars } = (event as CustomEvent<{ blob: Blob; seconds: number; bars: readonly number[] }>)
        .detail;
      const message = document.createElement("div");
      message.className = "voice";
      message.dataset["bars"] = bars.join(" ");
      message.dataset["seconds"] = String(seconds);
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.src = address(blob);
      message.append(audio);
      add(message);
    });
    scope.listen(box, "submit", (event) => {
      event.preventDefault();
      const text = box.querySelector("textarea");
      if (!text?.value.trim()) return;
      const words = document.createElement("span");
      words.textContent = text.value.trim();
      add(words);
      box.querySelector("form")?.reset();
    });
  }
  scope.onDispose(() => {
    for (const url of made) URL.revokeObjectURL(url);
  });
}
