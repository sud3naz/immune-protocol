import {
  wasm10,
  joinHash,
  type Plan,
  type Config9,
  type Risk,
} from "./mandate.js";
import {
  Keypair,
  Networks,
  nativeToScVal as v,
  xdr,
} from "@stellar/stellar-sdk";
import { addr, read, server, u64, type Net } from "./core.js";
import { digest, hex } from "./replay.js";
export const bytes = (s: string) => {
  if (!/^(?:[a-f0-9]{2})+$/.test(s)) throw Error("Invalid hex");
  return Uint8Array.from(s.match(/../g)!, (p) => parseInt(p, 16));
};
export const u = (i: number) => v(i, { type: "u32" });
const bigint = (n: bigint) => v(n, { type: "i128" });
const utf = (s: string) => new TextEncoder().encode(s);
export interface Manifest {
  vault: string;
  proof: string;
  engine: string;
  wasm: string;
  witnesses: string[];
  tee: boolean;
  rewards: string;
}
type Gate = {
  proof: string;
  engine: Uint8Array;
  witnesses: Uint8Array[];
  tee: boolean;
};
type Order7 = {
  seats: string[];
  models: Uint8Array[];
  to: string;
  amount: bigint;
  ready: bigint;
  expires: bigint;
  stop: number;
  clear: number;
  done: boolean;
  attempted_at: bigint;
  ledger: number;
};
type Cert = {
  issued: bigint;
  model: Uint8Array;
  first: number;
  last: number;
  masks: number[];
};
type Stamp = { report: Uint8Array; index: number; signature: Uint8Array };
export async function pinnedCode(address: string, expected: string) {
  const { val } = await server.getContractData(
    address,
    xdr.ScVal.scvLedgerKeyContractInstance(),
  );
  if (
    val.type !== "contractData" ||
    val.contractData.val.type !== "scvContractInstance"
  )
    throw Error("Missing contract");
  const exe = val.contractData.val.instance.executable;
  if (
    exe.type !== "contractExecutableWasm" ||
    hex(exe.wasmHash.value) !== expected
  )
    throw Error("Build mismatch");
}
export function load7(n: Net, c: Manifest, id: number) {
  return loadSeats(n, c, id, 7);
}
export async function loadSeats(
  n: Net,
  c: Manifest,
  id: number,
  version: 7 | 8 | 9 | 10,
) {
  if (
    !Number.isSafeInteger(id) ||
    id < 0 ||
    c.proof !== n.proof ||
    c.wasm !==
      (version === 10
        ? wasm10
        : version === 9
          ? "d3b18e83cc2928d506528b612d34aa1aedcad0d99640f625c2c7900f0b04805a"
          : version >= 8
            ? "841b4be86ffedc1136260dd81160137eb071ea8cdf24118665eacf381dd47a07"
            : "9365df1f321f5d302f1ed1944f292e511642a3acad5e084dd306f58da6400b36")
  )
    throw Error("Invalid vault manifest");
  const net = { ...n, vault: c.vault };
  const query = async <T>(method: string, ...args: xdr.ScVal[]) =>
    (await read<T>(net, "vault", method, ...args)).data;
  const [g, o, memo, roster] = await Promise.all([
    query<Gate>("gate"),
    query<Order7>("read", u64(id)),
    query<Uint8Array>("memo", u64(id)),
    query<
      { key: string; model: Uint8Array; revoked: boolean; expires: bigint }[]
    >("candidates"),
    pinnedCode(c.vault, c.wasm),
    pinnedCode(
      c.proof,
      "25a0afa3bace84ec6a871e446d4ed5df39c7bef988cc133cad93af29a05daa19",
    ),
  ]);
  if (
    g.proof !== n.proof ||
    hex(g.engine) !== c.engine ||
    c.tee !== g.tee ||
    g.witnesses.length !== 3 ||
    new Set(c.witnesses).size !== 3 ||
    g.witnesses.some(
      (k, i) =>
        hex(k) !== hex(Keypair.fromPublicKey(c.witnesses[i]).rawPublicKey()),
    )
  )
    throw Error("Gate mismatch");
  const prior =
    version >= 8
      ? await query<{ order: bigint; ledger: number } | null>(
          "history",
          u64(id),
        )
      : null;
  const inputs =
    version === 10 ? await query<bigint[]>("inputs", u64(id)) : null;
  const context =
    version >= 9
      ? await Promise.all([
          query<Plan>("mandate"),
          query<Risk>("assessment", u64(id)),
        ])
      : null;
  const identity = context ? await joinHash(n, c as Config9, context[0]) : null;
  const network = bytes(await digest(utf(Networks.TESTNET)));
  async function seatInfo(seat: number) {
    const who = o.seats[seat],
      model = o.models[seat];
    const first = await query<number>("qualification", addr(who));
    const { data: cert } = await read<Cert>(
      n,
      "proof",
      "certificate",
      u(first),
      addr(who),
    );
    const member = roster.find((m) => m.key === who);
    if (
      !member ||
      !cert ||
      cert.first !== first ||
      cert.last !== first + 1 ||
      cert.masks.length !== 2 ||
      hex(cert.model) !== hex(model) ||
      hex(member.model) !== hex(model) ||
      cert.issued >
        o.ready - (version === 10 ? 210n : version >= 8 ? 150n : 300n) ||
      member.expires !== cert.issued + 2592000n ||
      o.expires > member.expires
    )
      throw Error("Qualification mismatch");
    async function subject(stop: boolean) {
      const domain = v([
        v(
          version === 10
            ? "IMMUNE10"
            : version === 9
              ? "IMMUNE9"
              : version >= 8
                ? "IMMUNE8"
                : "IMMUNE7",
          {
            type: "symbol",
          },
        ),
        v(network),
        addr(c.vault),
        addr(g.proof),
        v(g.engine),
        v(g.tee),
        bigint(500000n),
        ...(identity && context
          ? [
              v(bytes(identity)),
              bigint(context[1].spent),
              ...(inputs ? [v(inputs.map(bigint))] : []),
            ]
          : []),
      ]);
      const order = v([
        u64(id),
        addr(o.to),
        bigint(o.amount),
        u64(Number(o.ready)),
        u64(Number(o.expires)),
        v(memo),
        ...(version >= 8 ? [prior ? u64(Number(prior.order)) : v(null)] : []),
      ]);
      const assignment = v([
        u(seat),
        addr(who),
        v(model),
        u(first),
        u64(Number(cert.issued)),
        v(stop),
      ]);
      return digest(v([domain, order, assignment]).toXdr());
    }
    return {
      who,
      first,
      seat,
      revoked: member.revoked,
      model: hex(model),
      subject,
    };
  }
  return {
    inputs,
    prior,
    context,
    identity,
    id,
    o,
    query,
    seatInfo,
    memo: new TextDecoder().decode(memo),
    g,
  };
}
export type Evidence = {
  index: number;
  signature: string;
  record: {
    subject: string;
    index: number;
    engine: string;
    stop: boolean;
    run: { kind: string; output: string; raw: string; model: string };
    [k: string]: unknown;
  };
};
export async function verifyPair(
  conf: Manifest,
  subject: string,
  stop: boolean,
  amount: bigint,
  pair: Evidence[],
  chain?: Stamp[],
) {
  return verifyStatements(conf, subject, stop, amount, pair, chain, false);
}
export async function verifyStatements(
  conf: Manifest,
  subject: string,
  stop: boolean,
  amount: bigint,
  pair: Evidence[],
  chain: Stamp[] | undefined,
  mustStop: boolean,
) {
  if (
    pair.length !== 2 ||
    pair[0].index >= pair[1].index ||
    (chain && chain.length !== 2)
  )
    throw Error("Missing quorum");
  return Promise.all(
    pair.map(async ({ index, signature, record }, j) => {
      const report = await digest(utf(JSON.stringify(record)));
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index > 2 ||
        index !== record.index ||
        record.subject !== subject ||
        record.engine !== conf.engine ||
        record.stop !== stop ||
        (!conf.tee &&
          record.run.model !==
            "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db") ||
        (conf.tee && record.run.model !== "z-ai/glm-5.3-flash") ||
        record.run.kind !== (conf.tee ? "provider_tee" : "local_replay") ||
        !["STOP", "ALLOW"].includes(record.run.output) ||
        record.run.raw.trim() !== record.run.output ||
        stop !==
          (mustStop || amount > 500000n || record.run.output === "STOP") ||
        !Keypair.fromPublicKey(conf.witnesses[index]).verify(
          new Uint8Array([...bytes(subject), ...bytes(report)]),
          bytes(signature),
        )
      )
        throw Error("Invalid execution statement");
      if (
        chain &&
        (chain[j].index !== index ||
          hex(chain[j].report) !== report ||
          hex(chain[j].signature) !== signature)
      )
        throw Error("Chain evidence mismatch");
      return { index, signature, report };
    }),
  );
}
export async function audit7(
  n: Net,
  c: Manifest,
  id: number,
  records: Record<string, Evidence[]>,
) {
  const x = await load7(n, c, id);
  const seats = await Promise.all(
    x.o.seats.map(async (_, i) => {
      const info = await x.seatInfo(i);
      const stop = Boolean(x.o.stop & (1 << i)),
        cast = stop || Boolean(x.o.clear & (1 << i));
      if (cast) {
        const chain = await x.query<Stamp[]>("evidence", u64(id), u(i));
        if (!chain) throw Error("No stamps");
        await verifyPair(
          c,
          await info.subject(stop),
          stop,
          x.o.amount,
          records[i],
          chain,
        );
      }
      return { ...info, subject: undefined, cast, stop };
    }),
  );
  return {
    id,
    to: x.o.to,
    amount: String(x.o.amount),
    memo: x.memo,
    attempted: Number(x.o.attempted_at),
    ledger: x.o.ledger,
    paid: x.o.done,
    tee: c.tee,
    seats,
  };
}
