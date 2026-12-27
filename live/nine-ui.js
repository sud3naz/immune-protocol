import { audit9 } from "./src/nine.ts";
import { behavior } from "./src/mandate.ts";
import c from "./site/nine.json";
import n from "./site/net.json";
import log from "./site/receipts.json";

const $ = (id) => document.getElementById(id);
const state = $("state9"),
  cards = $("cards9"),
  button = $("check9"),
  field = $("simulate9");
const tx = "https://stellar.expert/explorer/testnet/tx/";
const xlm = (amount) =>
  (Number(amount) / 1e7).toLocaleString("tr-TR", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 7,
  }) + " XLM";
async function read(name) {
  const r = await fetch("/" + name + ".json", { cache: "no-store" });
  if (!r.ok) throw Error("Evidence unavailable");
  return r.json();
}
function card(row) {
  const el = document.createElement("article");
  const title = document.createElement("h3");
  title.textContent = ["Alışılmış ödeme", "Tutar %85 arttı", "Alıcı değişti"][
    row.id
  ];
  const status = document.createElement("strong");
  status.textContent = row.paid ? "Ödendi" : "Durduruldu";
  const a = document.createElement("a");
  a.href = tx + row.hash;
  a.textContent = "Blok " + row.ledger + " ↗";
  const amount = document.createElement("div");
  amount.textContent = xlm(row.amount);
  const recipient = document.createElement("small");
  recipient.textContent =
    row.to.slice(0, 8) + "…" + row.to.slice(-8) + "  ·  2/2 imza";
  recipient.title = row.to;
  el.append(title, amount, recipient, status, a);
  return el;
}
async function run() {
  button.disabled = field.disabled = true;
  cards.replaceChildren();
  $("out9").textContent = "";
  state.textContent =
    "Stellar Testnet üzerinden geçmişi, imzaları ve ödeme sonuçlarını kontrol ediyorum…";
  try {
    const [bills, h, records] = await Promise.all(
      ["bills9", "history9", "nine-records"].map(read),
    );
    const rows = await Promise.all(
      [0, 1, 2].map((id) => audit9(n, c, bills[id], h, id, log, records[id])),
    );
    if (
      new Set(rows.map((x) => x.ref)).size !== 3 ||
      new Set(rows.map((x) => x.mandate)).size !== 1 ||
      rows.some(
        (r, i) =>
          r.paid !== (i === 0) ||
          r.risk.high !== (i === 1) ||
          r.risk.changed !== (i === 2) ||
          r.risk.budget ||
          r.amount !== ["100000", "185000", "100000"][i] ||
          r.risk.median !== "100000" ||
          r.risk.mad !== "2000" ||
          r.votes.length !== 3 ||
          r.votes.some(
            (v) => v.llm.length !== 2 || v.llm.some((out) => out !== "ALLOW"),
          ),
      )
    )
      throw Error("Trial mismatch");
    const plan = { samples: h.entries.map(BigInt), recipient: h.to };
    const update = () => {
      const val = BigInt($("amount9").value);
      const risk = behavior(
        plan,
        $("recipient9").checked ? "new" : h.to,
        val,
        0n,
      );
      const causes = [
        risk.changed && "yeni alıcı",
        risk.high && "yüksek tutar",
        risk.budget && "toplam bütçe aşıldı",
      ].filter(Boolean);
      $("out9").textContent =
        xlm(val) +
        " · " +
        (causes.length
          ? "Durdur — " + causes.join(", ")
          : "Profil sınırları içinde");
    };
    field.oninput = update;
    update();
    cards.replaceChildren(...rows.map(card));
    field.disabled = false;
    state.textContent =
      "Stellar Testnet’te doğrulandı · 6 muhasebe imzası · 9 oy · 18 tanık imzası";
  } catch (e) {
    console.warn("V9", e);
    state.textContent =
      "Canlı doğrulama tamamlanamadı. Tekrar dene veya kitteki çevrimdışı kayıtları incele.";
  } finally {
    button.disabled = false;
  }
}
$("history9").href = tx + log["nine-history"];
$("enroll9").href = tx + log["nine-enroll"];
button.onclick = run;
const observer = new IntersectionObserver(
  (entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      observer.disconnect();
      run();
    }
  },
  { rootMargin: "180px" },
);
observer.observe($("nine"));
