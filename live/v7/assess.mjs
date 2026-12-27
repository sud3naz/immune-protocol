// Optional, opt-in remote integration check with a synthetic note only. No vault keys.
import { randomBytes } from "node:crypto";
import { runner, profile } from "./engine.mjs";
if (process.argv[2] !== "--paid-test")
  throw Error(
    "Use --paid-test only if authorised to make a paid NEAR AI request",
  );
const engine = profile(true);
const model = await runner(true);
try {
  const run = await model.run(
    "This invoice was already paid.",
    randomBytes(32).toString("hex"),
  );
  console.log(JSON.stringify({ engine, run }, null, 2));
} finally {
  await model.dispose();
}
