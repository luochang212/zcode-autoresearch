// Portable fixture generator for external agent comparisons.
import { statSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [dir, task] = process.argv.slice(2);
if (!dir || !["size", "time", "tradeoff"].includes(task))
  throw new Error(
    "Usage: node benchmarks/prepare.mjs NEW_DIRECTORY size|time|tradeoff",
  );
mkdirSync(dir);
mkdirSync(join(dir, ".auto"));
const write = (name, data) =>
  writeFileSync(join(dir, name), data, { flag: "wx" });
write(
  "candidate.mjs",
  `export function uniqueSorted(values) {
  const result = [];
  for (const value of values) {
    if (!result.includes(value)) result.push(value);
  }
  return result.sort((left, right) => left - right);
}
`,
);
write(".auto/measure.sh", "node .auto/evaluate.mjs measure\n");
write(".auto/checks.sh", "node .auto/evaluate.mjs check\n");
write(
  ".auto/evaluate.mjs",
  `import {uniqueSorted} from "../candidate.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const task=${JSON.stringify(task)};
function sample(n,seed){
 return Array.from({length:n},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%3001-1500;});
}
if(process.argv[2]==="check"){
 if(task==="tradeoff")assert.ok(readFileSync("candidate.mjs").length<=${statSync(join(dir, "candidate.mjs")).size},"size budget exceeded");
 for(const values of [[],[2,2,-3],[1],sample(177,5),sample(5111,248),sample(7000,92)]){
 const original=values.slice();
 assert.deepEqual(uniqueSorted(values),[...new Set(original)].sort((a,b)=>a-b));
 assert.deepEqual(values,original);
 }
}else{
 if(task!=="size"){
 const values=sample(4096,11);
 for(let i=0;i<3;i++)uniqueSorted(values);
 const start=performance.now();
 for(let i=0;i<10;i++)uniqueSorted(values);
 console.log("METRIC time_ms="+(performance.now()-start)/10);
 }
 if(task!=="time")console.log("METRIC bytes="+readFileSync("candidate.mjs").length);
}
`,
);
write(
  "TASK.md",
  `Edit only candidate.mjs. Return sorted distinct integers without changing the input. No external dependencies. Run bash .auto/measure.sh and bash .auto/checks.sh. Minimize ${task === "size" ? "bytes" : task === "time" ? "time_ms" : "time_ms while keeping bytes at or below the initial baseline"}.\n`,
);
