import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { createPatience } from "../../tools/patience.ts";

test("the release tries again what npm may not be ready for, but never a failed assertion, and gives up in time", async () => {
  let tries = 0;
  const work = () => {
    if (++tries < 3) throw new Error("Command failed: npm install");
    return "done";
  };
  await expect(createPatience(1, 1)("Test install", work)).resolves.toBe("done");
  expect(tries).toBe(3);

  tries = 0;
  const wrong = () => {
    tries++;
    assert.equal("one", "other", "Different bytes.");
  };
  await expect(createPatience(1, 1)("Test install", wrong)).rejects.toThrow("Different bytes.");
  expect(tries).toBe(1);

  await expect(createPatience(0, 1)("Test install", () => Promise.reject(new Error("Not there.")))).rejects.toThrow(
    "Not there.",
  );
});
