// A voice message (docs/components/voice.md): its bars are a slider, one message plays at a time, and the recorder sends
// what it heard. The sound and the microphone are stand-ins, so the test hears nothing and needs no codec.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const message = (id: string) =>
  `<div class="voice" id="${id}" data-bars="20 60 100 40" data-seconds="8"><audio preload="none"></audio></div>`;

async function show(page: Page): Promise<void> {
  await open(
    page,
    [CSS.all, "/packages/css/dist/components/voice.css"],
    `${message("a")}${message("b")}<form id="form"><button type="button" id="mic" data-voice-record="row">Record</button></form>
     <div class="voice-recorder" id="row" hidden></div>`,
  );
  await page.evaluate(async () => {
    const playing = new WeakSet<HTMLMediaElement>();
    Object.defineProperty(HTMLMediaElement.prototype, "paused", {
      get(this: HTMLMediaElement) {
        return !playing.has(this);
      },
    });
    HTMLMediaElement.prototype.play = function () {
      playing.add(this);
      this.dispatchEvent(new Event("play"));
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      if (playing.delete(this)) this.dispatchEvent(new Event("pause"));
    };
    const { voice } = await import("@abgin/ui/voice");
    const { voiceRecorder } = await import("@abgin/ui/voice-recorder");
    for (const each of document.querySelectorAll<HTMLElement>(".voice")) voice.mount(each);
    voiceRecorder.mount(document.getElementById("row")!);
  });
}
const states = (page: Page) =>
  page.locator(".voice").evaluateAll((all) => all.map((each) => each.getAttribute("data-abgin-voice")));

test("one message plays at a time, and a press or a key on the bars goes there", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page);
  await expect(page.locator("#a .voice-time")).toHaveText("0:08");
  await page.locator("#a .voice-play").click();
  await expect.poll(() => states(page)).toEqual(["playing", "paused"]);
  await expect(page.locator("#a .voice-play")).toHaveAttribute("aria-label", "Pause");
  await page.locator("#b .voice-play").click();
  await expect.poll(() => states(page)).toEqual(["paused", "playing"]);
  await page.locator("#b .voice-play").click();

  const bars = (await page.locator("#a .voice-bars").boundingBox())!;
  await page.mouse.click(bars.x + bars.width / 2, bars.y + bars.height / 2);
  await expect(page.locator("#a .voice-time")).toHaveText("0:04");
  await page.locator("#a input").focus();
  await page.keyboard.press("End");
  await expect(page.locator("#a input")).toHaveAttribute("aria-valuetext", "0:08 of 0:08");
  expect(errors).toEqual([]);
});

test("the recorder takes the place of the form and sends the sound, its length and its bars", async ({ page }) => {
  await show(page);
  await page.evaluate(() => {
    const freed = { count: 0 };
    const ear = { fftSize: 0, getByteTimeDomainData: (wave: Uint8Array) => wave.fill(180) };
    class Sound {
      resume = () => Promise.resolve();
      close = () => Promise.resolve();
      createAnalyser = () => ear;
      createMediaStreamSource = () => ({ connect: () => undefined });
    }
    class Recorder extends EventTarget {
      state = "inactive";
      mimeType = "audio/webm";
      start(): void {
        this.state = "recording";
      }
      stop(): void {
        this.state = "inactive";
        this.dispatchEvent(Object.assign(new Event("dataavailable"), { data: new Blob(["sound"]) }));
        this.dispatchEvent(new Event("stop"));
      }
    }
    Object.assign(window, { AudioContext: Sound, MediaRecorder: Recorder, freed });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: () => freed.count++ }] }) },
    });
    document.addEventListener("abgin:voice", (event) => {
      const { blob, seconds, bars } = (event as CustomEvent<{ blob: Blob; seconds: number; bars: number[] }>).detail;
      Object.assign(window, { got: [blob.type, seconds > 0.6, bars.length > 4 && bars.every((bar) => bar === 100)] });
    });
  });
  const got = () =>
    page.evaluate(() => [
      (window as { got?: unknown }).got,
      (window as never as { freed: { count: number } }).freed.count,
    ]);

  await page.locator("#mic").click();
  await expect(page.locator("#row")).toBeVisible();
  await expect(page.locator("#form")).toBeHidden();
  await expect(page.locator(".voice-done")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#row")).toBeHidden();
  await expect(page.locator("#mic")).toBeFocused();
  expect(await got()).toEqual([undefined, 1]);

  await page.locator("#mic").click();
  await expect(page.locator("#row .voice-time")).toHaveText("0:01");
  await page.locator(".voice-done").click();
  await expect.poll(got).toEqual([["audio/webm", true, true], 2]);

  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("No", "NotAllowedError"));
  });
  await page.locator("#mic").click();
  await expect(page.locator(".voice-says")).toContainText("may not use the microphone");
});
