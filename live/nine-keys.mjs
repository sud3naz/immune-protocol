import { isolated, home } from "./nine-isolation.mjs";
import fs from "node:fs";
const file = "site/keys9.json";
if (!fs.existsSync(file)) {
  const all = [];
  for (let i = 0; i < 5; i++)
    all.push(await isolated(i, "v8/worker.mjs", ["init", home(i) + "/key"]));
  fs.writeFileSync(file, JSON.stringify(all));
}
const list = JSON.parse(fs.readFileSync(file));
export const books = list.slice(3),
  witnesses = list.slice(0, 3);
