import { rewardAction } from "./settlement.js";
import { verifyBytecode, verifyExams, hex } from "./replay.js";
import * as proof from "./proof.js";
import { premium } from "./rewards.js";
import { consent } from "./admission.js";
import * as arena from "./arena.js";
import * as s from "./sdk.js";
import { readFileSync } from "node:fs";
async function run() {
    const [action, a, b] = process.argv.slice(2);
    switch (action) {
        case "dispute":
        case "close":
        case "collect": {
            if (process.argv.at(-1) !== "--confirm" ||
                process.argv.length !== (action === "close" ? 5 : 6))
                throw Error("Inspect premium first. Explicit --confirm required.");
            return rewardAction(Number(a), action, action === "close" ? undefined : b);
        }
        case "builds":
            return verifyBytecode(s.net);
        case "verify": {
            const result = await verifyExams(s.net, Number(a), b);
            return {
                ...result,
                rounds: result.rounds.map((r) => ({ ...r, rows: hex(r.rows) })),
            };
        }
        case "premium":
            return premium(s.net, Number(a));
        case "certificate":
            return proof.certificate(Number(a), b);
        case "weights":
            return proof.pinned(Number(a), b);
        case "source":
            return proof.source(Number(a), Number(b));
        case "bind":
            return proof.bind(Number(a), JSON.parse(readFileSync(0, "utf8")));
        case "run-pinned":
            return proof.runPinned(Number(a), Number(b));
        case "certify":
            return proof.certify(Number(a));
        case "review-limit":
            return proof.reviewLimit(Number(a), Number(b), process.argv[5] === "--confirm");
        case "consent":
            if (a !== "--confirm")
                throw Error("Review request first. Use consent --confirm");
            return consent(JSON.parse(readFileSync(0, "utf8")));
        case "arena":
            return arena.status();
        case "challenge":
            return arena.challenge(a ? Number(a) : undefined);
        case "seal":
            return arena.seal(Number(a), b, JSON.parse(readFileSync(0, "utf8")));
        case "unseal":
            return arena.unseal(Number(a));
        case "ticket":
            return arena.ticket(Number(a), b);
        case "guardian":
            return arena.identity(a);
        case "arena-chat":
            return arena.chatDecisions(Number(a), b);
        case "init":
            return s.init();
        case "tasks":
            return s.tasks();
        case "board":
            return s.board();
        case "vault":
            return s.vault(a === undefined ? undefined : Number(a));
        case "result":
            return s.result(a);
        case "opinion":
            return s.opinion(a, Number(b));
        case "chat":
            return s.chat(a, process.env.IMMUNE_BASE_URL, process.env.IMMUNE_MODEL_TOKEN);
        case "preview":
            return s.preview(await s.tasks(), JSON.parse(readFileSync(0, "utf8")));
        case "submit":
            return s.submit(a, JSON.parse(readFileSync(0, "utf8")));
        case "watch":
            if (["stop", "allow"].includes(b))
                return s.watch(Number(a), b === "stop");
    }
    throw Error("Usage: premium order | certificate first account | weights first account | source round index | bind first | run-pinned first round | certify first | review-limit first order [--confirm] | arena | challenge [round] | arena-chat round model | seal round modelHash | unseal round | ticket round account | guardian account | consent --confirm | init | tasks | board | vault [id] | chat model | preview | submit alias | result address | watch id stop/allow | opinion address id");
}
run()
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
});
