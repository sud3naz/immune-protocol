# IMMUNE V13 · Judge briefing

[V13 guide](../../V13.md) · [Receipt index](TESTNET-EVIDENCE.md) · [Financial assumptions](FINANCIAL-VALUE.md) · [Model results](AI-BENCHMARK.md)

## 90-second demo

Use the [trial](../../live/site/trial13.json), receipt index and a terminal with dependencies installed. Label recorded footage **Stellar Testnet replay · synthetic invoices · one operator**. Show the 25-second vote and veto windows as time skips, and disclose that `playground.mjs:468` completes local 3B inference before calling `queue()` to open each 25-second voting window. A fresh deployment takes longer than this edit.

| Time | Show | Say |
|---|---|---|
| 0–9 s | Compare PAY-NOV-001 and HOST-NOV-003. Highlight November and the two descriptions. | “Would you pay this twice? Both requests have valid approvals and different invoice numbers.” |
| 9–19 s | Match the vault and upload digest. Open both local model records under `runs`. | “Qwen and Llama review the service period locally. A relayer submits both signatures. Soroban controls the funds.” |
| 19–30 s | Order 0, settlement and rolling memory. | “November pays 90,000 test stroops. The rolling median falls from 100,000 to 99,000.” |
| 30–41 s | Order 1, two ALLOWs beside state 7. | “Both models approve 124,500. The updated amount rule overrides them. Nothing moves to the supplier.” |
| 41–54 s | Order 2, risk allows, two cited STOPs, assessment and veto. | “This reworded November bill passes policy. Both cite the first payment. The owner vetoes the reward, freeing the prior without paying the bill.” |
| 54–64 s | Order 3's December message, same amount and state 1. | “A fresh month gets paid. These guardians did more than stop every request.” |
| 64–76 s | Order 4, prior 0, both claim receipts and screening credits. | “The second duplicate earns a single premium. Accounting sets the split. Both guardians also collect for correct reviews.” |
| 76–84 s | D and M2 confusion counts, then M4 and M5. | “In the broader synthetic test, matching plus advance checks added 30 detections and ten false holds. The chat models added none.” |
| 84–90 s | Run `node v13/audit.mjs --offline` from `live/`. Show 36 and +180,000. | “Two supplier payments. Every settlement has a receipt. Verify the archive yourself.” |

## Section 28 · Questions for the team

Each answer is written for roughly 20–30 seconds aloud.

### 1. What real problem does this solve?

A company can authorize two invoices for the same November hosting with different numbers and descriptions. The second can pass a reference check and stay within budget. IMMUNE gives reviewers time to compare the work against prior payments while the vault still controls the money.

### 2. Why do you need AI?

Amounts, budgets and exact references belong in arithmetic. The harder question is whether unstructured text hides a repeated obligation, a BEC detour or missing delivery proof. In our frozen 300-case test, our best policy (`M2`, mixing advance reconciliation with Nomic similarity) added 30 detections and 10 false holds—however, an independent post-hoc deterministic comparator (`D + advances + matching scope, period, and amount`) reproduced 300/300 of M2's decisions, so this frozen benchmark does not isolate incremental embedding lift. Only the exploratory evidence-first LLM follow-up (`ablation13.json`, Llama-3.2-3B 40/40 on BEC and missing-proof cases) moved beyond structured rules, and that still needs a fresh holdout.

### 3. Why use a blockchain?

A single company can screen invoices in its own database. The case for a shared ledger appears when the buyer, relayer and outside reviewers need one enforceable payment decision and an inspectable payout record. The vault holds the asset and executes the policy. Someone still has to verify the business facts.

### 4. Why Stellar?

Soroban verifies each Ed25519 signature inside a relayed bundle. The native Stellar Asset Contract lets the same invocation transfer XLM and update vendor history atomically. Judges can compare the transfer events, fees and contract state from one transaction. The relayer actually pays for that work.

### 5. Why shouldn’t a company just use its own model?

It should start there. Our strongest single specialist policy beat the full committee on modeled buyer value. An outside reviewer has to earn a seat by catching different losses, reducing review time or providing useful separation of duties. We haven't shown that every buyer needs external guardians.

### 6. How do you know guardians are independent?

We don't. The trial used two keys and two model families under one operator. The contract can check registered keys and claimed family diversity. It cannot tell who controls those machines. A pilot needs separate operators, conflict checks and monitoring for correlated decisions before relying on independence.

### 7. What if the models are wrong?

The amount spike shows both models approving a payment the contract held. But a policy-compliant error can still be paid if enough guardians approve. Uncertain votes can trigger review or leave the order inconclusive. A veto cancels a reward. It cannot recover a mistaken supplier transfer.

### 8. Was financial loss actually prevented?

We verified that duplicate requests transferred no test XLM. The invoices were synthetic, and a finance team might have stopped them anyway. To claim savings we'd need an independent record that the buyer would otherwise have paid, less expected recoveries and the cost of correcting the mistake.

### 9. Where do rewards come from?

The company prepays separate balances for screening and assessed losses. Correct approvals can earn screening credit too. A premium needs an AI stop, accounting assessment, funds and a veto window. Order 4 split 2,700 test stroops between the two guardians. The bookkeeper chose those weights.

### 10. Is this economically sustainable?

We don't know yet. At an assumed 0.1% loss rate after accounting, M2 modeled $7.49 per passing invoice for the buyer. That assumes full prevention and excludes fixed integration costs. A guardian needs screening revenue to cover routine compute even when losses are rare. Both sides need pilot data.

### 11. Can someone join today?

Anyone can run the audit or create a fresh Testnet sandbox. A participant can initialize a key and use MCP to commit answers during an open exam. The published exam has already been revealed. Voting on new orders requires an eligible credential, matching context and a live window. There is no guaranteed paid workload.

### 12. Is the demo really live?

The transactions ran on Stellar Testnet. This short presentation replays them. The live audit checks RPC history and deployed code while available. Note that the playground completes local 3B inference before calling `queue()` to open each 25-second voting window, so the ledger timestamps confirm timely signature submission rather than in-window LLM latency. A fresh playground run creates another vault. Choose local-llm mode to require real chat inference, because automatic mode can fall back to simulation.

### 13. What stops competitors from copying it?

Very little prevents copying the code. The harder asset would be a trusted history of adjudicated outcomes, integrations and evidence that particular reviewers catch different mistakes. We have public synthetic fixtures and a working settlement path today. A durable competitive advantage still needs to be earned.

### 14. Why would real users pay?

An accounts payable lead wants fewer unrecovered overpayments without late supplier payments. We'd offer a shadow comparison against their strongest current process, including analyst time and disputed holds. If a cheap accounting change delivers the same result, that buyer has little reason to buy the network.

### 15. What changes when more models join?

More seats can make decisions worse. Three similar trees returned less modeled buyer value than one. Splitting the committee into five seats pushed false holds to 49. We would admit a new specialist for demonstrable incremental coverage after costs, then monitor its performance as the invoice mix changes.

### 16. Why isn’t one strong LLM enough?

It might be. We tested two local 3B models on the same 30 routed cases. Neither added a verified detection under the broad prompt. Both handled a narrow billing-cycle demonstration. That tells us task design matters. We still need a comparison against the buyer's strongest available model.

### 17. Why share sensitive information with guardians?

Start with local review. The SDK removes selected fields and replaces identities with tokens, but amounts, free text and timing can identify a supplier. External reviewers should receive only approved evidence under retention and access controls. If sharing remains unacceptable, keep that work inside the company.

### 18. How do you verify that a real model ran?

We publish model file digests, prompts, raw outputs, timings and signed findings. A reviewer can rerun the models and compare decisions. The signatures prove which keys endorsed the findings. They cannot prove that a particular model produced them. We don't have hardware attestation or a proof of inference.

## Submission checks

The [earlier event notes](../HACKATHON.md) include the organizer listing. Check current terms there before submitting. Verify public access to the submitted revision, a matching Testnet deployment, setup steps, a working demo URL and the final video against those terms. A script alone does not establish a recorded V13 video, entry or acceptance.
