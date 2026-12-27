# IMMUNE • Treasury protection for Stellar

## One line

IMMUNE checks signed invoices against a company’s actual payments before a Soroban vault releases funds.

## Demo

[Open the product](https://immune-guardian-stellar-v4.vercel.app/) · [Watch the walkthrough](https://immune-guardian-stellar-v4.vercel.app/demo.mp4) · [Testnet vault](https://stellar.expert/explorer/testnet/contract/CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC) · [Guardian SDK](https://immune-guardian-stellar-v4.vercel.app/guardian-kit.zip)

## Problem

A finance team can approve the wrong payment twice. A familiar supplier might raise a bill just beyond its normal range or a signed invoice might point to a different wallet. Once the vault transfers funds, a dashboard alert comes too late.

## Product

IMMUNE puts a decision window between authorization and settlement. Each witness reads the books, checks the Stellar history and runs a local model. Guardians submit paired statements. The Soroban vault enforces the payment policy again when funds would move. It remembers only completed transfers. The original approved limits still apply when the moving profile changes.

## Try it in one minute

1. Open invoice V10-001 and select **Verify on Stellar**. Follow the settlement link. The vault paid 0.009 XLM and its median moved from 100,000 to 99,000 stroops.
2. Select V10-002. A request for 124,500 stroops is 24.5% above the original median and 25.8% above the new median. It crosses the updated statistical and percentage thresholds. Verify the hold.
3. Select V10-003. The amount looks normal. The recipient changed. Check that the successful settlement call moved no funds.
4. Compare the [journal](https://immune-guardian-stellar-v4.vercel.app/journal.txt) with the [live audit export](https://immune-guardian-stellar-v4.vercel.app/audit10.json). Only the first bill has a settlement entry.

## Why Stellar

Soroban checks paired witness signatures and guardian eligibility, enforces the rolling policy and transfers native XLM in a single settlement path. The client can reconstruct the authorization context, compare the deployed WASM, inspect the transfer event and post the payment back to the books. The read-only MCP tool exposes the same evidence to a finance assistant.

## Scope and provenance

This is a controlled Testnet pilot with one vendor profile, synthetic invoices and a nine-operation seed transaction. Three GitHub-hosted Ubuntu VMs run the same Qwen model under one administrator. The witnesses sign their observations. There is no hardware attestation or independent corporate custody. The fixed approval note passed the model check in every case. Deterministic risk checks explain the two holds. No financial loss or bounty is claimed. Beancount runs locally. The optional Odoo adapter was tested with simulated responses. No production funds or customer data were used.

V10 extends the earlier IMMUNE guardian, qualification and evidence modules in this repository. The rolling payment state, Beancount reconciliation, distributed witness trial and invoice inspector form the V10 demonstration. Deployment timestamps establish the public experiments. Earlier components are documented separately in V3–V9.
