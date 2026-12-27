import { local } from "./dist/sdk.js";
import { contribute } from "./author-engine.mjs";
const [task, id, index, pool] = process.argv.slice(2);
await contribute(local(), task, id, index, pool);
