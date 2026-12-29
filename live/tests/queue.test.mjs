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

test("read timeouts and empty SDK responses retry, unrelated TypeErrors propagate", async () => {
  const empty = new TypeError("Cannot convert undefined or null to object");
  empty.stack += "\n    at postObject (file:///sdk/rpc/jsonrpc.js:12:7)";
  for (const error of [Object.assign(new Error("timeout"), { code: "ECONNABORTED" }), empty]) {
    let calls = 0;
    const value = await preflightRead(async () => {
      if (++calls === 1) throw error;
      return 42;
    });
    assert.equal(value, 42);
    assert.equal(calls, 2);
  }
  let calls = 0;
  await assert.rejects(preflightRead(async () => {
    calls++;
    throw new TypeError(empty.message);
  }), TypeError);
  assert.equal(calls, 1);
});
