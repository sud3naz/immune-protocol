import { verifyTraces } from "./src/trace.ts";
import {
  verifyExams,
  verifyLimitVote,
  practice,
  replay,
  verifyBytecode,
} from "./src/replay.ts";
import { premium } from "./src/rewards.ts";
import trial from "./site/trial.json";
import n from "./site/net.json";
import tx from "./site/receipts.json";
const $ = (id) => document.getElementById(id);
const put = (id, x) => ($(id).textContent = x);
const xlm = (x) =>
  (Number(x) / 1e7).toLocaleString("tr-TR", { maximumFractionDigits: 7 }) +
  " XLM";
const short = (x) => x.slice(0, 6) + "…" + x.slice(-4);

function explore(name, url) {
  const a = document.createElement("a");
  a.href = url;
  a.textContent = name + " ↗";
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}
export function initProof(link) {
  const transaction = (name, hash) => link(name, "tx/" + hash);
  async function verify() {
    $("recheck").disabled = true;
    $("evaluate").disabled = true;
    $("scenario").hidden = true;
    put("practiceScore", "");
    $("weight").disabled = $("restore").disabled = true;
    put("proofState", "Kaynaklar, ağırlıklar ve imzalı yanıtlar okunuyor…");
    try {
      const [proof, builds] = await Promise.all([
        verifyExams(n, 3, trial.account),
        verifyBytecode(n),
      ]);
      const note = await (await fetch("linear-vote.json")).json();
      const vote = await verifyLimitVote(
        n,
        trial.account,
        proof.model,
        4,
        note.evidence,
      );
      const { weights, rounds } = proof;
      const correct = rounds.reduce((s, r) => s + r.correct, 0);
      put(
        "proofState",
        "Testnet kaydı doğrulandı · " +
          proof.ledger +
          " numaralı defterde okunan sertifika, iki sınav ve kasa oyu ile eşleşiyor.",
      );
      put("bound", "Sabit model · " + short(proof.model));
      put("checked", correct + " / 40 doğru · Koruyucu kabul edildi");
      put(
        "seatVote",
        "G" +
          (vote.seat + 1) +
          " · " +
          xlm(vote.amount) +
          " için DURDUR · " +
          vote.score +
          " puan, eşik " +
          vote.threshold,
      );
      $("modelLinks").replaceChildren(
        transaction("Sabitleme", trial.bind.hash),
        transaction("Sertifika", trial.cert.hash),
        transaction("Kabul", tx["admit-" + trial.account]),
        transaction("Oy", note.vote.hash),
        explore("Oy verisi", "linear-vote.json"),
      );
      const links = builds.map((b, i) =>
        link(
          ["Kasa", "Havuz", "Doğrulayıcı"][i] + " · " + short(b.hash),
          "contract/" + b.address,
        ),
      );
      for (const i of [3, 4]) {
        for (const j of [0, 1])
          links.push(
            transaction(
              i + " · " + short(proof.authors[j]),
              trial["publish" + i + j].hash,
            ),
            transaction(
              i + " · Açılış " + (j + 1),
              trial["reveal" + i + j].hash,
            ),
          );
        links.push(
          transaction(i + " · Yanıt", trial["seal" + i].hash),
          transaction(i + " · Anahtar", tx["key" + i]),
          transaction(i + " · Puan", trial["open" + i].hash),
        );
      }
      $("roundLinks").replaceChildren(...links);
      function render() {
        const w = [...weights];
        w[0] = Number($("weight").value);
        put("weightVal", w[0]);
        let changed = 0;
        $("matrix").replaceChildren(
          ...rounds.map((r) => {
            const row = document.createElement("div");
            const items = replay(w, r.rows);
            for (const start of [0, 10]) {
              const group = document.createElement("span");
              items.slice(start, start + 10).forEach((x, j) => {
                const cell = document.createElement("i"),
                  diff = x.stop !== !!(r.mask & (1 << (start + j)));
                if (diff) {
                  cell.className = "diff";
                  changed++;
                }
                cell.title =
                  "Tur " +
                  r.id +
                  " · Vaka " +
                  (start + j + 1) +
                  " · " +
                  (x.stop ? "Durdur" : "İzin ver") +
                  " · " +
                  x.score +
                  " puan";
                group.append(cell);
              });
              row.append(group);
            }
            return row;
          }),
        );
        put("matches", 40 - changed + " / 40 EŞLEŞME");
        $("scenario").hidden = w[0] === weights[0];
        $("scenario").textContent =
          "Yerel karşılaştırma · Ağırlık " +
          w[0] +
          " / Eşik " +
          weights[5] +
          ". Sertifikalı değer " +
          weights[0] +
          ".";
        put(
          "delta",
          w[0] === weights[0]
            ? "Üst satır 3. tur, alt satır 4. tur. Ağırlığı düşürerek kararlardaki değişimi gör."
            : "Yerel deneme · " +
                changed +
                " karar farklı. Turuncu hücreler değişti. Zincirdeki kayıt aynı kaldı.",
        );
      }
      $("tryForm").onsubmit = (e) => {
        e.preventDefault();
        if ($("evaluate").disabled) return;
        try {
          const scores = practice(JSON.parse($("customWeights").value), rounds);
          const total = scores.reduce((sum, r) => sum + r.risk + r.safe, 0);
          put(
            "practiceScore",
            total +
              " / 40 doğru · " +
              (scores.every((r) => r.pass)
                ? "Her iki turda da hedefe ulaştın."
                : "En az bir grupta hedefin altındasın.") +
              " " +
              scores
                .map(
                  (r) =>
                    r.id +
                    ". turda riskli " +
                    r.risk +
                    "/10, normal " +
                    r.safe +
                    "/10.",
                )
                .join(" "),
          );
        } catch {
          put(
            "practiceScore",
            "Örnekteki gibi köşeli parantez içinde altı tam sayı gir. Ağırlıklar 0–255, eşik 1–255 olmalı.",
          );
        }
      };
      $("evaluate").disabled = false;
      $("weight").oninput = render;
      $("restore").onclick = () => {
        $("weight").value = weights[0];
        render();
      };
      $("restore").onclick();
      $("weight").disabled = $("restore").disabled = false;
    } catch (e) {
      console.warn(e.message);
      put("proofState", "Canlı kayıtlar doğrulanamadı. Yeniden dene.");
      for (const id of ["bound", "checked", "seatVote", "matches", "delta"])
        put(id, "—");
      for (const id of ["matrix", "modelLinks", "roundLinks"])
        $(id).replaceChildren();
    } finally {
      $("recheck").disabled = false;
    }
  }
  const state = {
    Ineligible: "Prim yok",
    Review: "Hakemlerde",
    Notice: "İtiraz süresi",
    Dispute: "İtiraz edildi",
    Denied: "Reddedildi",
    Final: "Kesinleşti",
    AwaitingReview: "İnceleme bekliyor",
    MissingReports: "Eksik rapor",
  };
  async function loadFunds() {
    $("fundRefresh").disabled = true;
    put("fundState", "Kasa ve prim sözleşmeleri okunuyor…");
    try {
      await verifyBytecode(n);
      const links = [
        link("Prim sözleşmesi", "contract/" + n.arenaRewards),
        explore("Denetim kaydı", "audit-v6.json"),
      ];
      for (const id of [2, 3]) {
        const tag = id === 2 ? "p5" : "p6";
        const [data, audit, ...notes] = await Promise.all([
          premium(n, id),
          ...[tag + "audit", ...[0, 2, 3].map((i) => tag + "note" + i)].map(
            (file) => fetch(file + ".json").then((r) => r.json()),
          ),
        ]);
        await verifyTraces(n, data, audit, notes);
        for (const seat of [0, 2, 3])
          links.push(
            explore(
              "Talep " + id + " · G" + (seat + 1) + " gerekçesi",
              tag + "note" + seat + ".json",
            ),
          );
        const [a, b] = data.reports;
        if (a.reference !== b.reference || a.held !== b.held)
          throw Error("Conflicting traces");
        const due =
          ["Notice", "Dispute", "Review"].includes(data.status) &&
          data.observedAt >= data.until;
        put(
          "p" + id + "status",
          due ? "Kapatma bekliyor" : (state[data.status] ?? "Beklemede"),
        );
        put(
          "p" + id + "flow",
          xlm(a.reference) + " → " + xlm(a.held) + " çıkış",
        );
        $("p" + id + "links").replaceChildren(
          transaction("Ödeme girişimi", tx[tag + "settle"]),
          transaction("Rapor A", tx[tag + "attest0"]),
          transaction("Rapor B", tx[tag + "attest1"]),
          explore("Veri", tag + "audit.json"),
        );
        if (id === 3) {
          const details = ["İki rapor da 0,04 XLM çıkış öngördü."];
          if (data.award !== null)
            details.push(
              "Net tutar " +
                xlm(data.loss) +
                " × %3. Prim " +
                xlm(data.award) +
                ".",
            );
          if (due)
            details.push(
              "Süre doldu. Ödeme için sözleşmenin son kararı gerekiyor.",
            );
          else if (data.status === "Notice" || data.status === "Dispute")
            details.push(
              (data.status === "Notice"
                ? "Son itiraz zamanı "
                : "İtiraz incelemesinin sonu ") +
                new Date(data.until * 1000).toLocaleString("tr-TR", {
                  timeZone: "Europe/Istanbul",
                }) +
                " TSİ.",
            );
          if (data.status === "Final")
            details.push(
              data.shares.filter((x) => x.paid).length +
                " / " +
                data.shares.length +
                " pay ödendi.",
            );
          put("p3detail", details.join(" "));
          const shares = data.shares.map((part) => {
            const row = document.createElement("div");
            row.append(
              "G" + (part.seat + 1) + " · ",
              link(short(part.account), "account/" + part.account),
              " · " +
                xlm(part.amount) +
                " · " +
                (part.paid
                  ? "Ödendi"
                  : data.status === "Final"
                    ? "Tahsil edilebilir"
                    : due
                      ? "Kapatma bekliyor"
                      : data.status === "Notice"
                        ? "İtiraz sürecinde"
                        : state[data.status]),
            );
            return row;
          });
          $("shares").replaceChildren(...shares);

          for (const [key, title] of [
            ["p6submit", "Başvuru"],
            ["p6judge0", "1. onay"],
            ["p6judge1", "2. onay"],
            ["p6judge2", "3. onay"],
            ["p6close", "Kesinleşme"],
          ])
            if (tx[key]) links.push(transaction(title, tx[key]));
          put("free", xlm(data.free));
          put("locked", xlm(data.locked));
          put("paid", xlm(data.paid));
          put(
            "fundState",
            "Stellar Testnet · Defter " +
              data.ledger +
              " · Soldaki tutar korumasız senaryoyu, sağdaki tutar kasanın gerçek çıkışını gösterir." +
              (data.award && data.shares.length
                ? " Üç payın her biri " + xlm(data.shares[0].amount) + "."
                : ""),
          );
        }
      }
      $("fundLinks").replaceChildren(...links);
    } catch (e) {
      console.warn(e.message);
      for (const id of [
        "p2status",
        "p3status",
        "p2flow",
        "p3flow",
        "p3detail",
        "free",
        "locked",
        "paid",
      ])
        put(id, "—");
      for (const id of ["p2links", "p3links", "shares"])
        $(id).replaceChildren();
      $("fundLinks").replaceChildren();
      put("fundState", "Raporlar doğrulanamadı. Havuzu yeniden yükle.");
    } finally {
      $("fundRefresh").disabled = false;
    }
  }
  $("recheck").onclick = verify;
  $("fundRefresh").onclick = loadFunds;
  verify().then(loadFunds);
}
