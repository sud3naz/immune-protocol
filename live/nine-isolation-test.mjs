import { isolated, home } from "./nine-isolation.mjs";
for (let i = 0; i < 5; i++) {
  const result = await isolated(i, "-e", [
    `const fs=require("node:fs");const assert=require("node:assert/strict");
const dirs=${JSON.stringify([0, 1, 2, 3, 4].map(home))};
for(const [j,d] of dirs.entries()){
 const open=()=>fs.closeSync(fs.openSync(d+"/key","r"));
 if(j===${i})open();else assert.throws(open,{code:"EPERM"});
}
console.log("own key opened, four peer opens refused")`,
  ]);
  console.log(i, result);
}
