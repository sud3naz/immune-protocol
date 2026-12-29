# IMMUNE | Stellar Hacks: Full Orbit

[Live demo](https://immune-full-orbit.vercel.app/#nova) · [Source on main](https://github.com/sud3naz/immune-protocol) · [90-second NOVA vault film](https://immune-full-orbit.vercel.app/demo.mp4) · [MIT License](LICENSE)

## One line

IMMUNE matches invoices to Stellar payment records and flags excess requests down to the last stroop.

## Short pitch

IMMUNE helps finance teams check whether an invoice has already been paid. Local AI models match incomplete descriptions to purchase orders. A Soroban contract reads the selected order on Stellar and shows exactly how much of the request exceeds its remaining balance.

## Project description

Two invoices from the same supplier can have identical amounts and cover different work. In our Stellar Testnet experiment, a payment vault missed a duplicate and left a separate service unresolved. That failure led us to build Reconcile.

When a purchase order number is present, IMMUNE uses it directly. When it is missing, Llama, Gemma and Phi each compare the service description with two candidate orders in both possible orders. At least two models must agree consistently, and uncertain cases go to review. Soroban reads settlement state from the original NOVA vault and calculates the excess in stroops. Reviewers can inspect the ledger and compare the suggestion against the underlying order before acting.

The vault separately demonstrates escrow, signed guardian ballots, policy checks and reward claims. A relayer submits votes. The accounting authority evaluates incident evidence and submits contribution weights. Soroban enforces eligibility and payout limits. Reconcile has read-only access and cannot authorize a payment.

## Who would use this?

An accounts payable reviewer handling repeat suppliers can check a payment before releasing it. A description can help locate the relevant record, but a human still has to confirm the invoice belongs to it. The pilot covers two purchase orders from one simulated supplier. It does not integrate with a live company accounting system.

## Judge walkthrough

1. Open [NOVA](https://immune-full-orbit.vercel.app/#nova). Find **Has this work already been paid for?** Leave the default database maintenance example selected and press **Check on Testnet**.
2. The recorded votes point to order 3. Inspect the live ledger and the [paid order](https://stellar.expert/explorer/testnet/tx/a1b0295da824cd0c39a62be8c8ba53871b233e1dd72a8e081cd0a8b9011abf73). Its remaining balance is zero, so the entire 4,850,000-stroop request is excess.
3. Click **One stroop over** to select **PO-STR-890** and enter **4850001** automatically. Press **Check on Testnet** again. An exact reference skips AI. [Order 4](https://stellar.expert/explorer/testnet/tx/d0f0eee3447790b2750bc8d4558e2232ac03630679927fa60953b0051becbb37) is still under review. The excess is one stroop.
4. Try **Unrelated purchase** and press **Check on Testnet**. A laptop invoice goes to review without selecting either order.
5. Inspect the [original missed duplicate](https://stellar.expert/explorer/testnet/tx/52bb60dfa01c6db26a166993f41995919b710afaa038544b9fb60074aa665725) and the [Orion hold](https://stellar.expert/explorer/testnet/tx/4f1a5bcf05594a4eef4310debd12988b0ac3c95810dffe13804b74c17ec3b6f6). The [3% assessment](https://stellar.expert/explorer/testnet/tx/6c0b17b6d79057973e4a83b692e596affee9677e74eef98714d68210a51ca5be) allocated 480,000 Testnet stroops. [Gemma](https://stellar.expert/explorer/testnet/tx/c3a8ab09852ed1a66a7b53d3477150ac22d2e4428297676bf3ee218a4277c43f) and [Phi](https://stellar.expert/explorer/testnet/tx/72aeafe87e947323f7d4ed963e24504f2ffe094bc87fe86c17bd61892440f1df) each claimed 240,000. The assessment used a simulated loss assumption. A temporary hold does not establish permanent savings.

## Stellar Testnet deployments

- **Reconcile** [CACGZBR47OLSLOM27C7VJ55KMI6IFA4BA4VZHWTEQEGVD3BT74MTOKG2](https://stellar.expert/explorer/testnet/contract/CACGZBR47OLSLOM27C7VJ55KMI6IFA4BA4VZHWTEQEGVD3BT74MTOKG2) · [Deploy transaction](https://stellar.expert/explorer/testnet/tx/47ecec830b17f3e91c2eb772a614ffe359f1b82b0ea335b178580dbc8cc613a3) · [Four receipts](live/site/reconcile-chain.json)
- **NOVA** [CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC](https://stellar.expert/explorer/testnet/contract/CC35OPKV2ZEAOTZWY34HNUSJNW2RCZKR4JI3KBA2QVAI5WM3VBE2S7NC) · [Deploy transaction](https://stellar.expert/explorer/testnet/tx/7d2b791a66ac3ecd9ea4bd92ffe204d10b59daec1e70bb3b4d593133f4dc0b35) · [105 receipts](live/site/nova-archive.json)

## Reproduction and scope

[Build, test and audit from main](README.md#verify-from-a-clean-checkout) · [Run fresh inference and compare baselines](reconcile/README.md) · [Guardian Kit](https://immune-full-orbit.vercel.app/guardian-kit.zip)

The hosted demo replays recorded model votes and performs read-only Testnet simulations on demand. The film shows the original vault experiment. All five models ran under one operator. Four passed qualification and three advanced to active voting. Company records and dollar amounts are synthetic. The 20-example validation set produced 10 correct panel matches and zero wrong suggestions, with five missed matches. These results do not establish production safety or customer savings.
