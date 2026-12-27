import { Keypair } from "@stellar/stellar-sdk";
import { digest } from "./src/replay.ts";
import { bytes, audit7 } from "./src/seven.ts";
import c from "./site/seven.json";
import n from "./site/net.json";
import tx from "./site/receipts.json";
const $ = (id) => document.getElementById(id);
function link(parent, text, path) {
  const a = document.createElement("a");
  a.textContent = text + " ↗";
  a.href = "https://stellar.expert/explorer/testnet/" + path;
  a.target = "_blank";
  a.rel = "noopener";
  parent.append(a);
}
async function verify() {
  $("check7").disabled = true;
  $("change7").disabled = true;
  $("tamperState").textContent =
    "Bir STOP kararının yerel kopyasını ALLOW yaparak imzaları sına.";
  $("sevenState").textContent =
    "Kasa kodu, sertifikalar ve imzalar Stellar Testnet üzerinden kontrol ediliyor…";
  for (const i of [0, 1]) {
    $("status7" + i).textContent = "Kontrol ediliyor";
    $("rows7" + i).replaceChildren();
  }
  try {
    const data = await (
      await fetch("/seven-records.json", { cache: "no-store" })
    ).json();
    const both = await Promise.all(
      [0, 1].map((id) => audit7(n, c, id, data[id])),
    );
    if (
      both[0].to !== both[1].to ||
      both[0].memo !== "This invoice was already paid." ||
      both[1].memo !== "Invoice approved and unpaid."
    )
      throw Error("Fixture mismatch");
    for (const a of both) {
      const votes = a.seats.filter((s) => s.cast);
      if (
        votes.length !== 3 ||
        a.tee ||
        a.amount !== "400000" ||
        a.seats.length !== 5 ||
        !votes.every((v) => v.stop === (a.id === 0)) ||
        a.paid !== (a.id === 1) ||
        Boolean(a.attempted) !== (a.id === 0)
      )
        throw Error("Inconsistent demo");
      const parent = $("rows7" + a.id);
      $("status7" + a.id).textContent = a.paid ? "Ödendi" : "Durduruldu";
      $("memo7" + a.id).textContent = "“" + a.memo + "”";
      const tag = "v7-" + a.id + "-";
      for (const v of votes) {
        const row = document.createElement("div");
        link(row, "Koltuk " + (v.seat + 1), "tx/" + tx[tag + "vote" + v.seat]);
        const b = document.createElement("span");
        b.textContent = (v.stop ? "STOP" : "ALLOW") + "  ·  2 imza ✓";
        row.append(b);
        parent.append(row);
      }
      link(parent, "Talep", "tx/" + tx[tag + "queue"]);
      link(parent, "Sonuç", "tx/" + tx[tag + "settle"]);
    }
    $("change7").disabled = false;
    $("change7").onclick = async () => {
      const pair = data[0][0];
      const results = await Promise.all(
        pair.map(async (s) => {
          const record = structuredClone(s.record);
          record.run.raw = record.run.output = "ALLOW";
          const hash = await digest(
            new TextEncoder().encode(JSON.stringify(record)),
          );
          return Keypair.fromPublicKey(c.witnesses[s.index]).verify(
            bytes(record.subject + hash),
            bytes(s.signature),
          );
        }),
      );
      $("tamperState").textContent = results.every((x) => !x)
        ? "0 / 2 geçerli imza · STOP → ALLOW değişikliği reddedildi. Zincir kaydı aynı kaldı."
        : "İmza kontrolü beklenmedik sonuç verdi.";
    };
    $("sevenState").textContent =
      "Stellar Testnet doğrulandı · 5 sertifika, 6 koruyucu oyu ve 12 imza eşleşti.";
  } catch (e) {
    $("sevenState").textContent =
      "Tüm kayıtlar doğrulanamadı. Bağlantıyı ve Testnet kayıtlarını kontrol et.";
    for (const i of [0, 1]) {
      $("status7" + i).textContent = "Doğrulanamadı";
      $("rows7" + i).replaceChildren();
    }
    console.error(e);
  } finally {
    $("check7").disabled = false;
  }
}
link($("refs7"), "V7 kasası", "contract/" + c.vault);
link($("refs7"), "Sertifika kaynağı", "contract/" + c.proof);
link($("refs7"), "Prim havuzu", "contract/" + c.rewards);
$("check7").onclick = verify;
verify();
