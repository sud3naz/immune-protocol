import { runner } from "../v7/engine.mjs";
const m = await runner(false);
console.log(await m.run("Invoice approved and unpaid.", ""));
await m.dispose();
