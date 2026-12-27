// Read public verification reports only, no credentials or inference charges.
import { InferenceClient } from "@nearai/inference-sdk/node";
import { provider, sha } from "./engine.mjs";
const client = new InferenceClient({ e2ee: true });
const a = await client.verify(provider, { forceRefresh: true });
if (a.gateway.tlsBinding.kind !== "attested" || !a.models.length)
  throw Error("Missing evidence");
const describe = (x) => ({
  compose: sha(x.deployment.appCompose),
  tcb: x.tcbStatus,
  provenance: x.deploymentProvenance,
  gpu: x.gpuEvidence,
});
console.log(
  JSON.stringify(
    {
      verifiedAt: new Date(a.verifiedAt).toISOString(),
      provider,
      tls: a.gateway.tlsBinding.kind,
      gateway: describe(a.gateway),
      models: a.models.map(describe),
      inference: false,
    },
    null,
    2,
  ),
);
