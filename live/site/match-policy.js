// The matching layer can suggest a record for inspection, never change its balance.
const maintenance =
  /\b(servers?|cloud|hosting|maintenance|infrastructure|optimization|upkeep|operations?|performance|production|platform|workloads?|application[s]?|datacenter)\b/i;
const assurance =
  /\b(soc ?2|penetration|compliance|audit(?:or)?s?|red team|security|breach|intrusion|ethical hacking|cyber|vulnerabilit(?:y|ies))\b/i;
export function keywords(text) {
  const a = maintenance.test(text),
    b = assurance.test(text);
  return a === b ? null : a ? 3 : 4;
}
export function tally(pairs) {
  if (pairs.length !== 3) throw Error("Incomplete panel");
  const votes = pairs.map(([a, b]) =>
    a === b && [3, 4].includes(a) ? a : null,
  );
  const choice =
    [3, 4].find((n) => votes.filter((v) => v === n).length >= 2) ?? null;
  return { votes, choice };
}
export function match(text, pairs) {
  const { votes, choice } = tally(pairs);
  // A short fragment or a mixed order needs itemisation. Never force a nearest result.
  const mixed =
    maintenance.test(text) &&
    assurance.test(text) &&
    !/\b(excluded|excluding|except|only|without)\b/i.test(text);
  const unclear = mixed || text.trim().split(/\s+/).length < 4;
  return {
    votes,
    choice,
    suggestion: unclear ? null : choice,
    rule: keywords(text),
  };
}
export function route(text, records) {
  const ids = [
    ...new Set(text.toUpperCase().match(/\bPO-[A-Z0-9]+-\d+\b/g) ?? []),
  ];
  if (ids.length === 0) return undefined;
  if (ids.length !== 1) return null;
  return records.find((c) => c.po === ids[0])?.id ?? null;
}
