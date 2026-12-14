import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const root = mkdtempSync(join(tmpdir(), "research-eval-"));
const node = (script, ...args) =>
  execFileSync(process.execPath, [join(import.meta.dirname, script), ...args], {
    encoding: "utf8",
    stdio: "pipe",
  });
try {
  for (const task of ["size", "time", "tradeoff"]) {
    const a = join(root, task + "-a"),
      b = join(root, task + "-b");
    for (const dir of [a, b]) node("prepare.mjs", dir, task);
    const compare = () =>
      JSON.parse(
        node(
          "../plugin/scripts/verify-pair.ts",
          a,
          b,
          task === "size" ? "bytes" : "time_ms",
          "lower",
          "2",
        ),
      );
    const control = compare();
    if (task === "size") assert.equal(control.ties, 2);
    writeFileSync(
      join(b, "candidate.mjs"),
      "export const uniqueSorted=a=>[...new Set(a)].sort((a,b)=>a-b)\n",
    );
    const candidate = compare();
    if (task === "size") assert.equal(candidate.wins, 2);
    console.log(
      JSON.stringify({
        task,
        control: control.medianGain,
        candidate: candidate.medianGain,
      }),
    );
    if (task === "tradeoff") {
      writeFileSync(join(b, "candidate.mjs"), " ".repeat(500), { flag: "a" });
      assert.throws(compare, /checks.sh exit/);
    }
    if (task === "size") {
      writeFileSync(
        join(b, "candidate.mjs"),
        "export const uniqueSorted=a=>[]\n",
      );
      assert.throws(compare, /checks.sh exit/);
    }
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
