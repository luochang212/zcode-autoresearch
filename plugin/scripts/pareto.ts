// Read-only, segment-local review. Never chooses a commit to restore.
import { rebuildState } from "../mcp/lib/ledger.ts";
import { resolveWorkCwd } from "../mcp/lib/paths.ts";
import type { Direction, LedgerRun } from "../mcp/lib/types.ts";

function analyze(cwd: string, args: string[]) {
  const { config, segment, runs } = rebuildState(resolveWorkCwd(cwd));
  if (!config) throw new Error("No active experiment segment");
  const objectives = new Map<string, Direction>([
    [config.metricName, config.direction],
  ]);
  const omit = new Map<number, string>();
  const start = args.indexOf("--omit");
  if (start >= 0) {
    const options = args.splice(start);
    for (let i = 0; i < options.length; i += 3) {
      const [flag, id, reason] = options.slice(i, i + 3);
      const run = Number(id);
      if (
        flag !== "--omit" ||
        !Number.isSafeInteger(run) ||
        run < 1 ||
        !reason?.trim() ||
        omit.has(run)
      )
        throw new Error("Expected --omit RUN REASON for each distinct run");
      omit.set(run, reason.trim());
    }
  }
  if (!args.length)
    throw new Error(
      "Specify secondary objectives, e.g. rss_mb:lower accuracy:higher",
    );
  for (const arg of args) {
    const [name, direction, ...extra] = arg.split(":");
    if (
      !name ||
      extra.length ||
      objectives.has(name) ||
      (direction !== "lower" && direction !== "higher")
    )
      throw new Error("Invalid or duplicate objective: " + arg);
    objectives.set(name, direction);
  }
  const names = [...objectives.keys()];
  const excluded: { run: number; reason: string }[] = [];
  const candidates: {
    run: number;
    status: LedgerRun["status"];
    commit: string | null;
    metrics: Record<string, number>;
  }[] = [];
  function exclude(row: LedgerRun, reason: string) {
    excluded.push({ run: row.run, reason });
  }
  for (const row of runs) {
    if (
      !["noop", "keep", "discard"].includes(row.status) ||
      row.checksFailed ||
      row.failedConstraint
    ) {
      exclude(row, "failed or ineligible");
      continue;
    }
    if (
      row.repetitions?.some(
        (r) => r.timed_out || r.exit_code !== 0 || r.signal != null,
      )
    ) {
      exclude(row, "failed repetition");
      continue;
    }
    const values = names.map((name, i) =>
      i === 0 ? row.metric : row.metrics?.[name],
    );
    const missing = values.findIndex(
      (v, i) =>
        !Number.isFinite(v) ||
        row.repetitions?.some(
          (r) => !Number.isFinite(i === 0 ? r.metric : r.metrics[names[i]]),
        ),
    );
    if (missing >= 0) {
      exclude(row, "missing " + names[missing]);
      continue;
    }
    candidates.push({
      run: row.run,
      status: row.status,
      commit: row.commit ?? null,
      metrics: Object.fromEntries(
        names.map((name, i) => [name, values[i] as number]),
      ),
    });
  }
  function project(pool: typeof candidates) {
    const dominated: { run: number; by: number }[] = [];
    const frontier = pool.filter((a) => {
      const better = pool.find(
        (b) =>
          names.every((n) =>
            objectives.get(n) === "lower"
              ? b.metrics[n] <= a.metrics[n]
              : b.metrics[n] >= a.metrics[n],
          ) && names.some((n) => b.metrics[n] !== a.metrics[n]),
      );
      if (better) dominated.push({ run: a.run, by: better.run });
      return !better;
    });
    return { frontier, dominated };
  }
  const original = project(candidates);
  for (const run of omit.keys())
    if (!candidates.some((c) => c.run === run))
      throw new Error("Not a comparable run in this segment: " + run);
  function sensitivity() {
    const revised = project(candidates.filter((c) => !omit.has(c.run)));
    const before = new Set(original.frontier.map((c) => c.run));
    const after = new Set(revised.frontier.map((c) => c.run));
    return {
      omitted: Array.from(omit, ([run, reason]) => ({ run, reason })),
      ...revised,
      entered: [...after].filter((r) => !before.has(r)),
      left: [...before].filter((r) => !after.has(r)),
    };
  }
  return {
    segment,
    objectives: Object.fromEntries(objectives),
    ...original,
    sensitivity: omit.size ? sensitivity() : undefined,
    excluded,
  };
}
try {
  console.log(
    JSON.stringify(analyze(process.cwd(), process.argv.slice(2)), null, 2),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
