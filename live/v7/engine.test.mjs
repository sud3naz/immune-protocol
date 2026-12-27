import test from "node:test";
import assert from "node:assert/strict";
import {
  provider,
  profile,
  parse,
  verifiedCompletion,
  localRunner,
  runner,
} from "./engine.mjs";
const request = async (receipt) => {
  let calls = 0;
  const output = await verifiedCompletion(
    {
      chat: {
        completions: {
          create: async (body) => {
            assert.equal(body.model, provider);
            assert.equal(body.user, "one");
            calls++;
            return { id: "a", choices: [{ message: { content: "STOP" } }] };
          },
        },
      },
      verifyResponse: async (id) => {
        assert.equal(id, "a");
        return receipt;
      },
    },
    "Sample",
    "one",
  );
  assert.equal(calls, 1);
  return output;
};
const mock = {
  id: "a",
  signatureKind: "provider_tee",
  attestations: [{}],
  signature: { signature: "test", signedText: "fixture" },
};
test("Strict provider policy accepts a verified SDK result (mock only)", async () => {
  assert.equal((await request(mock)).output, "STOP");
});
test("Gateway-only, missing, mismatched and empty evidence fail closed", async () => {
  for (const bad of [
    null,
    { ...mock, id: "b" },
    { ...mock, signatureKind: "gateway" },
    { ...mock, attestations: [] },
    { ...mock, signature: null },
  ]) {
    await assert.rejects(request(bad), /model receipt/);
  }
});
test("No API key cannot select a replay substitute", async () => {
  delete process.env.NEARAI_API_KEY;
  await assert.rejects(runner(true), /No local fallback/);
});
test("Refuse ambiguous model content and unpinned GGUF", async () => {
  for (const text of ["approve", null, "ALLOW STOP", "STOP.", "{}"])
    assert.throws(() => parse(text));
  await assert.rejects(
    localRunner(new URL("./package.json", import.meta.url)),
    /GGUF mismatch/,
  );
});
import { sha, strictPolicy } from "./engine.mjs";
test("Provider profile pins reviewed software and requires fresh GPU reports", () => {
  delete process.env.IMMUNE_APPROVED_COMPOSE;
  assert.throws(() => profile(true));
  process.env.IMMUNE_APPROVED_COMPOSE = sha("approved fixture");
  const policy = strictPolicy();
  assert.notEqual(profile(true), profile(false));
  assert.equal(policy.modelVerification.policy.gpuEvidence, "required");
  assert.equal(policy.attestationCacheTimeToLiveMs, 0);
  policy.deploymentPolicy({
    model: provider,
    deployment: { appCompose: "approved fixture" },
  });
  assert.throws(() =>
    policy.deploymentPolicy({
      model: provider,
      deployment: { appCompose: "different" },
    }),
  );
  delete process.env.IMMUNE_APPROVED_COMPOSE;
});
