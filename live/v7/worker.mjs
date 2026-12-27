// Standalone process. Its only inputs are a local key file, deployment, order and seat numbers.
import fs from "node:fs";
import { Keypair, nativeToScVal as v } from "@stellar/stellar-sdk";
import { net } from "../dist/sdk.js";
import { load7, u } from "../dist/seven.js";
import { server, u64 } from "../dist/core.js";
import { hex } from "../dist/replay.js";
import { runner, sha, profile } from "./engine.mjs";
const [task, path, num, ...ids] = process.argv.slice(2);
if (task === "init") {
  const key = Keypair.random();
  fs.writeFileSync(path, key.secret(), { mode: 0o600, flag: "wx" });
  console.log(key.publicKey());
} else if (task === "attest") {
  const stat = fs.lstatSync(path);
  if (!stat.isFile() || stat.mode & 0o077)
    throw Error("Use a private witness key file");
  const key = Keypair.fromSecret(fs.readFileSync(path, "utf8").trim());
  const conf = JSON.parse(
    fs.readFileSync(new URL("../site/seven.json", import.meta.url)),
  );
  const index = conf.witnesses.indexOf(key.publicKey());
  if (index < 0 || profile(conf.tee) !== conf.engine || !ids.length)
    throw Error("Unpinned signer or engine");
  const id = Number(num);
  const x = await load7(net, conf, id);
  const model = await runner(conf.tee);
  try {
    for (const value of ids) {
      const seat = Number(value);
      if (
        !Number.isInteger(seat) ||
        seat < 0 ||
        seat > 4 ||
        (x.o.stop | x.o.clear) & (1 << seat)
      )
        throw Error("Bad seat");
      const info = await x.seatInfo(seat);
      if (info.revoked) throw Error("Inactive");
      const nonce = sha((await info.subject(false)) + ":" + index);
      const lock = path + "." + conf.vault + "." + id + "." + seat + ".json";
      if (fs.existsSync(lock)) {
        console.log(fs.readFileSync(lock, "utf8"));
        continue;
      }
      const run = await model.run(x.memo, nonce);
      const stop = x.o.amount > 500000n || run.output === "STOP";
      const subject = await info.subject(stop);
      const serverSubject = await x.query("subject", u64(id), u(seat), v(stop));
      if (hex(serverSubject) !== subject) throw Error("XDR disagreement");
      const latest = await server.getLatestLedger();
      if (BigInt(latest.closeTime) >= x.o.ready) throw Error("Voting closed");
      const record = {
        subject,
        index,
        engine: conf.engine,
        stop,
        ledger: latest.sequence,
        run,
      };
      const signature = Buffer.from(
        key.sign(Buffer.from(subject + sha(JSON.stringify(record)), "hex")),
      ).toString("hex");
      const json = JSON.stringify({ index, record, signature, seat });
      fs.writeFileSync(lock, json, { flag: "wx", mode: 0o600 });
      console.log(json);
    }
  } finally {
    await model.dispose();
  }
} else throw Error("init KEYFILE | attest KEYFILE ORDER SEAT ...");
