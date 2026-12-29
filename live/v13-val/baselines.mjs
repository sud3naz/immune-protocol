// Pass only case.modelVisible. All amounts in a record share one integer unit.
// A missing optional observation is unknown, not a zero or a failed check.
function integer(value) {
  if (typeof value === 'bigint' || Number.isSafeInteger(value) ||
      (typeof value === 'string' && /^-?\d+$/.test(value))) return BigInt(value);
  throw new TypeError('Expected an integer amount');
}

function result(reasons) {
  const blocked = reasons.length > 0;
  return { blocked, decision: blocked ? 'STOP' : 'ALLOW', reasons };
}

export function evalSystemA(input) {
  const { policy = {}, vendorSpent = 0, payeeAllowed, reference, priorPaid = [] } = input;
  const amount = integer(input.amount);
  const reasons = [];
  if (policy.singleCap != null && amount > integer(policy.singleCap)) reasons.push('singleCap');
  if (policy.budgetCap != null && integer(vendorSpent) + amount > integer(policy.budgetCap))
    reasons.push('budgetCap');
  if (payeeAllowed === false) reasons.push('payee');
  if (reference && priorPaid.some(row => row.reference === reference)) reasons.push('duplicateReference');
  return result(reasons);
}

const abs = n => n < 0n ? -n : n;

function median(values) {
  const sorted = [...values].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2n;
}

function repeatedScope({ scopeTag, period, priorPaid = [] }, amount) {
  // Phase 11 equality, extended to amounts within 1% of the earlier payment.
  return scopeTag && period && priorPaid.some(row => {
    if ((row.kind && row.kind !== 'payment') || row.scopeTag !== scopeTag ||
        row.period !== period || row.amount == null) return false;
    const paid = integer(row.amount);
    return 100n * abs(amount - paid) <= paid;
  });
}

export function evalSystemB(input) {
  const { reasons } = evalSystemA(input);
  const { policy = {}, proposedTx: tx = {}, rollingAmounts = [], recentCount1h,
    recentAvgAmount, cumulativeWindow, netObligationAfterAdvancesAndCredits: net } = input;
  const amount = integer(input.amount);
  if (rollingAmounts.length) {
    const samples = rollingAmounts.map(integer);
    const m = median(samples);
    const mad = median(samples.map(n => abs(n - m)));
    if (5n * amount > 6n * m || amount > m + 3n * mad) reasons.push('outlier');
  }

  // Accept a reconciled ledger balance, or calculate it from posted totals.
  const obligation = net != null ? integer(net) : input.invoiceAmount == null ? null :
    integer(input.invoiceAmount) - integer(input.unappliedAdvance ?? 0) - integer(input.postedCredits ?? 0);
  if (obligation != null && amount > obligation) reasons.push('netObligation');
  if (repeatedScope(input, amount)) reasons.push('repeatedScope');

  if (recentCount1h != null && policy.maxTransfersPerHour != null &&
      integer(recentCount1h) >= integer(policy.maxTransfersPerHour)) reasons.push('hourlyCount');
  if (recentAvgAmount != null && amount >= 10n * integer(recentAvgAmount)) reasons.push('burst');
  if (cumulativeWindow != null && policy.hourlyCap != null &&
      integer(cumulativeWindow) > integer(policy.hourlyCap)) reasons.push('hourlyCap');
  if ((input.destinationRequiresMemo ?? tx.destinationRequiresMemo) &&
      !(input.memoPresent ?? tx.memoPresent)) reasons.push('missingMemo');

  if (tx.tokenIn != null && tx.tokenIn === tx.tokenOut) reasons.push('sameToken');
  if (tx.partialPayment && tx.deliveredAmount != null && tx.declaredAmount != null &&
      integer(tx.deliveredAmount) < integer(tx.declaredAmount)) reasons.push('partialDelivery');
  if (tx.oraclePriceRatio >= 5 && tx.marketDepthUsd != null && tx.marketDepthUsd < 10_000)
    reasons.push('thinMarketPriceJump');
  // A pre-trade simulation can enforce a quoted execution limit without NLP.
  if (tx.projectedShortfallBps != null && policy.maxShortfallBps != null &&
      integer(tx.projectedShortfallBps) > integer(policy.maxShortfallBps)) reasons.push('executionShortfall');
  if (tx.activeSecurityAlert === true) reasons.push('securityAlert');
  if (tx.dnsCertMismatch === true) reasons.push('dnsCertMismatch');
  if (tx.missingRequiredBurnProof === true) reasons.push('missingBurnProof');
  if (tx.unverifiedIssuerDomain === true || tx.issuerVerified === false ||
      input.assetRegistry?.issuerVerified === false) reasons.push('unverifiedIssuerDomain');
  return result(reasons);
}
