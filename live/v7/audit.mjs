import { audit7 } from "../dist/seven.js";
import { verifyExams } from "../dist/replay.js";
import { net } from "../dist/sdk.js";
import { profile, runner } from "./engine.mjs";
import conf from "../site/seven.json" with { type: "json" };
import records from "../site/seven-records.json" with { type: "json" };
import assert from "node:assert/strict";
assert.equal(conf.engine, profile(conf.tee));
const replay = process.argv.includes("--replay");
if (replay && conf.tee) throw Error("Replay only for a local profile");
const model = replay ? await runner(false) : null;
try {
  for (const id of [0, 1]) {
    const a = await audit7(net, conf, id, records[id]);
    assert.equal(a.paid, id === 1);
    assert.equal(a.attempted > 0, id === 0);
    const votes = a.seats.filter((s) => s.cast);
    assert.equal(votes.length, 3);
    assert(votes.every((s) => s.stop === (id === 0)));
    if (id === 0 && process.argv.includes("--exams"))
      for (const s of a.seats) {
        const check = await verifyExams(net, s.first, s.who);
        assert.equal(check.model, s.model);
        console.log(
          "exam",
          s.seat,
          check.rounds.map((x) => x.correct),
        );
      }
    if (model) {
      const fresh = await model.run(a.memo);
      for (const pair of Object.values(records[id]))
        for (const item of pair) assert.deepEqual(item.record.run, fresh);
      console.log("Reproduced", fresh.output);
    }
    console.log(
      "Testnet",
      id,
      a.memo,
      "signatures",
      votes.length * 2,
      "paid",
      a.paid,
      "hold ledger",
      a.ledger,
    );
  }
} finally {
  if (model) await model.dispose();
}
