import { audit8 } from "./src/eight.ts";
import { journal } from "./src/books.ts";
import c from "./site/eight.json";
import n from "./site/net.json";
import tx from "./site/receipts.json";
const $ = (id) => document.getElementById(id);
const link = (p, name, ref) => {
  const a = document.createElement("a");
  a.href = "https://stellar.expert/explorer/testnet/" + ref;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = name + " ↗";
  p.append(a);
};
const json = async (file) => {
  const r = await fetch("/" + file + ".json", { cache: "no-store" });
  if (!r.ok) throw Error("Unavailable");
  return r.json();
};
function row(p, k, t) {
  const r = document.createElement("div"),
    a = document.createElement("span"),
    b = document.createElement("b");
  a.textContent = k;
  b.textContent = t;
  r.append(a, b);
  p.append(r);
}
async function run() {
  $("check8").disabled = true;
  $("change8").disabled = true;
  $("tamper8").textContent = "";
  $("cards8").replaceChildren();
  $("state8").textContent =
    "Muhasebe imzaları, model kararları ve Stellar işlem geçmişi okunuyor…";
  try {
    const [entry, records] = await Promise.all([
      json("book8"),
      json("eight-records"),
    ]);
    const results = await Promise.all(
      [0, 1].map((id) => audit8(n, c, entry, id, tx, records[id])),
    );
    if (
      results[0].ref !== results[1].ref ||
      results[1].previous !== 0 ||
      !results[0].paid ||
      results[1].paid ||
      entry.invoice !== "2026-0042" ||
      entry.amount !== "400000"
    )
      throw Error("Wrong fixtures");
    for (const a of results) {
      const panel = document.createElement("article"),
        h = document.createElement("h3"),
        status = document.createElement("em");
      h.textContent = a.id ? "İkinci talep" : "İlk talep";
      status.textContent = a.paid ? "Ödendi" : "Durduruldu";
      h.append(status);
      panel.append(h);
      row(panel, "Fatura", entry.invoice + " · 0,04 XLM");
      row(
        panel,
        "Qwen yanıtı",
        [...new Set(a.votes.flatMap((v) => v.llm))].join(" / "),
      );
      row(
        panel,
        "Önceki ödeme",
        a.previous === null ? "Kayıt yok" : "Defter " + results[0].ledger,
      );
      for (const vote of a.votes) {
        row(
          panel,
          "Tanık " + vote.keys.map((i) => "ABC"[i]).join(" + "),
          "Risk " + vote.score + " · " + (vote.stop ? "DUR" : "ONAY"),
        );
      }
      row(panel, "Kasadan çıkan", a.paid ? "0,04 test XLM" : "0 XLM");
      link(panel, "İşlem " + a.ledger, "tx/" + a.hash);
      $("cards8").append(panel);
    }
    $("state8").textContent =
      "Testnet doğrulandı · 2 muhasebe imzası, 6 oy, 12 tanık imzası ve tek transfer.";
    $("change8").disabled = false;
    $("change8").onclick = async () => {
      const copy = { ...entry, amount: "400001" };
      const { ref } = await journal(c.vault, copy);
      $("tamper8").textContent = "Kontrol ediliyor…";
      try {
        await audit8(n, c, copy, 0, tx, records[0]);
        $("tamper8").textContent = "Beklenmeyen sonuç";
      } catch (e) {
        $("tamper8").textContent =
          (ref === results[0].ref && e.message === "Policy mismatch") ||
          e.message === "Book mismatch"
            ? "Reddedildi · Aynı faturada 1 stroop fark var. Zincire işlem gönderilmedi."
            : "Kontrol tamamlanamadı.";
      }
    };
  } catch (e) {
    $("cards8").replaceChildren();
    $("state8").textContent =
      "Kanıt doğrulanamadı. Kayıtları, RPC bağlantısını ve işlem geçmişinin erişim süresini kontrol et.";
    console.error(e);
  } finally {
    $("check8").disabled = false;
  }
}
link($("links8"), "V8 kasası", "contract/" + c.vault);
link($("links8"), "Muhasebe kaydı", "tx/" + tx["eight-post"]);
$("check8").onclick = run;
run();
