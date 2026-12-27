import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1280, 390, 820, 320]) {
    const p = await b.newPage({ viewport: { width, height: 935 } });
    p.on("pageerror", (e) => console.log(e.message));
    p.on("console", (m) => {
      if (["error", "warning"].includes(m.type()))
        console.log(m.text().slice(0, 400));
    });
    await p.goto(process.argv[2] + "/#nine");
    const ready = async () =>
      p.waitForFunction(
        () => !document.querySelector("#check9").disabled,
        null,
        { timeout: 60000 },
      );
    await ready();
    console.log(
      width,
      await p.evaluate(() => [
        document.body.scrollWidth,
        ...["state9", "state8"].map(
          (id) => document.getElementById(id).textContent,
        ),
      ]),
    );
    assert.match(await p.locator("#state9").innerText(), /18 tanık imzası/);
    assert.equal(await p.locator("#cards9 article").count(), 3);
    assert.equal(
      await p.locator('#cards9 article a[href*="undefined"]').count(),
      0,
    );
    assert.match(await p.locator("#out9").innerText(), /sınırları içinde/);
    await p.focus("#amount9");
    await p.keyboard.press("ArrowRight");
    assert.match(await p.locator("#out9").innerText(), /yüksek tutar/);
    await p.keyboard.press("ArrowLeft");
    await p.check("#recipient9");
    assert.match(await p.locator("#out9").innerText(), /yeni alıcı/);
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (width === 1280 || width === 390)
      await p.locator("#nine").screenshot({ path: "ui9-" + width + ".png" });
    if (width === 1280) {
      await p.route("**/nine-records.json", async (route) => {
        const res = await route.fetch();
        const json = await res.json();
        json[1][0][0].record.checks.risk.high = false;
        await route.fulfill({ response: res, json });
      });
      await p.click("#check9");
      await ready();
      assert.ok(await p.locator("#amount9").isDisabled());
      assert.equal(await p.locator("#cards9 article").count(), 0);
      console.log("altered response refused");
    }
    await p.close();
  }
} finally {
  await b.close();
}
