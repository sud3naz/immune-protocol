import { call, n, keys, addr, num, v, l, obj, r } from "./admin.mjs";
import { isolated, home } from "./ten-isolation.mjs";
import c from "./site/ten.json" with { type: "json" };
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
assert.equal(
  c.vault,
  "CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC",
);
const file = "site/bills10.json";
for (const [i, b] of JSON.parse(fs.readFileSync(file)).entries()) {
  const pair = [];
  for (let j = 0; j < 5; j++) {
    const copy = home(j) + "/bill" + i + ".json";
    fs.writeFileSync(copy, JSON.stringify(b));
    if (j >= 3)
      pair.push(
        JSON.parse(
          await isolated(j, "v10/books.mjs", [home(j) + "/key", copy]),
        ),
      );
  }
  assert.equal(pair[0].ref, pair[1].ref);
  await call(
    "ten-post" + i,
    c.vault,
    "post",
    v(Buffer.from(pair[0].ref)),
    obj({
      to: addr(b.to),
      amount: num(b.amount),
      until: l(b.until),
      signatures: v(pair.map((x) => v(Buffer.from(x.signature, "hex")))),
    }),
  );
}
