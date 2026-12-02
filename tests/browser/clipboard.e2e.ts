import { expect, test } from "@playwright/test";
import type { Scope } from "@abgin/core/lifecycle";
import type { mountClipboard } from "@abgin/ui/clipboard";

interface DeferredWrite {
  resolve(): void;
  reject(error: Error): void;
}

interface ClipboardFixture {
  writes: string[];
  pending: DeferredWrite[];
  mode: "resolve" | "reject" | "throw" | "pending";
  scope: Scope;
  newScope: () => Scope;
  mount: typeof mountClipboard;
}

declare global {
  interface Window {
    clipboardFixture: ClipboardFixture;
  }
}

const failed = "Couldn't copy. Select the text and copy it manually.";

test.beforeEach(async ({ page }) => {
  await page.goto("/tests/browser/fixtures/blank.html");
  await page.evaluate(async () => {
    const { createScope } = await import("@abgin/core/lifecycle");
    const { mountClipboard } = await import("@abgin/ui/clipboard");
    const fixture: ClipboardFixture = {
      writes: [],
      pending: [],
      mode: "resolve",
      scope: createScope(),
      newScope: createScope,
      mount: mountClipboard,
    };
    window.clipboardFixture = fixture;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText(text: string): Promise<void> {
          fixture.writes.push(text);
          const denied = new DOMException("Write denied", "NotAllowedError");
          if (fixture.mode === "reject") return Promise.reject(denied);
          if (fixture.mode === "throw") throw denied;
          if (fixture.mode === "pending") {
            return new Promise((resolve, reject) => fixture.pending.push({ resolve, reject }));
          }
          return Promise.resolve();
        },
      },
    });
    document.body.innerHTML = `
      <pre><code id="source"></code></pre>
      <button type="button" data-copy-from="source" data-copy-status="status">Copy code</button>
      <textarea id="note">Original value</textarea>
      <button type="button" data-copy-from="note" data-copy-status="status">Copy note</button>
      <p id="status" role="status" aria-atomic="true"></p>
    `;
    document.getElementById("source")!.textContent = "  pnpm add abgin\n\t echo '<done>' \n\n";
  });
});

test("copies exact text, live textarea values, and an empty callback string with one mount", async ({ page }) => {
  await page.evaluate(() => {
    const { mount, scope, newScope } = window.clipboardFixture;
    mount(document, scope, {
      getText: (button) => button.dataset["copyOverride"],
      messages: { copied: "<Copied command>", failed: "Copy failed." },
    });
    const duplicate = newScope();
    mount(document, duplicate, { getText: () => "duplicate" });
    duplicate.dispose();
  });
  const button = page.getByRole("button", { name: "Copy code" });
  const status = page.getByRole("status");
  await button.focus();
  const selection = await page.evaluate(() => {
    const selected = getSelection()!;
    selected.selectAllChildren(document.querySelector("#source")!);
    return selected.toString();
  });

  await page.keyboard.press("Enter");
  await expect(status).toHaveText("<Copied command>");
  await expect(status.locator("*")).toHaveCount(0);
  await expect(button).toBeFocused();
  expect(await page.evaluate(() => getSelection()!.toString())).toBe(selection);
  await page.locator("#note").fill("Edited textarea\n\tsecond line");
  await page.getByRole("button", { name: "Copy note" }).click();

  await page.evaluate(() => {
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.textContent = "Copy empty";
    trigger.dataset["copyFrom"] = "";
    trigger.dataset["copyOverride"] = "";
    trigger.dataset["copyStatus"] = "status";
    document.body.append(trigger);
  });
  await page.getByRole("button", { name: "Copy empty" }).click();
  expect(await page.evaluate(() => window.clipboardFixture.writes)).toEqual([
    "  pnpm add abgin\n\t echo '<done>' \n\n",
    "Edited textarea\n\tsecond line",
    "",
  ]);
});

test("handles missing sources, denied writes, synchronous failures, and unavailable APIs", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.evaluate(() => {
    window.clipboardFixture.mount(document, window.clipboardFixture.scope);
  });
  const button = page.getByRole("button", { name: "Copy code" });
  const status = page.getByRole("status");

  await button.evaluate((trigger) => {
    trigger.setAttribute("data-copy-from", "missing-source");
  });
  await button.click();
  await expect(status).toHaveText(failed);
  expect(await page.evaluate(() => window.clipboardFixture.writes)).toEqual([]);

  await button.evaluate((trigger) => {
    trigger.setAttribute("data-copy-from", "source");
  });
  for (const mode of ["reject", "throw"] as const) {
    await page.evaluate((value) => {
      window.clipboardFixture.mode = value;
    }, mode);
    await button.focus();
    await page.keyboard.press("Space");
    await expect(status).toHaveText(failed);
    await expect(button).toBeFocused();
  }

  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await button.click();
  await expect(status).toHaveText(failed);
  expect(await page.evaluate(() => window.clipboardFixture.writes)).toHaveLength(2);
  expect(errors).toEqual([]);
});

test("uses the manual-copy message on an insecure origin", async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(window, "isSecureContext", { value: false });
    window.clipboardFixture.mount(document, window.clipboardFixture.scope);
  });
  await page.getByRole("button", { name: "Copy code" }).click();
  await expect(page.getByRole("status")).toHaveText(failed);
  expect(await page.evaluate(() => window.clipboardFixture.writes)).toEqual([]);
});

test("repeats identical status messages and rejects an older result for the same region", async ({ page }) => {
  await page.clock.install();
  await page.evaluate(() => {
    const { mount, scope } = window.clipboardFixture;
    mount(document, scope);
    const status = document.querySelector("#status")!;
    new MutationObserver(() => {
      if (status.textContent) {
        const count = Number(status.getAttribute("data-announcements") ?? "0");
        status.setAttribute("data-announcements", String(count + 1));
      }
    }).observe(status, { childList: true });
  });

  const button = page.getByRole("button", { name: "Copy code" });
  const status = page.getByRole("status");
  for (let count = 1; count <= 2; count++) {
    await button.click();
    await page.clock.runFor(120);
    await expect(status).toHaveText("Copied.");
    await expect(status).toHaveAttribute("data-announcements", String(count));
  }

  await page.evaluate(() => {
    window.clipboardFixture.mode = "pending";
  });
  await button.click();
  await page.getByRole("button", { name: "Copy note" }).click();
  await expect(status).toBeEmpty();
  await page.evaluate(() => {
    window.clipboardFixture.pending[1]!.resolve();
  });
  await page.clock.runFor(120);
  await expect(status).toHaveAttribute("data-announcements", "3");
  await page.evaluate(() => {
    window.clipboardFixture.pending[0]!.reject(new Error("The older request failed."));
  });
  await page.clock.runFor(120);
  await expect(status).toHaveText("Copied.");
  await expect(status).toHaveAttribute("data-announcements", "3");
});

for (const changed of ["trigger", "status", "scope"] as const) {
  test(`drops delayed feedback after the ${changed} is gone`, async ({ page }) => {
    await page.clock.install();
    await page.evaluate(() => {
      const fixture = window.clipboardFixture;
      fixture.mode = "pending";
      fixture.mount(document, fixture.scope);
    });
    const button = page.getByRole("button", { name: "Copy code" });
    const status = page.getByRole("status");
    await button.click();
    await page.evaluate((key) => {
      const fixture = window.clipboardFixture;
      if (key === "trigger") document.querySelector("button")!.remove();
      if (key === "status") {
        const current = document.getElementById("status")!;
        current.replaceWith(current.cloneNode());
      }
      if (key === "scope") fixture.scope.dispose();
      fixture.pending[0]!.resolve();
    }, changed);
    await page.clock.runFor(120);
    await expect(status).toBeEmpty();
    if (changed === "scope") {
      await button.click();
      expect(await page.evaluate(() => window.clipboardFixture.writes)).toHaveLength(1);

      await page.evaluate(() => {
        const fixture = window.clipboardFixture;
        fixture.mode = "resolve";
        fixture.mount(document, fixture.newScope());
      });
      await button.click();
      await page.clock.runFor(120);
      await expect(status).toHaveText("Copied.");
    }
  });
}

test("announces inside a modal and removes the fallback region on disposal", async ({ page }) => {
  await page.evaluate(() => {
    const { mount, scope } = window.clipboardFixture;
    const dialog = document.createElement("dialog");
    dialog.innerHTML = '<button type="button" data-copy-from="source">Copy in dialog</button>';
    document.body.append(dialog);
    dialog.showModal();
    mount(document, scope);
  });
  const dialog = page.getByRole("dialog");
  const button = dialog.getByRole("button");
  await button.click();
  await expect(dialog.getByRole("status")).toHaveText("Copied.");
  await expect(page.locator("body > [aria-live]")).toHaveCount(0);
  await expect(button).toBeFocused();
  await page.evaluate(() => {
    window.clipboardFixture.scope.dispose();
  });
  await expect(dialog.getByRole("status")).toHaveCount(0);
});

test("resolves shadow sources locally and handles a closed shadow click once", async ({ page }) => {
  await page.evaluate(() => {
    const { mount, scope } = window.clipboardFixture;
    mount(document, scope);

    const openHost = document.createElement("div");
    document.body.append(openHost);
    const openRoot = openHost.attachShadow({ mode: "open" });
    openRoot.innerHTML =
      '<span id="source">Open shadow text</span><button data-copy-from="source">Copy in shadow</button>';
    mount(openRoot, scope);
  });

  await page.getByRole("button", { name: "Copy in shadow" }).click();
  const liveRegion = page.locator("[aria-live]");
  await expect(liveRegion).toHaveText("Copied.");

  await page.evaluate(() => {
    const { mount, scope } = window.clipboardFixture;
    const outer = document.querySelector("button")!;
    const host = document.createElement("span");
    outer.append(host);
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = '<span id="source">Closed shadow text</span><button data-copy-from="source">Copy</button>';
    mount(root, scope);
    root.querySelector("button")!.click();
  });
  expect(await page.evaluate(() => window.clipboardFixture.writes)).toEqual(["Open shadow text", "Closed shadow text"]);
});

test("checks the trigger again before a queued live announcement is delivered", async ({ page }) => {
  await page.clock.install();
  await page.evaluate(async () => {
    const { mount, scope } = window.clipboardFixture;
    const trigger = document.querySelector("button")!;
    trigger.removeAttribute("data-copy-status");
    mount(document, scope);
    trigger.click();
    await Promise.resolve();
    trigger.remove();
  });
  await page.clock.runFor(120);
  await expect(page.locator("body > [aria-live]")).toBeEmpty();
});
