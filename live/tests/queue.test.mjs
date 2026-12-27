import test from "node:test";
import assert from "node:assert/strict";
import { preflightRead } from "../dist/core.js";
test("Saturated preflight retries a read, preserving permanent errors and a four-read bound", async () => {
  let attempts = 0,
    active = 0,
    peak = 0;
  assert.equal(
    await preflightRead(async () => {
      if (++attempts === 1) throw { code: -32004 };
      return 7;
    }),
    7,
  );
  assert.equal(attempts, 2);
  attempts = 0;
  await assert.rejects(
    preflightRead(async () => {
      attempts++;
      throw Error("Contract rejected");
    }),
    /Contract rejected/,
  );
  assert.equal(attempts, 1);
  await Promise.all(
    Array.from({ length: 20 }, () =>
      preflightRead(async () => {
        peak = Math.max(peak, ++active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
      }),
    ),
  );
  assert.equal(peak, 4);
});
