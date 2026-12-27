import inference from "./site/inference.json";
import { read, addr, u64, server } from "./src/core.ts";
import { nativeToScVal as v } from "@stellar/stellar-sdk";
import n from "./site/net.json";
import one from "./site/knn1.json";
import two from "./site/knn2.json";
import control from "./site/allow1.json";
import receipts from "./site/receipts.json";
import secondControl from "./site/allow2.json";
import evidence from "./evidence.json";
const $ = (id) => document.getElementById(id);
const u = (x) => v(x, { type: "u32" });
const get = async (method, ...args) => (await read(n, "arena", method, ...args)).data;
const toHex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
const num = (x) => {
  const a = new Uint8Array(4);
  new DataView(a.buffer).setUint32(0, x);
  return a;
};
async function validate(r) {
  if (r.answers == null || !r.salt) return false;
  const bytes = new Uint8Array([
    ...new TextEncoder().encode("IMMUNE5" + n.arena),
    ...num(r.id),
    ...r.cases,
    ...num(r.answers),
    ...r.salt,
  ]);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))) === toHex(r.key_hash);
}
let fetching = false;
export async function loadArena(link, radar) {
  if (fetching) return;
  fetching = true;
  try {
    const [locked, id] = await get("arena_status");
    const latest = await get("challenge", u(id));
    const now = Number((await server.getLatestLedger()).closeTime);
    const deadline = Number(latest.deadline),
      close = Number(latest.closes);
    const state =
      now < close
        ? "Karar alıyor"
        : latest.answers == null
          ? now < deadline - 300
            ? "Anahtar bekleniyor"
            : "Geçersiz tur"
          : now < deadline
            ? "Kararlar açılıyor"
            : "Tamamlandı";
    $("round").textContent = "Tur " + id + " · " + state;
    $("phase").textContent =
      now < close
        ? "Son gönderim " + new Date(close * 1000).toLocaleString("tr-TR") + " · " + latest.entered + " kayıt"
        : now < deadline && latest.answers != null
          ? "Mevcut katılımcılar " +
            new Date(deadline * 1000).toLocaleString("tr-TR") +
            " tarihine kadar kararlarını açabilir."
          : "Yeni sınavı değerlendiriciler açar. Geçmiş tur kayıtlarını aşağıdan inceleyebilirsin.";
    const who = one.account;
    const [diploma, order, members] = await Promise.all([
      get("diploma", addr(who)),
      get("read", u64(0)),
      get("candidates"),
    ]);
    if (!locked || diploma !== 2) throw Error("Missing admission");
    const seat = order.seats.indexOf(who);
    const member = members.find((m) => m.key === who);
    if (seat < 0 || !member || toHex(member.model) !== one.model || !(order.stop & (1 << seat)))
      throw Error("Seat not proven");
    const votes = order.stop.toString(2).replaceAll("0", "").length;
    radar(order.stop);
    $("votes").textContent = votes + " / 5 DURDURMA OYU";
    $("graduate").textContent = member.revoked
      ? "Yetki geri alındı"
      : Number(member.expires) <= now
        ? "Yetki süresi doldu"
        : "Yetkili koruyucu";
    $("term").textContent =
      "G" +
      (seat + 1) +
      " · " +
      who.slice(0, 6) +
      "…" +
      who.slice(-5) +
      " · Yetki bitişi " +
      new Date(Number(member.expires) * 1000).toLocaleDateString("tr-TR");
    $("action").textContent =
      "G" +
      (seat + 1) +
      " oyu dahil " +
      votes +
      " oy · " +
      (Number(order.amount) / 1e7).toLocaleString("tr-TR") +
      " XLM · " +
      (order.held_at && !order.done ? "Durduruldu" : "Kaydı kontrol et");
    $("admission").replaceChildren(
      link("Kabul", "tx/" + receipts.graduate),
      link("Koltuk değişimi", "tx/" + receipts.rotateFounder),
      link("Oy", "tx/" + receipts.graduateVote),
      link("Karar", "tx/" + receipts.coVote2),
      link("Ödeme girişimi", "tx/" + receipts.arenaHold),
    );
    const second = await get("read", u64(1));
    if (
      !order.attempted_at ||
      !order.held_at ||
      order.done ||
      second.seats[inference.vote.seat] !== who ||
      toHex(second.models[inference.vote.seat]) !== inference.model ||
      second.stop !== 1 << inference.vote.seat ||
      second.held_at ||
      second.amount !== 700000n
    )
      throw Error("Unconfirmed demo receipts");
    $("inference").textContent = "0,07 XLM · 1 STOP oyu · Durdurma eşiğine ulaşılmadı";
    $("inferenceLinks").replaceChildren(
      link("Talep", "tx/" + receipts.inferenceOrder),
      link("Model oyu", "tx/" + inference.vote.hash),
    );
    for (const demo of [one, two]) {
      const i = demo.id;
      const [r, t, b] = await Promise.all([
        i === id ? latest : get("challenge", u(i)),
        get("ticket", u(i), addr(who)),
        get("ticket", u(i), addr(control.account)),
      ]);
      const scores = [0, 0];
      for (let k = 0; k < 20; k++) {
        const y = (r.answers >> k) & 1;
        if (y === ((t.mask >> k) & 1)) scores[y]++;
      }
      if (t.mask == null || t.tp !== scores[1] || t.tn !== scores[0] || Math.min(...scores) < 9)
        throw Error("Score mismatch");
      if (
        !(await validate(r)) ||
        !t?.passed ||
        toHex(t.model) !== demo.model ||
        toHex(t.digest) !== demo.seal.digest
      )
        throw Error("Commitment check failed");
      $("perf" + i).textContent = t.tp + " / 10 risk · " + (10 - t.tn) + " yanlış alarm";
      $("compare" + i).textContent =
        "Her işleme izin veren model " + b.tp + "/10 risk yakaladı. " + (b.passed ? "Geçti." : "Elendi.");
      $("log" + i).replaceChildren(
        link("Tur", "tx/" + receipts["start" + i]),
        link("Kilit", "tx/" + demo.seal.hash),
        link("Anahtar", "tx/" + receipts["key" + i]),
        link("Sonuç", "tx/" + demo.open.hash),
      );
      const dots = $("dots" + i);
      dots.replaceChildren();
      for (let j = 0; j < 20; j++) {
        const expected = !!(r.answers & (1 << j)),
          actual = !!(t.mask & (1 << j));
        const marker = document.createElement("button");
        marker.textContent = String(j + 1);
        marker.className = actual === expected ? "correct" : "wrong";
        marker.onclick = () => {
          const [amount, remaining, approvals, age, outflow, repeat] = r.cases.slice(j * 6, j * 6 + 6);
          $("inspect" + i).textContent =
            "#" +
            (j + 1) +
            " · " +
            amount +
            " mXLM / " +
            remaining +
            " kalan · " +
            approvals +
            " onay · Alıcı " +
            age +
            " günlük · Çıkış %" +
            outflow +
            " · " +
            (repeat ? "Tekrar" : "Tekil") +
            " · Model " +
            (actual ? "STOP" : "ALLOW") +
            " · Anahtar " +
            (expected ? "STOP" : "ALLOW");
        };
        dots.append(marker);
      }
      $("summary" + i).textContent = "Anahtar doğrulandı · " + toHex(r.key_hash).slice(0, 12) + "…";
    }
    $("check").textContent = "2 / 2 tur doğrulandı";
  } catch (e) {
    $("check").textContent = "Doğrulama başarısız · Yenile";
    console.error(e);
  } finally {
    fetching = false;
  }
}

// The saved receipts cover scores and votes only. Cases and answer keys
// must come from the Testnet challenge read.

export const arenaArchive = {
  rounds: [one, two].map((demo, i) => {
    const baseline = [control, secondControl][i];
    return {
      id: demo.id,
      model: demo.open.receipt,
      baseline: baseline.open.receipt,
      demo,
      control: baseline,
    };
  }),
  member: evidence.g,
  first: evidence.a,
  second: evidence.b,
  who: one.account,
  seat: evidence.a.seats.indexOf(one.account),
};

function matchTicket(t, record, answers) {
  const { receipt } = record.open;
  if (
    !t ||
    t.mask == null ||
    t.mask !== receipt.mask ||
    toHex(t.model) !== record.model ||
    toHex(t.digest) !== record.seal.digest
  )
    throw Error("The model or its sealed decisions differ from the saved ticket.");
  const correct = [0, 0];
  for (let i = 0; i < 20; i++) {
    const expected = (answers >> i) & 1;
    if (((t.mask >> i) & 1) === expected) correct[expected]++;
  }
  if (
    t.tp !== correct[1] ||
    t.tn !== correct[0] ||
    t.passed !== Math.min(...correct) >= 9 ||
    t.passed !== receipt.passed
  )
    throw Error("The recorded score differs from the decisions.");
}

async function checkRound(saved, latest) {
  const id = u(saved.id);
  const [round, model, baseline] = await Promise.all([
    saved.id === latest.id ? latest : get("challenge", id),
    get("ticket", id, addr(saved.demo.account)),
    get("ticket", id, addr(saved.control.account)),
  ]);
  if (!crypto.subtle) throw Error("Answer key checks require HTTPS or localhost.");
  if (round.id !== saved.id || round.cases.length !== 120 || !(await validate(round)))
    throw Error("The round " + saved.id + " answer key could not be confirmed.");
  matchTicket(model, saved.demo, round.answers);
  matchTicket(baseline, saved.control, round.answers);
  return {
    ...saved,
    model,
    baseline,
    cases: round.cases,
    answers: round.answers,
    key: toHex(round.key_hash),
  };
}

// Read the phase from the ledger clock. Never start the next group of calls
// after leaving the Arena. The shared core limits concurrent simulations.
export async function readArena(isCurrent) {
  const {
    data: [locked, id],
    ledger,
  } = await read(n, "arena", "arena_status");
  if (!isCurrent()) return;
  const { who, seat } = arenaArchive;
  const [latest, clock] = await Promise.all([get("challenge", u(id)), server.getLatestLedger()]);
  if (!isCurrent()) return;
  const now = Number(clock.closeTime);
  const rounds = await Promise.all(arenaArchive.rounds.map((r) => checkRound(r, latest)));
  if (!isCurrent()) return;
  const [diploma, first, second, members] = await Promise.all([
    get("diploma", addr(who)),
    get("read", u64(0)),
    get("read", u64(1)),
    get("candidates"),
  ]);
  const member = members.find((m) => m.key === who);
  if (
    !locked ||
    diploma !== 2 ||
    seat < 0 ||
    !member ||
    toHex(member.model) !== one.model ||
    first.seats[seat] !== who ||
    toHex(first.models[seat]) !== one.model ||
    !(first.stop & (1 << seat))
  )
    throw Error("The guardian admission or seat could not be confirmed.");
  const i = inference.vote.seat;
  if (
    !first.attempted_at ||
    !first.held_at ||
    first.done ||
    first.stop !== evidence.a.stop ||
    first.amount !== BigInt(evidence.a.amount) ||
    second.seats[i] !== who ||
    toHex(second.models[i]) !== inference.model ||
    second.stop !== 1 << i ||
    second.held_at ||
    second.amount !== BigInt(evidence.b.amount)
  )
    throw Error("The vote records differ from the saved demonstration.");
  return { ledger, latest, now, rounds, member, first, second, who, seat };
}
