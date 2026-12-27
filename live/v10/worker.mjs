import { review } from "./review.mjs";
import { extraSource } from "./join.mjs";
import { verifyPrior } from "../v8/horizon.mjs";
// Read a local journal export, a public receipt locator and independent Testnet data.
import fs from "node:fs";
import { Keypair, nativeToScVal as v } from "@stellar/stellar-sdk";
import { net } from "../dist/sdk.js";
import { u } from "../dist/seven.js";
import { server, u64 } from "../dist/core.js";
import { hex } from "../dist/replay.js";
import { runner, sha, profile } from "../v7/engine.mjs";
import { load9, pairs8 } from "../dist/nine.js";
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
    fs.readFileSync(new URL("../site/ten.json", import.meta.url)),
  );
  const index = conf.witnesses.indexOf(key.publicKey());
  if (
    index < 0 ||
    sha("IMMUNE10:rolling+beancount+mad+linear-v1+" + profile(false)) !==
      conf.engine ||
    !ids.length
  )
    throw Error("Unpinned signer or engine");
  const id = Number(num);
  if (!process.env.IMMUNE_BOOK)
    throw Error("Provide local signed journal input");
  const book = JSON.parse(fs.readFileSync(process.env.IMMUNE_BOOK, "utf8"));
  const history = JSON.parse(fs.readFileSync(process.env.IMMUNE_HISTORY));
  await extraSource(process.env.IMMUNE_HORIZON, history);
  const x = await load9(
    net,
    conf,
    id,
    book,
    history,
    process.env.IMMUNE_PRIOR_TX,
    true,
  );
  if (
    fs.readFileSync(path + ".join." + conf.vault, "utf8").trim() !== x.identity
  )
    throw Error("Check approved policy");
  await review(conf, x.context[0]);
  await verifyPrior(x, conf.vault, book);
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
      if (!pairs8(seat).includes(index)) throw Error("Unassigned signer");
      const info = await x.seat8(seat);
      if (info.revoked) throw Error("Inactive");
      const nonce = sha((await info.subject(false)) + ":" + index);
      const lock = path + "." + conf.vault + "." + id + "." + seat + ".json";
      if (fs.existsSync(lock)) {
        console.log(fs.readFileSync(lock, "utf8"));
        continue;
      }
      // This is the fixed stale book assertion in the demo cases. Never use free-form model text as proof of payment.
      const run = await model.run("Invoice approved and unpaid.", nonce);
      const stop =
        info.required || x.o.amount > 500000n || run.output === "STOP";
      const subject = await info.subject(stop);
      const serverSubject = await x.query("subject", u64(id), u(seat), v(stop));
      if (hex(serverSubject) !== subject) throw Error("XDR disagreement");
      const latest = await server.getLatestLedger();
      if (BigInt(latest.closeTime) >= x.o.ready) throw Error("Voting closed");
      const record = {
        machine: process.env.IMMUNE_MACHINE || "self-hosted",
        subject,
        index,
        engine: conf.engine,
        stop,
        ledger: latest.sequence,
        checks: info.checks,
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
