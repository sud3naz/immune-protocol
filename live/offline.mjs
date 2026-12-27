// Verify archived Testnet envelopes without using RPC or accessing a key file.
// Recorded result XDR and ledger metadata remain observations of the RPC.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  Networks,
  Keypair,
  TransactionBuilder,
  Address,
  xdr,
  scValToNative,
} from "@stellar/stellar-sdk";
import { sourceDigest } from "./dist/sources.js";
import { commitment } from "./dist/arena.js";
import { hex, digest, replay } from "./dist/replay.js";
import { pathToFileURL } from "node:url";
export function verifyEnvelope(hash, raw) {
  const tx = TransactionBuilder.fromXDR(raw, Networks.TESTNET);
  assert.equal(hex(tx.hash()), hash, "Envelope hash mismatch");
  assert.equal(tx.signatures.length, 1);
  assert.ok(
    Keypair.fromPublicKey(tx.source).verify(
      tx.hash(),
      tx.signatures[0].signature,
    ),
    "Bad fee-source signature",
  );
  assert.equal(tx.operations.length, 1);
  return tx;
}
export async function offline(data, net) {
  assert.ok(data.network === "Testnet" && data.synthetic === true);
  const used = new Set(),
    args = new Map();
  for (const [k, v] of Object.entries(data.checks)) {
    const tx = verifyEnvelope(v.hash, v.envelope);
    assert.ok(!used.has(v.hash), k);
    used.add(v.hash);
    const op = tx.operations[0],
      fn = op.func.invokeContract;
    args.set(
      k,
      fn.args.map((x) => scValToNative(x)),
    );
    assert.equal(tx.source, v.source);
    assert.equal(fn.functionName.toString(), v.method);
    assert.equal(
      Address.fromScAddress(fn.contractAddress).toString(),
      net[v.target],
    );
    assert.equal(
      xdr.TransactionResult.fromXdr(v.result, "base64").result.type,
      "txSuccess",
    );
  }
  const { checks, weights, rounds } = data;
  const w = Uint8Array.from(weights);
  assert.equal(
    await digest(new TextEncoder().encode("IMMUNE-LINEAR-1"), w),
    data.model,
  );
  assert.deepEqual(
    rounds.map((x) => x.id),
    [3, 4],
  );
  assert.equal(args.get("bind")[0], 3);
  assert.equal(args.get("bind")[1], data.who);
  assert.equal(hex(args.get("bind")[2]), hex(w));
  assert.deepEqual(args.get("cert"), [3, data.who]);
  assert.equal(checks.bind.source, data.who);
  const sources = [checks.publish30.source, checks.publish31.source];
  assert.equal(new Set([...sources, data.who]).size, 3);
  const seen = new Set();
  for (const r of rounds) {
    const row = Buffer.from(r.rows, "hex");
    const mask = replay(weights, row).reduce(
      (m, x, i) => m | (+x.stop << i),
      0,
    );
    assert.equal(mask, r.mask);
    assert.equal(mask, r.truth);
    const id = r.id;
    for (let i = 0; i < row.length; i += 6) seen.add(hex(row.slice(i, i + 6)));
    const start = args.get("start" + id);
    const key = args.get("key" + id);
    const seal = args.get("seal" + id);
    const open = args.get("open" + id);
    assert.equal(start[0], id);
    assert.equal(hex(start[1]), r.rows);
    assert.deepEqual(key.slice(0, 2), [id, r.truth]);
    assert.equal(hex(commitment(id, row, r.truth, key[2])), hex(start[2]));
    assert.deepEqual(open.slice(0, 3), [data.who, id, mask]);
    assert.deepEqual(seal.slice(0, 2), [data.who, id]);
    assert.equal(hex(seal[2]), data.model);
    assert.equal(
      hex(commitment(id, row, mask, open[3], data.who, seal[2])),
      hex(seal[3]),
    );
    for (const j of [0, 1]) {
      const slot = "publish" + id + j;
      assert.equal(checks[slot].method, "publish");
      assert.equal(checks[slot].source, sources[j]);
      const p = args.get(slot),
        o = args.get("reveal" + id + j);
      assert.deepEqual(p.slice(0, 2), [id, j]);
      assert.deepEqual(o.slice(0, 3), [id, j, (r.truth >>> (10 * j)) & 1023]);
      assert.equal(hex(p[2]), hex(row.subarray(j * 60, j * 60 + 60)));
      assert.equal(
        hex(p[3]),
        hex(
          sourceDigest(net.proof, id, j, {
            rows: hex(p[2]),
            label: o[2],
            salt: hex(o[3]),
          }),
        ),
      );
    }
  }
  assert.equal(seen.size, 40);
  const hashJSON = (x) => digest(new TextEncoder().encode(JSON.stringify(x)));
  const { evidence: vote } = data.ballot;
  assert.equal(await hashJSON(vote), hex(args.get("linearVote")[2]));
  assert.deepEqual(args.get("linearVote").slice(0, 2), [4n, 2]);
  assert.equal(args.get("linearOrder")[1], BigInt(vote.signal.amount) * 10000n);
  assert.equal(vote.who, data.who);
  assert.equal(vote.model, data.model);
  assert.equal(data.cases.length, 2);
  for (const [i, c] of data.cases.entries()) {
    const tag = i === 0 ? "p5" : "p6",
      { audit, notes } = data.snapshots[i];
    const id = BigInt(i + 2);
    assert.equal(c.id, i + 2);
    assert.equal(c.matched, i === 1);
    assert.equal(c.matched, audit.matched);
    assert.equal(c.pool, net.arenaRewards);
    assert.equal(c.vault, net.arena);
    assert.equal(audit.snap.order, c.id);
    assert.equal(String(audit.snap.amount), c.amount);
    assert.deepEqual(args.get(tag + "order"), [
      audit.snap.to,
      BigInt(c.amount),
    ]);
    assert.deepEqual(args.get(tag + "settle"), [id]);
    for (const [j, seat] of [0, 2, 3].entries()) {
      const flag = args.get(tag + "flag" + seat);
      assert.deepEqual(flag.slice(0, 2), [id, seat]);
      assert.equal(hex(flag[2]), await hashJSON(notes[j]));
      assert.equal(hex(flag[2]), audit.snap.notes[j]);
      assert.equal(notes[j].who, checks[tag + "flag" + seat].approvals[0]);
    }
    for (const j of [0, 1]) {
      const a = args.get(tag + "attest" + j);
      assert.deepEqual(a.slice(0, 2), [id, j]);
      assert.deepEqual(args.get(tag + "commit" + j).slice(0, 2), [id, j]);
      assert.equal(
        hex(a[2].trace),
        await hashJSON({ snap: audit.snap, trace: audit.traces[j] }),
      );
      assert.equal(hex(a[2].trace), c.reports[j].trace);
      assert.equal(hex(a[2].replay.snapshot), await hashJSON(audit.snap));
      assert.equal(String(a[2].replay.reference_out), c.reports[j].reference);
      assert.equal(String(a[2].replay.held_out), c.reports[j].held);
      assert.equal(a[2].replay.prior_checks, c.matched);
    }
    if (i === 1 && checks.p6judge2) {
      const evidence = await hashJSON(audit);
      assert.equal(evidence, c.evidence);
      assert.equal(hex(args.get("p6grade")[2]), evidence);
      const submitted = args.get("p6submit");
      assert.equal(submitted[0], id);
      const f = submitted[3];
      assert.equal(hex(f.evidence), evidence);
      assert.equal(f.credited, 13);
      assert.equal(
        f.replay - f.legitimate - f.offset - f.residual,
        BigInt(c.loss),
      );
      for (let j = 0; j < 3; j++) {
        const judgment = args.get("p6judge" + j);
        assert.deepEqual(judgment.slice(0, 4), [id, j, f, true]);
        assert.equal(hex(judgment[4]), await hashJSON({ audit, demoJudge: j }));
      }
      if (c.status === "Notice") {
        assert.equal(BigInt(c.award), (BigInt(c.loss) * 3n) / 100n);
        assert.equal(c.shares.length, 3);
        for (const [k, share] of c.shares.entries()) {
          assert.equal(share.account, notes[k].who);
          assert.equal(BigInt(share.amount) * 3n, BigInt(c.award));
        }
      }
    }
  }
  assert.ok(used.size >= 39);
  if (checks.p6judge2 || data.cases[1].evidence) assert.ok(used.size >= 44);
  return used.size;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = (n) => JSON.parse(readFileSync("site/" + n + ".json"));
  console.log(
    "Checked fee-source signatures, archived transaction data and both exam results:",
    await offline(file("audit-v6"), file("net")),
  );
}
