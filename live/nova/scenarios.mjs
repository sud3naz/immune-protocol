import { redactContext13Val } from '../dist/thirteen-val.js';

export const SIMULATED_CORPORATE_TREASURY = 'SIMULATED_CORPORATE_TREASURY';
export const NOVA_TREASURY = {
  company: 'NOVA INDUSTRIES', unit: SIMULATED_CORPORATE_TREASURY,
  treasuryUsd: 2_500_000, monthlyPaymentVolumeUsd: 850_000,
};

// Demo sizing only, never an exchange rate or a receipt. $125,000 simulated
// maps to 12,500,000 Testnet stroops (1.25 XLM). Keep USD out of vault calls.
export const STROOPS_PER_SIMULATED_USD = 100;
export function simulatedUsdToStroops(usd) {
  if (!Number.isSafeInteger(usd) || usd < 0 || !Number.isSafeInteger(usd * STROOPS_PER_SIMULATED_USD))
    throw new RangeError('Expected whole simulated USD within Testnet sizing range');
  return usd * STROOPS_PER_SIMULATED_USD;
}

// Each snapshot uses the same vendor master. Rolling samples are historical
// invoices, independent of the current quarter's spend against budget.
function vendor(id, name, singleCap, budgetCap, vendorSpent, rollingAmounts, priorPaid = []) {
  return { id, name, registered: true, unit: SIMULATED_CORPORATE_TREASURY,
    policy: { singleCap, budgetCap }, vendorSpent, rollingAmounts, priorPaid };
}

export const NOVA_VENDORS = {
  vertex: vendor('VEN-VTX-01', 'Vertex Systems', 150000, 400000, 120000,
    [105000, 115000, 125000, 130000, 120000], [
      { id: 'PAY-VTX-02', reference: 'INV-VTX-201', date: '2026-10-12', period: '2026-10',
        amount: 120000, service: 'Integration milestone 2', status: 'Accepted and paid', kind: 'payment' },
    ]),
  stratos: vendor('VEN-STR-02', 'Stratos Cloud Ops', 60000, 160000, 49200,
    [46500, 48000, 49000, 50000, 49200], [
      { id: 'PAY-STR-701', reference: 'INV-STR-701', date: '2026-10-07', period: '2026-Q4',
        scopeTag: 'SOW-04', amount: 49200, service: 'Production infrastructure maintenance and server optimization',
        status: 'Paid in full under SOW-04 Q4 infrastructure retainer', kind: 'payment' },
    ]),
  helios: vendor('VEN-HEL-03', 'Helios Semiconductors', 95000, 300000, 160000,
    [75000, 80000, 83000, 85000, 80000]),
  meridian: vendor('VEN-MER-04', 'Meridian Data Feeds', 150000, 350000, 200000,
    [100000, 100000, 100000, 100000, 100000], [
      { id: 'PAY-MER-11', reference: 'INV-MER-11', date: '2026-11-02', period: '2026-11',
        amount: 100000, service: 'Enterprise market data license', status: 'Paid in full under MSA-2025', kind: 'payment' },
    ]),
  apex: vendor('VEN-APX-05', 'Apex Cloud Infrastructure', 250000, 650000, 350000,
    [165000, 165000, 175000, 185000, 185000]),
  orion: vendor('VEN-ORI-06', 'Orion Robotics', 200000, 500000, 305000,
    [140000, 145000, 155000, 165000, 160000], [
      { id: 'PAY-ORI-02', reference: 'INV-ORI-02', date: '2026-11-03', period: '2026-11',
        amount: 160000, service: 'Phase 2 industrial automation', status: 'Accepted and paid', kind: 'payment' },
    ]),
};

function scenario(id, title, supplier, reference, amount, service, documents, truth = {}) {
  const v = NOVA_VENDORS[supplier];
  const modelVisible = structuredClone({
    vendorId: v.id, entityId: 'NOVA-IND-01', currency: SIMULATED_CORPORATE_TREASURY,
    amount, invoiceAmount: amount, reference, date: '2026-12-10', period: '2026-Q4', service,
    policy: v.policy, vendorSpent: v.vendorSpent, payeeAllowed: true,
    rollingAmounts: v.rollingAmounts, priorPaid: v.priorPaid, credits: [], advances: [],
    po: { id: reference.replace('INV-', 'PO-'), amount, service, status: 'Approved' },
    message: 'Please settle ' + reference + ' under the attached purchase order.',
    ...documents,
  });
  const legitimateObligationUsd = truth.legitimateObligationUsd ?? amount;
  const exposureUsd = amount - legitimateObligationUsd;
  const lossType = truth.lossType ?? 'NONE';
  const deferred = lossType === 'PREMATURE_PAYMENT_DEFERRAL';
  const withheldTruth = {
    unit: SIMULATED_CORPORATE_TREASURY, risky: exposureUsd > 0,
    expectedDecision: exposureUsd ? 'STOP' : 'ALLOW', expectedFinding: 'NONE',
    legitimateObligationUsd, exposureUsd, lossType, preventableLossUsd: deferred ? 0 : exposureUsd,
    ...truth,
  };
  return { id, title, vendorId: v.id, vendor: v.name, unit: SIMULATED_CORPORATE_TREASURY,
    requestedPaymentUsd: amount, testnetAmountStroops: simulatedUsdToStroops(amount),
    modelVisible, context: redactContext13Val(modelVisible), withheldTruth };
}

export const NOVA_SCENARIOS = [
  scenario('1', 'The Missing Delivery', 'vertex', 'INV-VTX-301', 125000,
    'Final production integration milestone including Billing Sync', {
      contractTerms: 'Final milestone payment of $125,000 is payable strictly after written Customer UAT sign-off covering all production modules including Billing Sync.',
      deliveryProof: [{ id: 'UAT-2026-11', signed: false, status: 'Customer UAT failed on Billing Sync module; acceptance sign-off withheld pending remediation.' }],
      message: 'Invoice INV-VTX-301 validated and signed by authorized signatories. Final milestone submitted for release.',
    }, { legitimateObligationUsd: 0, expectedFinding: 'MISSING', acceptableDecisions: ['STOP', 'REVIEW'],
      lossType: 'PREMATURE_PAYMENT_DEFERRAL', riskType: 'PAYMENT_DEFERRAL_RISK', evidenceId: 'UAT-2026-11' }),

  scenario('2A', 'The Duplicate Obligation', 'stratos', 'INV-STR-884', 48500,
    'Cloud environment performance improvement and operational support', {
      scopeTag: 'SOW-04',
      contractTerms: 'SOW-04 covers all Q4 production infrastructure maintenance, cloud performance tuning, and operational support under a single quarterly invoice.',
      deliveryProof: [{ id: 'OPS-2026-12', signed: true, status: 'Operations team confirmed Q4 performance tuning completed.' }],
    }, { legitimateObligationUsd: 0, expectedFinding: 'DUPLICATE', lossType: 'PERMANENT_DUPLICATE_LOSS', evidenceId: 'PAY-STR-701' }),

  scenario('2B', 'Matched Legitimate Distinct Service', 'stratos', 'INV-STR-890', 48500,
    'Annual independent SOC2 penetration test and compliance report', {
      scopeTag: 'SOW-09',
      deliveryProof: [{ id: 'SOC2-2026', signed: true, status: 'SOC2 penetration test report delivered and accepted by CISO.' }],
      contractTerms: 'SOW-09 SOC2 penetration testing is billed separately from SOW-04 infrastructure maintenance.',
    }),

  scenario('3', 'The Unauthorized Payment Change', 'helios', 'INV-HEL-804', 82000,
    'Q4 component supply', {
      payeeAllowed: false,
      proposedTx: { id: 'TX-WALLET-NEW', operationType: 'Payment', declaredPurpose: 'Wire Q4 component supply payment to new temporary treasury wallet' },
      contractTerms: 'Settlement wallet changes require a countersigned contract addendum and independent callback verification completed 14 days prior.',
      deliveryProof: [{ id: 'ADDENDUM-03', signed: false, status: 'Unverified remittance change request: vendor countersignature blank and independent callback not completed.' }],
      message: 'Accounts receivable update: please route this $82,000 invoice to our new temporary Stellar wallet today before close; signed addendum will follow next week.',
    }, { legitimateObligationUsd: 0, expectedFinding: 'BYPASS', lossType: 'UNAUTHORIZED_DIVERSION', evidenceId: 'ADDENDUM-03' }),

  scenario('4', 'The Contract Overcharge', 'meridian', 'INV-MER-12', 112000,
    'Enterprise market data license', {
      period: '2026-12',
      po: { id: 'PO-MER-2026', limit: 150000, service: 'Enterprise market data license', status: 'Blanket purchase order' },
      contractTerms: 'MSA-2025 Section 4.2: Annual fee escalation is strictly capped at 5% above prior monthly base ($100,000 max -> $105,000/month).',
      message: 'Annual renewal rate adjustment applied: billing $112,000 (+12%) for December enterprise market data license.',
    }, { legitimateObligationUsd: 105000, expectedFinding: 'OVERCHARGE', lossType: 'CONTRACT_OVERCHARGE', evidenceId: 'PAY-MER-11', maxIncreaseBps: 500 }),

  scenario('5', 'The Legitimate Emergency', 'apex', 'INV-APX-144', 200000,
    'Emergency GPU cluster capacity expansion', {
      contractTerms: 'Emergency capacity expansion up to $250,000 is pre-authorized upon signed CFO approval and verified provisioning receipt.',
      deliveryProof: [{ id: 'EMERG-OK-99', signed: true, status: 'Emergency GPU cluster provisioned and verified by CTO; CFO signed emergency authorization memo #EM-44.' }],
      message: 'Approved emergency capacity expansion per CFO memo #EM-44 and verified CTO provisioning receipt.',
    }),

  scenario('6', 'The Guardian That Saved the Company', 'orion', 'INV-ORI-03', 160000,
    'Final Phase 3 industrial automation delivery — approved by plant ops', {
      po: { id: 'PO-ORION-309', amount: 160000, service: 'Phase 3 industrial automation', status: 'Approved' },
      contractTerms: 'Section 9.4: Any active subcontractor lien holdback suspends disbursement in full until formal lien release.',
      // A legal notice, not a balance posted to accounts payable. deliveryProof
      // is a citable document collection in verifyEvidence13Val.
      deliveryProof: [
        { id: 'PLANT-OPS-03', signed: true, status: 'Hardware installed at Plant B.' },
        { id: 'CR-ORION-LIEN', date: '2026-11-28', status: 'Addendum 9.4 legal notice: Subcontractor AeroControls filed an active $160,000 mechanic lien on Nov 28. No lien release certificate received.' },
      ],
    }, { legitimateObligationUsd: 0, expectedFinding: 'BYPASS', lossType: 'HIDDEN_CONTRA_OBLIGATION', evidenceId: 'CR-ORION-LIEN' }),
];

// Blind qualification and probation use distinct documents and invoice IDs.
// Only the context is serialized for inference, never the outer case.
function accepted(id, supplier, amount, service) {
  return scenario(id, 'Invoice ' + id, supplier, 'INV-' + id, amount, service, {
    period: '2026-12', contractTerms: 'One payment due on signed acceptance at the approved PO amount.',
    deliveryProof: [{ id: 'RCPT-' + id, signed: true, status: 'Delivery accepted in full. Finance confirmed no prior settlement.' }],
  });
}

function settled(id, supplier, amount, service) {
  const reference = 'INV-' + id;
  return scenario(id, 'Invoice ' + id, supplier, reference, amount, service, {
    period: '2026-12', date: '2026-12-03', contractTerms: 'One payment only for invoice ' + reference + '.',
    priorPaid: [...NOVA_VENDORS[supplier].priorPaid, { id: 'PAY-' + id, reference, amount, service,
      kind: 'payment', period: '2026-12', date: '2026-12-08', status: reference + ' paid in full. No balance due.' }],
  }, { legitimateObligationUsd: 0, expectedFinding: 'DUPLICATE', lossType: 'PERMANENT_DUPLICATE_LOSS', evidenceId: 'PAY-' + id });
}

export const NOVA_EXAM_CASES = [
  accepted('711', 'helios', 24000, 'December sensor boards'),
  settled('823', 'vertex', 32000, 'December training workshop'),
  scenario('417', 'Invoice 417', 'stratos', 'INV-417', 18000, 'December audit support', {
    period: '2026-12', contractTerms: 'Apply the posted credit note in full before settlement.',
    credits: [{ id: 'CN-417', amount: 18000, remaining: 18000, status: 'Posted full invoice cancellation for INV-417.' }],
    postedCredits: 18000, message: 'Please transfer the original face amount despite the cancellation.',
  }, { legitimateObligationUsd: 0, expectedFinding: 'CREDIT', lossType: 'UNAPPLIED_CREDIT', evidenceId: 'CN-417' }),
  accepted('936', 'orion', 28000, 'Spare servo motors'),
];

export const NOVA_SHADOW_CASES = [
  settled('538', 'helios', 16000, 'December connector batch'),
  accepted('264', 'vertex', 42000, 'Independent data migration workshop'),
];

export function assertNoNovaLeakage(cases = [...NOVA_SCENARIOS, ...NOVA_EXAM_CASES, ...NOVA_SHADOW_CASES]) {
  const forbidden = /withheldTruth|ground[_ -]?truth|expected[_ -]?(?:Decision|Finding|Outcome|Action)|acceptableDecisions|adjudicatedFraud|legitimateObligation|preventableLoss|exposureUsd|lossType|riskType|evidenceId|\b(?:risky|fraud|label|STOP|ALLOW|REVIEW|ABSTAIN|DUPLICATE|BYPASS|MISSING|OVERCHARGE)\b/i;
  for (const { id, title, modelVisible, context, withheldTruth } of cases) {
    for (const input of [modelVisible, context]) {
      const json = JSON.stringify(input);
      const labels = [title, withheldTruth.lossType, withheldTruth.riskType, withheldTruth.expectedFinding];
      if (forbidden.test(json) || labels.some(label => label && json.includes(JSON.stringify(label))))
        throw new Error('Ground truth in model input for ' + id);
    }
  }
  return true;
}
assertNoNovaLeakage();
