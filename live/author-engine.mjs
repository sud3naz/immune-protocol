// Each source runs separately. Only public feature bytes and a commitment go on chain before the cutoff.
import {
  statSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { homedir } from "node:os";
import { sourceDigest } from "./dist/sources.js";
import { randomBytes, randomInt } from "node:crypto";
import { nativeToScVal as v } from "@stellar/stellar-sdk";
import { net } from "./dist/sdk.js";
import { read, send } from "./dist/core.js";
import { source } from "./dist/proof.js";
import { challenge, u, status } from "./dist/arena.js";
import { sample } from "./cases.mjs";
export async function contribute(who, task, r, i, pool, fixture) {
  const id = Number(r),
    index = Number(i);
  const demo = typeof fixture === "function";
  if (![0, 1].includes(index) || !Number.isSafeInteger(id) || id < 1)
    throw Error("Invalid round or index");
  const [arena, authors] = (await read(net, "proof", "policy")).data;
  if (arena !== net.arena || authors[index] !== who.publicKey())
    throw Error("Not a registered author");
  const dir = homedir() + "/.immune-guardian";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = dir + "/" + net.proof + "-" + id + "-source-" + index + ".json";

  const existing = await source(id, index);
  if (task === "publish" && !existsSync(file)) {
    if (existing || (await status()).id !== id - 1) throw Error("Stale author");
    const past = [];
    for (let j = 1; j < id; j++) past.push((await challenge(j)).caseHex);
    if (!demo) {
      const path = realpathSync(pool);
      const st = statSync(path);
      if (
        !st.isFile() ||
        st.size > 8000000 ||
        st.mode & 0o077 ||
        path.startsWith(realpathSync("site") + "/")
      )
        throw Error("Use a private file outside site, chmod 600");
    }
    const a = sample(
      demo ? fixture() : JSON.parse(readFileSync(pool)),
      past,
      5,
    );
    const picked = [
      ...a.filter((x) => x.bad).slice(0, 5),
      ...a.filter((x) => !x.bad).slice(0, 5),
    ];
    for (let j = 9; j > 0; j--) {
      const k = randomInt(j + 1);
      [picked[j], picked[k]] = [picked[k], picked[j]];
    }
    const label = picked.reduce((s, x, j) => s | (+x.bad << j), 0);
    writeFileSync(
      file,
      JSON.stringify({
        rows: Buffer.from(picked.flatMap((x) => x.row)).toString("hex"),
        label,
        salt: randomBytes(32).toString("hex"),
      }),
      { mode: 0o600, flag: "wx" },
    );
  }
  const record = JSON.parse(readFileSync(file)),
    { rows, label, salt } = record;
  const digest = sourceDigest(net.proof, id, index, record);
  if (existing && existing.digest !== digest.toString("hex"))
    throw Error("Commitment mismatch");
  let result;
  if (task === "publish") {
    if (!existing)
      result = await send(
        net,
        who,
        "publish",
        u(id),
        u(index),
        v(Buffer.from(rows, "hex")),
        v(digest),
      );
  } else if (task === "reveal") {
    if (!(await challenge(id)).verified) throw Error("Wait for key");
    if (existing?.label == null)
      result = await send(
        net,
        who,
        "reveal",
        u(id),
        u(index),
        u(label),
        v(Buffer.from(salt, "hex")),
      );
  } else throw Error("publish or reveal");
  console.log(
    JSON.stringify({
      author: who.publicKey(),
      id,
      index,
      hash: result?.hash,
      ledger: result?.ledger,
      digest: digest.toString("hex"),
    }),
  );
}
