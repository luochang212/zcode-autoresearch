import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("paired review balances order, respects direction and rejects invalid comparisons", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "pair-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dirs = ["base", "candidate"].map((name, i) => {
    const dir = join(cwd, name);
    mkdirSync(join(dir, ".auto"), { recursive: true });
    writeFileSync(join(dir, "value"), i ? "8" : "10");
    return dir;
  });
  function both(file: string, script: string) {
    for (const dir of dirs) writeFileSync(join(dir, ".auto", file), script);
  }
  const invoke = (direction = "lower", timeout = "10") =>
    spawnSync(
      process.execPath,
      [
        join(import.meta.dirname, "../scripts/verify-pair.ts"),
        ...dirs,
        "time",
        direction,
        "2",
        timeout,
      ],
      { encoding: "utf8", timeout: 20000 },
    );
  both("measure.sh", "echo METRIC time=$(cat value)");
  const result = invoke();
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.medianGain, 2);
  assert.equal(report.wins, 2);
  assert.deepEqual(
    report.pairs.map((p: { order: string[] }) => p.order),
    [
      ["base", "candidate"],
      ["candidate", "base"],
    ],
  );
  assert.equal(JSON.parse(invoke("higher").stdout).losses, 2);
  function fails(pattern: RegExp, timeout = "10") {
    const r = invoke("lower", timeout);
    assert.equal(r.status, 1, r.stderr);
    assert.equal(r.stdout, "");
    assert.match(r.stderr, pattern);
  }
  writeFileSync(join(dirs[0], ".auto", "checks.sh"), "exit 1");
  fails(/differ/);
  both("checks.sh", "exit 1");
  fails(/checks.sh exit/);
  both("measure.sh", "echo nope");
  fails(/Missing metric/);
  both("measure.sh", "sleep 3");
  fails(/timeout/, "0.1");
});

test("generated tasks with identical wrappers but different evaluators cannot compete", (t) => {
  const root = mkdtempSync(join(tmpdir(), "pair-tasks-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dirs = ["tradeoff", "time"].map((task) => {
    const dir = join(root, task);
    const prep = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "../../benchmarks/prepare.mjs"), dir, task],
      { encoding: "utf8" },
    );
    assert.equal(prep.status, 0, prep.stderr);
    return dir;
  });
  const compare = () =>
    spawnSync(
      process.execPath,
      [
        join(import.meta.dirname, "../scripts/verify-pair.ts"),
        ...dirs,
        "time_ms",
        "lower",
        "2",
      ],
      { encoding: "utf8" },
    );
  for (const missing of [false, true]) {
    if (missing) rmSync(join(dirs[1], ".auto/evaluate.mjs"));
    const result = compare();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /differ/);
    assert.equal(result.stdout, "");
  }
});
