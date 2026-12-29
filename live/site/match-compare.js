// Training examples are the development labels and the PO descriptions only.
// Tf-idf cosine over character trigrams, with leave-one-out threshold selection.
function grams(text) {
  const keys = new Map();
  for (const token of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const word = " " + token + " ";
    for (let i = 0; i + 3 <= word.length; i++) {
      const k = word.slice(i, i + 3);
      keys.set(k, (keys.get(k) ?? 0) + 1);
    }
  }
  return keys;
}
function nearest(text, library) {
  const counts = library.map((r) => grams(r.text));
  const idf = new Map();
  for (const m of counts)
    for (const k of m.keys()) idf.set(k, (idf.get(k) ?? 0) + 1);
  function norm(m) {
    let sum = 0;
    for (const [k, n] of m) {
      const weight =
        n * (1 + Math.log((1 + counts.length) / (1 + (idf.get(k) ?? 0))));
      m.set(k, weight);
      sum += weight * weight;
    }
    return Math.sqrt(sum) || 1;
  }
  const query = grams(text),
    d = norm(query);
  let best = 0,
    choice = null;
  counts.forEach((m, i) => {
    const length = norm(m);
    let dot = 0;
    for (const [k, x] of query) dot += x * (m.get(k) ?? 0);
    const similarity = dot / (d * length);
    if (similarity > best) {
      best = similarity;
      choice = library[i].expected;
    }
  });
  return { best, choice };
}
export function compare(dev, services, validation) {
  const library = [...dev, ...services];
  const training = dev.map((r, i) => ({
    ...nearest(
      r.text,
      library.filter((_, j) => i !== j),
    ),
    expected: r.expected,
  }));
  let threshold = 0,
    accuracy = -1;
  for (let t = 0; t <= 100; t++) {
    const right = training.filter(
      (r) => (r.best >= t / 100 ? r.choice : null) === r.expected,
    ).length;
    if (right > accuracy) {
      threshold = t / 100;
      accuracy = right;
    }
  }
  const scores = { right: 0, wrong: 0, missed: 0, abstained: 0 };
  const predictions = validation.map((r) => {
    const { best, choice } = nearest(r.text, library);
    const v = best >= threshold ? choice : null;
    if (v === null) scores[r.expected === null ? "abstained" : "missed"]++;
    else scores[r.expected === v ? "right" : "wrong"]++;
    return v;
  });
  return { threshold, scores, predictions };
}
