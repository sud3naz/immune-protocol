// Verify only. A reviewed list must be supplied independently of discovery.
import { InferenceClient } from "@nearai/inference-sdk/node";
import { provider, sha, strictPolicy } from "./engine.mjs";
const policy = strictPolicy();
const client = new InferenceClient(policy);
const a = await client.verify(provider, { forceRefresh: true });
if (a.gateway.tlsBinding.kind !== "attested" || !a.models.length)
  throw Error("Missing evidence");
for (const m of a.models) {
  policy.deploymentPolicy({ model: provider, deployment: m.deployment });
  if (m.gpuEvidence !== "verified" || m.tcbStatus !== "UpToDate")
    throw Error("Incomplete evidence");
}
console.log(
  JSON.stringify({
    verifiedAt: a.verifiedAt,
    provider,
    models: a.models.length,
    measurements: a.models.map((m) => sha(m.deployment.appCompose)),
    inference: false,
  }),
);
