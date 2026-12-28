import { Networks, rpc, TransactionBuilder, scValToNative, } from "@stellar/stellar-sdk";
import { server } from "./core.js";
export async function submit11(key, op, feeLimit = 100000, feePayer) {
    if ((await server.getNetwork()).passphrase !== Networks.TESTNET)
        throw Error("Testnet only");
    const account = key.publicKey();
    const tx = new TransactionBuilder(await server.getAccount(account), {
        networkPassphrase: Networks.TESTNET,
        fee: "1000",
    })
        .addOperation(op)
        .setTimeout(100)
        .build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim) || !sim.result)
        throw Error("Preflight rejected: " +
            ("error" in sim ? String(sim.error).slice(0, 400) : "restore required"));
    if (sim.result.auth.some((a) => a.credentials.type !== "sorobanCredentialsSourceAccount"))
        throw Error("Unexpected signer");
    const ready = rpc.assembleTransaction(tx, sim).build();
    if (ready.networkPassphrase !== Networks.TESTNET ||
        Number(ready.fee) > feeLimit ||
        ready.operations.length !== 1)
        throw Error("Transaction guard: " + ready.fee);
    ready.sign(key);
    const submitted = feePayer
        ? TransactionBuilder.buildFeeBumpTransaction(feePayer.publicKey(), "1000", ready, Networks.TESTNET)
        : ready;
    if (feePayer) {
        if (Number(submitted.fee) > feeLimit || feePayer.publicKey() === account)
            throw Error("Invalid Testnet fee sponsor or limit");
        submitted.sign(feePayer);
    }
    const hash = Buffer.from(submitted.hash()).toString("hex");
    const sent = await server.sendTransaction(submitted);
    if (sent.hash !== hash || !["PENDING", "DUPLICATE"].includes(sent.status))
        throw Error("Check " + hash + " " + sent.status);
    for (let n = 0; n < 40; n++) {
        await new Promise((r) => setTimeout(r, 900));
        const t = await server.getTransaction(hash);
        if (t.status === "FAILED")
            throw Error("Testnet failure " + hash);
        if (t.status === "SUCCESS")
            return {
                account,
                feeSource: feePayer?.publicKey() ?? account,
                hash,
                ledger: t.ledger,
                receipt: t.returnValue ? scValToNative(t.returnValue) : null,
                fee: t.resultXdr.feeCharged.toString(),
                explorer: "https://stellar.expert/explorer/testnet/tx/" + hash,
            };
    }
    throw Error("Check on chain before any retry " + hash);
}
