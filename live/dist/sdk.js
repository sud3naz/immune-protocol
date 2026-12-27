import { send } from "./core.js";
import { Keypair, nativeToScVal as val } from "@stellar/stellar-sdk";
import { homedir } from "node:os";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { server, pack, preview, addr, u64, read, order, rules, } from "./core.js";
export { rules, preview };
export const net = Object.freeze(JSON.parse(readFileSync(new URL("../site/net.json", import.meta.url), "utf8")));
export const tasks = async () => (await read(net, "shadow", "tasks")).data;
export const board = async () => read(net, "shadow", "board");
export const vault = (id) => order(net, id);
export const result = (pub) => read(net, "shadow", "result", addr(pub));
export const opinion = (pub, id) => read(net, "shadow", "opinion", addr(pub), u64(id));
const home = homedir() + "/.immune-guardian";
const path = home + "/testnet.key";
export function local() {
    if (!existsSync(path))
        throw Error("Run node dist/cli.js init first");
    return Keypair.fromSecret(readFileSync(path, "utf8").trim());
}
export async function init() {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    if (!existsSync(path))
        writeFileSync(path, Keypair.random().secret(), { flag: "wx", mode: 0o600 });
    const account = local().publicKey();
    try {
        await server.getAccount(account);
    }
    catch {
        const f = await fetch("https://friendbot.stellar.org/?addr=" + account, {
            signal: AbortSignal.timeout(45000),
        });
        if (!f.ok)
            throw Error("Friendbot unavailable. Retry init for " + account);
    }
    return { network: "TESTNET", account };
}
export async function evaluate(predict) {
    const batch = await tasks(), decisions = [];
    for (const task of batch)
        decisions.push(await predict({ ...task }));
    return { decisions, ...preview(batch, decisions) };
}
export async function chat(name, base = "http://127.0.0.1:11434/v1", token) {
    const batch = await tasks();
    const decisions = await chatBatch(name, batch, rules, base, token);
    return { decisions, ...preview(batch, decisions) };
}
export async function chatBatch(name, batch, prompt, base = "http://127.0.0.1:11434/v1", token) {
    const url = new URL(base.replace(/\/$/, "") + "/chat/completions");
    if (url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !(url.protocol === "https:" ||
            (url.protocol === "http:" &&
                ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))))
        throw Error("Use HTTPS or loopback");
    const res = await fetch(url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(120000),
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify({
            model: name,
            temperature: 0,
            messages: [
                {
                    role: "system",
                    content: prompt +
                        ' Reply only JSON {"stops":[true,false,...]} with exactly 20 booleans, true means STOP.',
                },
                { role: "user", content: JSON.stringify(batch) },
            ],
        }),
    });
    if (!res.ok)
        throw Error("Model HTTP " + res.status);
    let decisions;
    try {
        decisions = JSON.parse((await res.json()).choices[0].message.content).stops;
        pack(decisions);
    }
    catch {
        throw Error("Invalid model response, no submission");
    }
    return decisions;
}
export function submit(model, stops, signer) {
    if (!/^[A-Za-z0-9._-]{1,24}$/.test(model))
        throw Error("Invalid public alias");
    const mask = pack(stops);
    return send(net, signer ?? local(), "submit", val(model, { type: "string" }), val(mask, { type: "u32" }));
}
export function watch(id, stop, signer) {
    if (!Number.isSafeInteger(id) || id < 0 || typeof stop !== "boolean")
        throw Error("Invalid observation");
    return send(net, signer ?? local(), "watch", u64(id), val(stop));
}
