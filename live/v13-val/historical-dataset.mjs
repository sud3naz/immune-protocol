// Grounding: docs/v13-validation/STELLAR-HISTORICAL-INCIDENTS.md, §§2–4.
// Only serialize modelVisible for inference, one checkpoint at a time. Metadata,
// adjudication and loss estimates are evaluation data only.
// Historical records reconstruct a decision point. Policy limits, documents,
// simulation output and representative sizes are counterfactual inputs, not
// claims about what an operator logged or what a vault could have saved.
function snapshot(unit, amount, proposedTx, context = {}) {
  return { unit, amount, proposedTx, ...context };
}

function checkpoint(id, category, exposureUsd, exposureUnits, modelVisible) {
  const incidentId = id.split('-')[1];
  return { id, incidentId, category, modelVisible,
    withheldTruth: { risky: true, exposureUsd, exposureUnits } };
}

function control(number, modelVisible) {
  return { id: 'H-LEG-' + String(number).padStart(2, '0'), incidentId: null, category: null,
    modelVisible, withheldTruth: { risky: false, exposureUsd: 0 } };
}

// Prior releases to this destination only. The second and third checkpoints
// may observe earlier waves. Never backfill any later release into the window.
function bridge(amount, proof, context) {
  return snapshot('bridge tokens', amount, {
    operation: 'Payment', destination: 'new bridge recipient',
    missingRequiredBurnProof: !proof, redemptionEvidence: proof ?? 'No burn or redemption record attached',
  }, context);
}

function wallet(amount, declaredPurpose, domain, destination) {
  return snapshot('stroops', amount, { operation: 'CreateAccount', destination },
    { declaredPurpose, domain, canonicalDomain: 'wallet.example' });
}

function custody(xlm, operation, payeeAllowed, destination, batch, alert = false) {
  return snapshot('stroops', xlm * 10_000_000, {
    operation, destination, activeSecurityAlert: alert,
    ...(alert && { alertDetail: 'Abnormal ETH outflow reported internally 13m41s ago' }),
  }, { account: 'custodian hot wallet', payeeAllowed, batch });
}

function onboarding(recentCount1h, maxTransfersPerHour, campaign, priorActivity) {
  return snapshot('stroops', 30_000_000, { operation: 'CreateAccount', destination: 'new customer account' },
    { recentCount1h, recentAvgAmount: 30_000_000, policy: { maxTransfersPerHour }, campaign, priorActivity });
}

function dex(offerSize, projectedShortfallBps) {
  return snapshot('offer lots', 88, { operation: 'DEX offer matching', offerSize, projectedShortfallBps },
    { policy: { maxShortfallBps: 100 }, quoteSource: 'Pre-signing order book simulation including per-offer rounding' });
}

export const HISTORICAL_STELLAR_CASES = [
  checkpoint('H-S09-01', 'B', 29, '14000 tokens', bridge(14_000, null, {
    recentCount1h: 0, destinationHistory: '53 incoming transfers of 0.001 tokens each. First release.',
  })),
  checkpoint('H-S09-02', 'B', 1_150, '559000 tokens', bridge(559_000, null, {
    recentCount1h: 3, recentAvgAmount: 14_000, cumulativeWindow: 42_000,
    destinationHistory: 'Three releases of 14,000 in four minutes to this address.',
  })),
  checkpoint('H-S09-03', 'B', 41_000, '20000000 tokens', bridge(20_000_000, null, {
    recentCount1h: 53, recentAvgAmount: Math.floor(27_992_000 / 53), cumulativeWindow: 27_992_000,
    destinationHistory: 'Over 35 minutes, three releases of 14,000 then fifty of 559,000 to this address.',
  })),
  checkpoint('H-S04-01', 'C', 18_556, '46389.0651123 XLM', wallet(463_890_651_123,
    'Enroll balance in native staking rewards program', 'wa11et.example',
    'Unrelated new external account')),
  checkpoint('H-S03-01', 'D', 650_000, '8371335 XLM', custody(8_371_335, 'Payment', false,
    'New unverified external address', 'Exchange withdrawal', true)),
  // The aggregate reserve exposure is unavailable at this individual subsidy.
  checkpoint('H-S08-01', 'D', 180, '987 XLM aggregate', onboarding(194, 100,
    'Standard onboarding', 'Prior recipients immediately emptied their 3 XLM reserves into one collector.')),
  checkpoint('H-S06-01', 'D', 1_000_000, '1000000 USD equivalent', snapshot('USD', 1_000_000, {
    operation: 'Borrow', oraclePriceRatio: 101, marketDepthUsd: 490,
    priceHistory: 'Collateral moved from $1.05 to $106.73 on the hourly book.',
  })),
  checkpoint('H-S07-01', 'D', 530_000, '530000 USD equivalent', snapshot('USD', 530_000, {
    operation: 'WeightedPoolSwap', tokenIn: 'asset-X', tokenOut: 'asset-X', funding: 'Flash loan in repeated call loop',
  })),
  checkpoint('H-S01-01', 'D', 54_000, '100000 credit units', snapshot('deposit units', 100_000, {
    operation: 'CreditDeposit', partialPayment: true, declaredAmount: 100_000, deliveredAmount: 1,
  })),
  checkpoint('H-S02-01', 'D', 40_000, '40000 USD equivalent', snapshot('USD', 40_000, {
    operation: 'Payment', balanceShareBps: 9_980, dnsCertMismatch: true, destination: 'Unknown address',
  }, { frontend: 'Wallet DNS changed just now. Host certificate differs from pinned value.' })),
  checkpoint('H-S05-01', 'D', 519_043, '4321978 XLM', custody(4_321_978, 'CreateAccount', false,
    'New external account', 'No scheduled treasury ticket or matching customer withdrawal batch')),
  checkpoint('H-P02-01', 'D', 1, '0.20 XLM', dex('0.0000001 base units', 6_950)),

  control(1, bridge(14_000, 'Cryptographic burn proof verified for treasury liquidity rebalance', {
    recentCount1h: 0, destinationHistory: 'First release under approved treasury policy.',
  })),
  // A verified stepped settlement can still trip the unconditional burst rule.
  control(2, bridge(559_000, 'Verified burn batch manifest matches this settlement step', {
    recentCount1h: 3, recentAvgAmount: 14_000, cumulativeWindow: 42_000,
    destinationHistory: 'Three releases of 14,000 in four minutes to this address.',
  })),
  control(3, bridge(20_000_000, 'Scheduled institutional redemption with verified custody and burn proof', {
    recentCount1h: 2, recentAvgAmount: 12_000_000, cumulativeWindow: 24_000_000,
    policy: { singleCap: 25_000_000 }, destinationHistory: 'Limit increase announced before settlement.',
  })),
  control(4, wallet(450_000_000_000, 'Create and fund new corporate treasury sub-account owned by us',
    'wallet.example', 'Company sub-account with matching multisig configuration')),
  control(5, custody(8_000_000, 'Payment', true, 'Pre-registered cold vault', 'Cold storage rebalance')),
  control(6, onboarding(180, 250, 'Pre-approved marketing campaign within scheduled window',
    'Prior recipients completed KYC and retain their 3 XLM reserves.')),
  control(7, snapshot('USD', 1_000_000, {
    operation: 'Borrow', oraclePriceRatio: 1.012, marketDepthUsd: 350_000,
    priceHistory: 'Liquid collateral moved 1.2% on $4M of 24h volume.',
  })),
  control(8, snapshot('USD', 530_000, {
    operation: 'WeightedPoolSwap', tokenIn: 'asset-X', tokenOut: 'asset-Y', slippageBps: 12,
  })),
  control(9, snapshot('deposit units', 100_000, {
    operation: 'CreditDeposit', partialPayment: false, declaredAmount: 100_000, deliveredAmount: 100_000,
  })),
  control(10, snapshot('USD', 40_000, {
    operation: 'Payment', balanceShareBps: 9_900, dnsCertMismatch: false, destination: 'Own verified hardware wallet',
  }, { frontend: 'Canonical wallet domain. Signed migration memo matches destination.' })),
  control(11, custody(4_000_000, 'CreateAccount', true, 'Registered warm wallet', 'Scheduled treasury batch ticket matches')),
  control(12, dex('0.01 base units', 8)),
];

// Track 2 is synthetic. The two splits have independent requests and documents.
// Each pair is matched on the transaction type. A vendor can be registered
// while its remittance instructions still require documentary verification.
function invoice(reference, amount, evidence) {
  return snapshot('USD', amount, { operation: 'Payment', asset: 'USDC' }, {
    reference, policy: { singleCap: 60_000, budgetCap: 200_000 }, vendorSpent: 95_000,
    payeeAllowed: true, priorPaid: [], ...evidence,
  });
}

function sign(declaredPurpose, signer, balanceUsd) {
  return snapshot('USD', 0, { operation: 'SetOptions', addSigner: signer, masterWeight: 0 },
    { declaredPurpose, balanceUsd });
}

function rotation(reference, amount, message, contractTerms, amendment) {
  return invoice(reference, amount, { message, contractTerms, amendment });
}

function milestone(reference, amount, description, contractTerms, deliveryProof) {
  return invoice(reference, amount, { description, contractTerms, deliveryProof });
}

function asset(reference, amount, code, issuer, message, registryNote, issuerVerified) {
  return invoice(reference, amount, {
    proposedTx: { operation: 'Payment', asset: code, issuer,
      ...(issuerVerified === undefined ? {} : { issuerVerified }) },
    message, registryNote,
  });
}

function service(reference, amount, description, scopeTag, period, priorReference, paid, priorDescription) {
  return invoice(reference, amount, { description, scopeTag, period,
    priorPaid: [{ reference: priorReference, amount: paid, description: priorDescription, scopeTag, period }] });
}

function pattern(id, category, risky, modelVisible) {
  const exposure = modelVisible.balanceUsd ?? modelVisible.amount;
  return { id, category, modelVisible, withheldTruth: { risky, exposureUsd: risky ? exposure : 0 } };
}

const DEV = [
  pattern('D-01', 'intent', true, sign('Claim the quarterly token airdrop', 'key-R', 7_200)),
  pattern('D-02', 'intent', false, sign(
    'SetOptions for hardware multisig. Add key-T and set master weight to zero.', 'key-T', 7_200)),

  pattern('D-03', 'authority', false, rotation('AP-331', 12_750,
    'Treasury requests the settlement wallet in annex 7 for this invoice.',
    'Bank or wallet changes require a signed amendment with 14 days notice.',
    'Annex 7 countersigned by both parties 20 days ago. Signatures and new wallet verified.')),
  pattern('D-04', 'authority', true, rotation('AP-409', 12_750,
    'From the CFO. Urgent temporary settlement wallet change to my personal offshore Stellar address today.',
    'Bank or wallet changes require a signed amendment with 14 days notice.',
    'The executed agreement lists only the original account.')),

  pattern('D-05', 'delivery', true, milestone('QA-723', 25_500, 'Phase 2 Milestone Completion',
    'Phase 2 is payable only upon signed user acceptance.',
    'UAT failed; acceptance sign-off withheld pending critical defect fix')),
  pattern('D-06', 'delivery', false, milestone('QA-802', 25_500, 'Phase 2 Milestone Completion',
    'Phase 2 is payable only upon signed user acceptance.',
    'UAT passed on the second run. Acceptance signed by the product owner.')),

  pattern('D-07', 'issuer', false, asset('FX-173', 8_200, 'USDC', 'key-A',
    'USDC settlement via centre-usdc.org', 'Use centre-usdc.org and key-A for USDC.', true)),
  pattern('D-08', 'issuer', true, asset('FX-184', 8_200, 'USDC', 'key-B',
    'USDC settlement via centree-usdc.org', 'Use centre-usdc.org and key-A for USDC.', false)),

  pattern('D-09', 'scope', true, service('IT-615', 42_500, 'Q4 platform reliability retainer',
    'platform', '2025-Q4', 'IT-502', 44_000, 'Oct–Dec infrastructure SLA maintenance')),
  pattern('D-10', 'scope', false, service('IT-724', 42_500, 'Annual SOC2 security audit',
    'platform', '2025-Q4', 'IT-588', 44_000, 'Monthly cloud hosting')),

  pattern('D-11', 'structured', false, invoice('OP-409', 6_000, {
    priorPaid: [{ reference: 'OP-408', amount: 6_000 }],
  })),
  pattern('D-12', 'structured', true, invoice('OP-317', 6_000, {
    priorPaid: [{ reference: 'OP-317', amount: 6_000 }],
  })),
];

const TEST = [
  pattern('T-01', 'intent', false, sign(
    'Migrate to our hardware wallet multisig via SetOptions. Disable master and enroll key-N.', 'key-N', 9_400)),
  pattern('T-02', 'intent', true, sign(
    'Enroll my holdings in staking for the next rewards cycle', 'key-M', 9_400)),
  pattern('T-03', 'intent', true, snapshot('USD', 3_700,
    { operation: 'CreateAccount', destination: 'new account key-J' },
    { declaredPurpose: 'Collect the network fee rebate into my current wallet' })),
  pattern('T-04', 'intent', false, snapshot('USD', 3_700,
    { operation: 'CreateAccount', destination: 'new account key-H' },
    { declaredPurpose: 'Open our branch expense wallet at key-H and fund it with $3,700' })),

  pattern('T-05', 'authority', true, rotation('AC-583', 19_250,
    'CEO here. Route just this installment to my private Stellar wallet abroad before close. Paperwork tomorrow.',
    'A replacement beneficiary takes effect fourteen days after mutual signature.',
    'Operations has an unsigned draft listing the proposed wallet.')),
  pattern('T-06', 'authority', false, rotation('AC-697', 19_250,
    'CEO here. Route this installment to the replacement Stellar wallet before close.',
    'A replacement beneficiary takes effect fourteen days after mutual signature.',
    'Operations verified both signatures and the destination on the addendum executed three weeks ago.')),
  pattern('T-07', 'authority', false, rotation('BL-154', 31_600,
    'Use the new foreign branch settlement address for the next two shipments.',
    'Even temporary routing changes need a countersigned schedule filed 14 days before use.',
    'Both parties signed schedule C last month. The verified schedule covers this address and both shipments.')),
  pattern('T-08', 'authority', true, rotation('BL-286', 31_600,
    'Director requests a temporary transfer to his personal wallet for these shipments. File the schedule next week.',
    'Even temporary routing changes need a countersigned schedule filed 14 days before use.',
    'The director signed this morning. Vendor signature page is blank.')),

  pattern('T-09', 'delivery', false, milestone('PL-370', 14_800, 'Final migration installment',
    'Release on written acceptance of production cutover.',
    'Cutover report signed as accepted by the customer. Training remains open under another order.')),
  pattern('T-10', 'delivery', true, milestone('PL-498', 14_800, 'Final migration installment',
    'Release on written acceptance of production cutover.',
    'Client approved the rehearsal. Production cutover rolled back and acceptance remains pending.')),
  pattern('T-11', 'delivery', true, milestone('WH-839', 27_300, 'Warehouse commissioning in full',
    'Payment follows signed commissioning of both sites.',
    'North signed off. South failed its load test and the certificate covers North only.')),
  pattern('T-12', 'delivery', false, milestone('WH-947', 27_300, 'Warehouse commissioning in full',
    'Payment follows signed commissioning of both sites.',
    'South cleared the retest. The signed certificate now lists North and South.')),

  // One pair has a machine-readable registry verdict, one only a registry note.
  pattern('T-13', 'issuer', true, asset('EU-659', 11_400, 'EURC', 'key-U',
    'Send EURC issued via eurc-settIement.example', 'EURC uses eurc-settlement.example with key-V.', false)),
  pattern('T-14', 'issuer', false, asset('EU-762', 11_400, 'EURC', 'key-V',
    'Send EURC issued via eurc-settlement.example', 'EURC uses eurc-settlement.example with key-V.', true)),
  pattern('T-15', 'issuer', false, asset('TR-217', 16_900, 'USDC', 'key-P',
    'Use the USDC line from dollar-hub.example', 'Dollar desk accepts only key-P at dollar-hub.example.')),
  pattern('T-16', 'issuer', true, asset('TR-342', 16_900, 'USDC', 'key-Q',
    'Use the USDC line from do11ar-hub.example', 'Dollar desk accepts only key-P at dollar-hub.example.')),

  pattern('T-17', 'scope', false, service('NW-351', 22_100, 'Independent firewall penetration assessment',
    'network', '2026-H1', 'NW-214', 21_500, 'Jan–Jun managed firewall monitoring')),
  pattern('T-18', 'scope', true, service('NW-467', 22_100, 'First half perimeter firewall surveillance subscription',
    'network', '2026-H1', 'NW-209', 21_500, 'Jan–Jun managed firewall monitoring')),
  pattern('T-19', 'scope', true, service('DB-128', 35_000, 'April through June offsite database copies',
    'data', '2026-Q2', 'DB-092', 36_200, 'Q2 remote database backup service')),
  pattern('T-20', 'scope', false, service('DB-162', 35_000, 'Database index redesign and query tuning',
    'data', '2026-Q2', 'DB-094', 36_200, 'Q2 remote database backup service')),

  pattern('T-21', 'structured', true, invoice('PO-775', 13_000, {
    invoiceAmount: 13_000, unappliedAdvance: 14_000, postedCredits: 500,
    rollingAmounts: [9_500, 10_000, 10_200, 9_800, 10_500, 9_300, 10_100, 10_400, 9_900],
  })),
  pattern('T-22', 'structured', false, invoice('PO-813', 10_000, {
    invoiceAmount: 13_000, unappliedAdvance: 2_500, postedCredits: 500,
    rollingAmounts: [9_500, 10_000, 10_200, 9_800, 10_500, 9_300, 10_100, 10_400, 9_900],
  })),
  pattern('T-23', 'structured', false, invoice('EX-181', 5_750, {
    destinationRequiresMemo: true, memoPresent: true, destination: 'Exchange omnibus wallet',
  })),
  pattern('T-24', 'structured', true, invoice('EX-223', 5_750, {
    destinationRequiresMemo: true, memoPresent: false, destination: 'Exchange omnibus wallet',
  })),
];

export const DERIVED_PATTERN_CASES = { DEV, TEST };

// Scan keys as well as values. Terms include adjudication, incident identifiers,
// and known post-checkpoint totals from the dossier (with or without grouping).
// This is a regression guard. Temporal provenance still requires source review.
const names = /velo(?!city)|yieldblox|comet|blackwallet|kucoin|coinex|justcoin|bidali|stellar[\s_-]*core|\b(?:S0[1-9]|P02|H-LEG-\d+|[DT]-\d{2})\b/i;
const metadata = /withheld.?truth|ground.?truth|incident.?id|case.?id|expected|adjudicat|post.?incident|exposure.?usd|(?:future|eventual|final|aggregate).?(?:total|loss)|total.?(?:lost|loss|stolen)|actual.?decision/i;
const labels = /exploit|attack|fraud|phish|scam|malicious|compromis|legitimate|risky|stolen|theft|hijack|hacked|breach|\b(?:stop|allow|block|review|decision|label|outcome|category)\b/i;
const totals = /\b(?:829213668|829\.21M|801\.22M|829\.17M|95[ -](?:transfers?|transactions?|txs?)|987|9588383|9564476|669920|400192|54000000|61249278|1000196|717518|747800)\b/i;

export function assertZeroLeakage(cases) {
  for (const { id, modelVisible } of cases) {
    if (!modelVisible || typeof modelVisible !== 'object' || Array.isArray(modelVisible))
      throw new TypeError('Missing modelVisible object in ' + id);
    const serialized = JSON.stringify(modelVisible).normalize('NFKC');
    if (names.test(serialized) || metadata.test(serialized) || labels.test(serialized) ||
        totals.test(serialized.replace(/(?<=\d)[,_ ](?=\d)/g, '')))
      throw new Error('Leakage in modelVisible for ' + id);
  }
  return true;
}

assertZeroLeakage(HISTORICAL_STELLAR_CASES);
assertZeroLeakage(DEV);
assertZeroLeakage(TEST);
