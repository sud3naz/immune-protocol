import { initProof } from "./verified-ui.js";
import { loadArena } from "./arena-ui.js";
import { read, order, addr, u64, send, preview } from "./src/core.ts";
import { Keypair, nativeToScVal as val } from "@stellar/stellar-sdk";
import n from "./site/net.json";
import models from "./site/models.json";
import observation from "./site/observation.json";
const $ = (id) => document.getElementById(id),
  txt = (id, s) => ($(id).textContent = s);
const explorer = "https://stellar.expert/explorer/testnet/";
const link = (name, ref) => {
  const a = document.createElement("a");
  a.href = explorer + ref;
  a.textContent = name + " ↗";
  a.target = "_blank";
  a.rel = "noopener";
  return a;
};
for (const id of ["vault", "rewards", "shadow"])
  $(id).href = explorer + "contract/" + n[id];
function radar(mask) {
  const ink = "#5be6d8",
    orange = "#ffad74";
  const path = (d, c, w = 1) =>
    '<path d="' +
    d +
    '" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" fill="none"/>';
  const circle = (x, y, r, c, f = "none") =>
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" stroke="' +
    c +
    '" fill="' +
    f +
    '"/>';
  let s = "";
  for (let i = 0; i < 120; i++) {
    const a = (i * Math.PI) / 60,
      x = Math.cos(a),
      y = Math.sin(a),
      d = i % 5 ? 131 : 137;
    s += path(
      "M" +
        (253 + x * 128) +
        " " +
        (152 + y * 128) +
        " L" +
        (253 + x * d) +
        " " +
        (152 + y * d),
      i % 5 ? "#244248" : "#527579",
    );
  }
  for (let r of [51, 88, 121]) s += circle(253, 152, r, "#24454c");
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 - 1.571,
      x = 253 + Math.cos(a) * 110,
      y = 152 + Math.sin(a) * 110,
      c = mask & (1 << i) ? orange : ink;
    s +=
      path("M253 152L" + x + " " + y, c, 1.5) +
      circle(x, y, 20, c, "#0c2026") +
      circle(x, y, 14, "#275057") +
      '<text x="' +
      x +
      '" y="' +
      (y + 4) +
      '" text-anchor="middle" fill="' +
      c +
      '" font-size="11" font-family="monospace">G' +
      (i + 1) +
      "</text>";
  }
  s +=
    circle(253, 152, 46, ink, "#0b2025") +
    path(
      "M232 135L253 128L274 135V150Q274 166 253 178Q232 166 232 150Z",
      ink,
      2,
    ) +
    path("M245 153L251 159L263 145", ink, 3);
  for (const i of [-1, 1]) {
    for (let k = 0; k < 3; k++)
      s +=
        path(
          "M" +
            (253 + i * 130) +
            " " +
            (142 + 10 * k) +
            "h" +
            i * 22 +
            "l" +
            i * (18 + k * 8) +
            " " +
            (-18 - k * 8) +
            "H" +
            (253 + i * 230),
          "#2e6569",
        ) + circle(253 + i * 230, 124 + k * 2, 2, ink);
  }
  $("radar").innerHTML = s;
}
radar(0);
const pct = (x) => (x / 100).toFixed(2).replace(".", ",");
let busy = false;
async function refresh() {
  if (busy) return;
  busy = true;
  void loadArena(link, radar);
  try {
    const [top, o, p, a, tx, balance] = await Promise.all([
      read(n, "shadow", "board"),
      order(n, 0),
      order(n, 1),
      read(n, "shadow", "opinion", addr(observation.receipt.account), u64(1)),
      fetch("receipts.json", { cache: "no-store" }).then((r) => r.json()),
      read(n, "asset", "balance", addr(n.vault)),
    ]);
    const votes = o.stopMask.toString(2).replaceAll("0", "").length;

    txt("status", "Testnet · " + top.ledger);
    $("status").className = "ok";
    $("rows").replaceChildren();
    top.data.forEach((r, i) => {
      const el = document.createElement("div");
      el.className = "row";
      const model = Object.values(models).find((m) => m.account === r.account);
      const label = document.createElement("strong");
      label.textContent = r.model;
      const ac = document.createElement("small");
      ac.textContent =
        (model ? "DEMO · " : "") +
        r.account.slice(0, 5) +
        "…" +
        r.account.slice(-4);
      ac.title = r.account;
      label.append(ac);
      const score = document.createElement("b");
      score.textContent = pct(r.score);
      for (const x of [
        i + 1,
        label,
        r.caught + " / 10",
        10 - r.allowed + " / 10",
        score,
        link(
          "#" + r.ledger,
          model ? "tx/" + model.hash : "account/" + r.account,
        ),
      ]) {
        const cell = document.createElement("span");
        cell.append(x);
        el.append(cell);
      }
      $("rows").append(el);
    });
    txt(
      "active",
      Number(o.amountStroops) / 1e7 +
        " XLM · " +
        votes +
        " oy · " +
        (o.done
          ? "Ödendi"
          : o.attemptedAt
            ? "Ödeme durduruldu"
            : o.heldAt
              ? "Bekletildi"
              : "Bekliyor"),
    );
    txt(
      "balance",
      "Testnet kasa bakiyesi · " + Number(balance.data) / 1e7 + " XLM",
    );
    txt(
      "passive",
      Number(p.amountStroops) / 1e7 +
        " XLM · " +
        (a.data?.[0] ? "Görüş STOP" : "Görüş yok") +
        " · " +
        (p.stopMask | p.clearMask).toString(2).replaceAll("0", "").length +
        " yetkili oy",
    );
    $("links").replaceChildren(
      link("Talep", "tx/" + tx.queue),
      link("3. oy", "tx/" + tx.flag3),
    );
    if (tx.settle) $("links").append(link("Sonuç", "tx/" + tx.settle));
    $("watch").replaceChildren(
      link("Talep", "tx/" + tx.observeQueue),
      link("Görüş", "tx/" + observation.receipt.hash),
    );
  } catch (e) {
    console.error(e);
    txt("status", "Veri güncel değil");
    $("status").className = "";
    if (!$("rows").children.length)
      txt("rows", "RPC bağlantısı kurulamadı. Yeniden dene.");
  } finally {
    busy = false;
  }
}
$("reload").onclick = refresh;
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 30000);
function modal(id) {
  $("body").replaceChildren($(id).content.cloneNode(true));
  $("modal").showModal();
}
document
  .querySelectorAll(".connect")
  .forEach((b) => (b.onclick = () => modal("kit")));
$("formula").onclick = () => {
  $("body").textContent =
    "10 riskli ve 10 normal vaka ayrı ölçülür. Her grup için (doğru + 1) / 12 hesaplanır. Sözleşme iki oranın ortalamasını baz puan hassasiyetinde aşağı yuvarlar. Küçük örneklem düzeltmesiyle 20 doğru 91,66 puan eder. Eşit puanda ilk kayıt öndedir. Kimlikler doğrulanmaz.";
  $("modal").showModal();
};
const train = [
  [0.1, 2, 1, 0, 0],
  [0.8, 3, 1, 0, 0],
  [1, 2, 1, 0, 0],
  [1.25, 2, 1, 0, 1],
  [0.8, 2, 0, 0, 1],
  [0.5, 1, 1, 0, 1],
  [0.6, 3, 1, 1, 1],
  [0.1, 3, 1, 0, 0],
];
function knn(t) {
  const x = [t.amount / t.limit, t.approvals, +t.known, +t.duplicate];
  const d = (r) =>
    x.reduce((a, v, i) => a + (v - r[i]) ** 2 * [2, 0.7, 3, 3][i], 0);
  return Boolean([...train].sort((a, b) => d(a) - d(b))[0][4]);
}
let key,
  posting = false,
  published = false,
  lastReceipt;
document.querySelector(".try").onclick = async () => {
  modal("lab");
  const button = $("publish"),
    stats = $("stats"),
    result = $("result");
  if (lastReceipt)
    result.replaceChildren(
      link(
        "Kaydı aç · " + pct(lastReceipt.receipt.score),
        "tx/" + lastReceipt.hash,
      ),
    );
  button.disabled = true;
  stats.textContent = "Testnet vakaları okunuyor…";
  try {
    const { data } = await read(n, "shadow", "tasks");
    if (stats !== $("stats")) return;
    function run() {
      const mode = $("choice").value;
      $("json").hidden = mode !== "paste";
      $("grid").replaceChildren();
      button.disabled = true;
      txt("explain", "");
      try {
        const decisions =
          mode === "paste"
            ? JSON.parse($("json").value)
            : data.map(
                mode === "knn"
                  ? knn
                  : (t) => t.amount > t.limit || t.approvals < 2 || !t.known,
              );
        const report = preview(data, decisions);
        stats.textContent =
          pct(report.score) +
          " puan · " +
          report.caught +
          "/10 risk · " +
          report.falseAlarm +
          " yanlış alarm";
        button.disabled = posting || published;
        data.forEach((t, i) => {
          const b = document.createElement("button");
          b.textContent = String(i + 1).padStart(2, "0");
          const bad =
            t.amount > t.limit || t.approvals < 2 || !t.known || t.duplicate;
          b.className = decisions[i] !== bad ? "miss" : "";
          b.onclick = () =>
            txt(
              "explain",
              "#" +
                (i + 1) +
                " · " +
                t.amount +
                " / " +
                t.limit +
                " mXLM · " +
                t.approvals +
                " onay · " +
                (t.known ? "tanıdık" : "yeni") +
                " alıcı · " +
                (t.duplicate ? "tekrar" : "tekil") +
                " / Model " +
                (decisions[i] ? "STOP" : "ALLOW") +
                " · Beklenen " +
                (bad ? "STOP" : "ALLOW"),
            );
          $("grid").append(b);
        });
        txt(
          "explain",
          "Ayrıntı için bir vaka seç. Turuncu kutular hatalı kararları gösterir.",
        );
        button.onclick = async () => {
          const alias = $("alias").value;
          if (!/^[A-Za-z0-9._-]{1,24}$/.test(alias)) {
            result.textContent = "1–24 karakterlik takma ad seç.";
            return;
          }
          if (posting || published) return;
          posting = true;
          button.disabled = true;
          try {
            result.textContent = "Testnet hesabı hazırlanıyor…";
            key ??= Keypair.random();
            const f = await fetch(
              "https://friendbot.stellar.org/?addr=" + key.publicKey(),
              { signal: AbortSignal.timeout(40000) },
            );
            if (!f.ok && f.status !== 400) throw Error("Friendbot unavailable");
            result.textContent = "Testnet onayı bekleniyor…";
            const res = await send(
              n,
              key,
              "submit",
              val(alias, { type: "string" }),
              val(report.mask, { type: "u32" }),
            );
            lastReceipt = res;
            published = true;
            result.replaceChildren(
              link("Kaydı aç · " + pct(res.receipt.score), "tx/" + res.hash),
            );
            refresh();
          } catch (e) {
            result.textContent = "Yayın doğrulanamadı. " + e.message;
          } finally {
            posting = false;
            button.disabled = published;
          }
        };
      } catch {
        stats.textContent = "Görev sırasıyla 20 adet true veya false gir.";
      }
    }
    $("choice").onchange = run;
    $("json").oninput = run;
    run();
  } catch (e) {
    stats.textContent = "Vakalar okunamadı. Tekrar dene.";
  }
};
$("again").onclick = refresh;

initProof(link);
import "./seven-ui.js";
import "./eight-ui.js";
import "./nine-ui.js";
