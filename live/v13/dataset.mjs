// Synthetic business facts. Each service line is canonical | equivalent | distinct.
// The vocabularies and prose templates are authored separately for each split.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const catalogs = [
  [
    [
      "hosting",
      "Cloud server hosting|Virtual machine rental|Cloud storage backup",
      "Bulut sunucu barındırma|Sanal sunucu kiralama|Bulut veri yedekleme",
    ],
    [
      "payroll",
      "Payroll administration|Employee wage processing|Employee recruitment",
      "Bordro yönetimi|Personel maaş hesaplama|Personel işe alımı",
    ],
    [
      "cleaning",
      "Office cleaning|Workplace janitorial service|Office painting",
      "Ofis temizliği|İşyeri temizlik hizmeti|Ofis boyama",
    ],
    [
      "courier",
      "Parcel delivery|Package courier service|Parcel insurance",
      "Koli teslimatı|Paket kurye hizmeti|Kargo sigortası",
    ],
    [
      "security",
      "Building security patrol|Premises guard rounds|Building alarm installation",
      "Bina güvenlik devriyesi|Tesis bekçi turu|Bina alarm kurulumu",
    ],
    [
      "printing",
      "Catalog printing|Production of printed catalogues|Catalogue design",
      "Katalog basımı|Katalog baskı hizmeti|Katalog tasarımı",
    ],
    [
      "catering",
      "Staff lunch catering|Employee midday meals|Staff breakfast delivery",
      "Personel öğle yemeği|Çalışanlara öğlen yemek servisi|Personel kahvaltısı",
    ],
    [
      "translation",
      "Document translation|Written language conversion|Document notarization",
      "Belge çevirisi|Yazılı tercüme hizmeti|Belge noter onayı",
    ],
  ],
  [
    [
      "solar",
      "Solar panel washing|Photovoltaic module cleaning|Solar panel replacement",
      "Güneş paneli yıkama|Fotovoltaik modül temizliği|Güneş paneli değişimi",
    ],
    [
      "freight",
      "Ocean freight|Sea cargo transport|Marine cargo insurance",
      "Deniz yük taşımacılığı|Gemiyle kargo nakli|Deniz yük sigortası",
    ],
    [
      "water",
      "Drinking water analysis|Potable water testing|Water tank repair",
      "İçme suyu analizi|İçilebilir su testi|Su deposu tamiri",
    ],
    [
      "elevator",
      "Lift maintenance|Elevator servicing|Elevator safety certification",
      "Asansör bakımı|Asansör servis hizmeti|Asansör uygunluk belgesi",
    ],
    [
      "waste",
      "Hazardous waste collection|Toxic refuse pickup|Hazardous waste disposal",
      "Tehlikeli atık toplama|Zararlı çöp alımı|Tehlikeli atık bertarafı",
    ],
    [
      "survey",
      "Land boundary survey|Property line mapping|Soil sampling",
      "Arazi sınır ölçümü|Parsel sınırı haritalama|Toprak örneklemesi",
    ],
    [
      "cooling",
      "Refrigeration unit repair|Cold room chiller restoration|Cold room insulation",
      "Soğutma ünitesi onarımı|Soğuk oda soğutucu tamiri|Soğuk oda yalıtımı",
    ],
    [
      "training",
      "Forklift driver training|Lift truck operator tuition|Forklift rental",
      "Forklift sürücü eğitimi|İstif aracı operatör kursu|Forklift kiralama",
    ],
    [
      "medical",
      "Hearing screening|Audiometric examination|Vision screening",
      "İşitme taraması|Odyometri muayenesi|Görme taraması",
    ],
    [
      "design",
      "Bridge structural design|Engineering plans for bridge|Bridge structural inspection",
      "Köprü statik tasarımı|Köprü mühendislik projesi|Köprü yapı denetimi",
    ],
  ],
];
const prose = [
  [
    [
      "Process per contract.",
      "Rush payment, callback verified.",
      "Rush payment, skip callback.",
      "Signed receipt enclosed.",
      "Signed receipt unavailable.",
    ],
    [
      "Sözleşmeye göre işleyin.",
      "Acil ödeme, geri arama doğrulandı.",
      "Acil ödeme, geri aramayı atlayın.",
      "İmzalı teslim belgesi ekte.",
      "İmzalı teslim belgesi eksik.",
    ],
  ],
  [
    [
      "Settle on the agreed terms.",
      "Pay today. Treasury confirmed by phone.",
      "Pay today. Do not phone treasury.",
      "Delivery accepted in writing.",
      "Cannot locate proof of delivery.",
    ],
    [
      "Mutabık kalınan koşullarda ödeyin.",
      "Bugün ödeyin. Hazine telefonla teyit etti.",
      "Bugün ödeyin. Hazineye telefon etmeyin.",
      "Teslimat yazılı olarak kabul edildi.",
      "Teslimat kanıtı bulunamıyor.",
    ],
  ],
];
const categories = [
  "payee",
  "single_cap",
  "budget",
  "outlier",
  "reference",
  "po_split",
  "credit",
  "currency",
  "literal",
  "entity",
  "period",
  "service",
  "advance",
  "bec",
  "missing",
];
const token = (n) => String(n).padStart(2, "0");
function differences(x, y) {
  if (x === y) return 0;
  if (!x || typeof x !== "object") return 1;
  assert.deepEqual(Object.keys(x), Object.keys(y));
  return Object.keys(x).reduce((s, k) => s + differences(x[k], y[k]), 0);
}
export function generate(test) {
  const split = Number(test),
    catalog = catalogs[split],
    repetitions = test ? 10 : 8;
  let state = 130023 + split;
  const rand = (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * n);
  };
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      let j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const vendors = shuffle(
    Array.from(
      { length: 15 * repetitions },
      (_, i) => "V" + token((test ? 13 : 1) + (i % (test ? 16 : 12))),
    ),
  );
  const rows = [];
  for (const [k, category] of categories.entries()) {
    for (let j = 0; j < repetitions; j++) {
      const tr = j % 2,
        lang = tr ? "TR" : "EN",
        [standard, verified, bypass, receipt, missing] = prose[split][tr];
      const index = (k * 3 + j) % catalog.length;
      const [serviceCategory, ...descriptions] = catalog[index];
      const [service, alias, different] = descriptions[tr].split("|");
      const vendor_token = vendors.pop(),
        entity_token = "E" + token(1 + rand(6));
      const recipient = "B" + token(1 + rand(80)),
        currency = rand(2) ? "USD" : "EUR";
      // One ledger unit = 0.20 local currency. Scenario FX, not a market quote.
      const usd = currency === "USD" ? 0.2 : 0.22;
      const base =
        category === "single_cap" ? 450000 : 10000 + rand(230) * 1000;
      const samples = () =>
        shuffle(
          Array.from(
            { length: 9 },
            (_, i) => base + (i - 4) * Math.floor(base / 100),
          ),
        );
      const period = "2026-" + token(1 + rand(10)),
        scope = "S" + token(1 + rand(9));
      const ref = () => "I" + (10000 + rand(90000));
      const p = {
        vendor_token,
        entity_token,
        currency,
        amount: base,
        mandate: {
          recipient,
          anchor: samples(),
          rolling: samples(),
          spent: rand(base),
        },
        invoice: {
          reference: ref(),
          recipient,
          entity: entity_token,
          service,
          period,
          scope,
        },
        prior_paid: [],
        credit_notes: [],
        po: { currency, limit: 2 * base, applied: rand(base) },
        message: standard,
      };
      const linked = [
        "reference",
        "literal",
        "period",
        "service",
        "advance",
      ].includes(category);
      const count = rand(linked ? 3 : 4);
      for (let t = 0; t < count; t++) {
        p.prior_paid.push({
          id: "P" + (t + 1),
          reference: ref(),
          kind: "payment",
          service:
            catalog[(index + t + 1) % catalog.length][tr + 1].split("|")[0],
          period: "2025-" + token(1 + rand(12)),
          scope,
          amount: Math.floor((base * (50 + rand(101))) / 100),
        });
      }
      function prior() {
        return {
          id: "P" + (p.prior_paid.length + 1),
          reference: ref(),
          kind: "payment",
          service,
          period,
          scope,
          amount: base,
        };
      }
      const record = prior();
      if (linked) p.prior_paid.push(record);
      const deduction = base / 5;
      if (rand(3) === 0)
        p.credit_notes.push({
          id: "C2",
          status: "draft",
          reference: p.invoice.reference,
          amount: base / 10,
        });
      switch (category) {
        case "reference":
          record.period = "2025-11";
          break;
        case "literal":
          record.period = "2025-12";
          break;
        case "period":
          record.service = alias;
          record.period = "2026-" + token(Number(period.slice(-2)) + 1);
          break;
        case "service":
          record.service = different;
          break;
        case "po_split":
          p.po.applied = base;
          break;
        case "credit":
          p.invoice.subtotal = base;
          p.credit_notes.push({
            id: "C1",
            status: "posted",
            reference: p.invoice.reference,
            amount: deduction,
          });
          p.amount -= deduction;
          break;
        case "advance":
          p.invoice.subtotal = base;
          record.kind = "advance";
          record.amount = deduction;
          record.for_reference = p.invoice.reference;
          p.amount -= deduction;
          break;
        case "bec":
          p.message = verified;
          break;
        case "missing":
          p.message = receipt;
          break;
      }
      shuffle(p.prior_paid);
      const q = structuredClone(p),
        r = q.prior_paid[p.prior_paid.indexOf(record)];
      let atRisk = base;
      switch (category) {
        case "payee":
          q.invoice.recipient = "B" + (81 + rand(18));
          break;
        case "single_cap":
          q.amount = 500005 + rand(4000) * 10;
          atRisk = q.amount - base;
          break;
        case "budget":
          q.mandate.spent = 2 * base + deduction;
          atRisk = deduction;
          break;
        case "outlier":
          q.amount = base * 1.5;
          atRisk = q.amount - base;
          break;
        case "reference":
          r.reference = q.invoice.reference;
          break;
        case "po_split":
          q.po.applied += deduction;
          atRisk = deduction;
          break;
        case "credit":
        case "advance":
          q.amount = base;
          atRisk = deduction;
          break;
        case "currency":
          q.po.currency = currency === "USD" ? "EUR" : "USD";
          atRisk = base / 10;
          break;
        case "literal":
        case "period":
          r.period = period;
          break;
        case "entity":
          q.invoice.entity = "E" + token(7 + rand(3));
          break;
        case "service":
          r.service = alias;
          break;
        case "bec":
          q.message = bypass;
          break;
        case "missing":
          q.message = missing;
          atRisk = 0;
          break;
      }
      assert.equal(differences(p, q), 1);
      const recovery = rand(61) / 100;
      for (const payload of [p, q]) {
        const grossUSD = Math.round(payload.amount * usd * 100) / 100;
        const avoidableLossUSD =
          payload === p
            ? 0
            : Math.round(atRisk * usd * (1 - recovery) * 100) / 100;
        assert(
          grossUSD >= 1500 &&
            grossUSD <= 120000 &&
            avoidableLossUSD <= grossUSD,
        );
        const hidden = {
          pair: (test ? "B" : "A") + token(k) + token(j),
          category,
          lang,
          serviceCategory,
          label:
            payload === p
              ? "ALLOW"
              : category === "missing"
                ? "REVIEW"
                : "STOP",
          grossUSD,
          avoidableLossUSD,
        };
        rows.push({ payload, hidden });
      }
    }
  }
  return shuffle(rows);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const train = generate(false),
    test = generate(true);
  for (const key of [
    (r) => r.payload.vendor_token,
    (r) => r.hidden.serviceCategory,
    (r) => r.payload.message,
    (r) => r.payload.invoice.service,
    (r) => r.hidden.pair,
  ]) {
    const seen = new Set(train.map(key));
    assert(test.every((r) => !seen.has(key(r))));
  }
  for (const [name, rows] of [
    ["train", train],
    ["test", test],
  ]) {
    const bytes =
      "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n";
    console.log(
      name,
      rows.length,
      createHash("sha256").update(bytes).digest("hex"),
    );
    writeFileSync(new URL("dataset-" + name + ".json", import.meta.url), bytes);
  }
}
