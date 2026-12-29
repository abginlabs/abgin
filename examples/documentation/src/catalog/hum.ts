// A sound for the voice messages of the examples, so they need no file: it hums for as long and as loud as the bars say.
// Your page has the recording itself.

/** Gives the `<audio>` of a `voice` a sound made from its own `data-bars` and `data-seconds`. */
export function hum(message: HTMLElement): void {
  const audio = message.querySelector("audio");
  if (!audio) return;
  const bars = (message.dataset["bars"] ?? "50").split(" ").map(Number);
  const rate = 11025;
  const count = Math.floor(rate * Number(message.dataset["seconds"] ?? 3));
  const sound = new DataView(new ArrayBuffer(44 + count * 2));
  const words = [0x52494646, 0x57415645, 0x666d7420, 0x64617461]; // RIFF WAVE fmt data
  [0, 8, 12, 36].forEach((at, i) => {
    sound.setUint32(at, words[i] ?? 0);
  });
  sound.setUint32(4, 36 + count * 2, true);
  sound.setUint32(16, 16, true);
  sound.setUint16(20, 1, true);
  sound.setUint16(22, 1, true);
  sound.setUint32(24, rate, true);
  sound.setUint32(28, rate * 2, true);
  sound.setUint16(32, 2, true);
  sound.setUint16(34, 16, true);
  sound.setUint32(40, count * 2, true);
  let turn = 0;
  let loud = 0;
  for (let i = 0; i < count; i++) {
    loud += ((bars[Math.floor((i / count) * bars.length)] ?? 0) / 100 - loud) * 0.004;
    turn += (2 * Math.PI * 170 * (1 + loud * 0.35)) / rate;
    sound.setInt16(44 + i * 2, (Math.sin(turn) + Math.sin(turn * 2) / 2 + Math.sin(turn * 3) / 3) * loud * 9000, true);
  }
  audio.src = URL.createObjectURL(new Blob([sound], { type: "audio/wav" }));
}
