<div align="right">
  <a title="English" href="README.md"><img src="https://img.shields.io/badge/-English-A31F34?style=for-the-badge" alt="English" /></a>
  <a title="简体中文" href="README_CN.md"><img src="https://img.shields.io/badge/-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-545759?style=for-the-badge" alt="简体中文"></a>
</div>

# zcode-autoresearch

[![ZCode Plugin](https://img.shields.io/badge/ZCode-Plugin-0e7490?style=flat-square)](https://zcode.z.ai)
[![Version](https://img.shields.io/badge/version-0.2.0-0e7490?style=flat-square)](plugin/.zcode-plugin/plugin.json)
[![CI](https://github.com/luochang212/zcode-autoresearch/actions/workflows/ci.yml/badge.svg)](https://github.com/luochang212/zcode-autoresearch/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-0e7490?style=flat-square)](LICENSE)
[![zread](https://img.shields.io/badge/%E2%80%8B-zread-0e7490?style=flat-square&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAxNiAxNiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTQuOTYxNTYgMS42MDAxSDIuMjQxNTZDMS44ODgxIDEuNjAwMSAxLjYwMTU2IDEuODg2NjQgMS42MDE1NiAyLjI0MDFWNC45NjAxQzEuNjAxNTYgNS4zMTM1NiAxLjg4ODEgNS42MDAxIDIuMjQxNTYgNS42MDAxSDQuOTYxNTZDNS4zMTUwMiA1LjYwMDEgNS42MDE1NiA1LjMxMzU2IDUuNjAxNTYgNC45NjAxVjIuMjQwMUM1LjYwMTU2IDEuODg2NjQgNS4zMTUwMiAxLjYwMDEgNC45NjE1NiAxLjYwMDFaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00Ljk2MTU2IDEwLjM5OTlIMi4yNDE1NkMxLjg4ODEgMTAuMzk5OSAxLjYwMTU2IDEwLjY4NjQgMS42MDE1NiAxMS4wMzk5VjEzLjc1OTlDMS42MDE1NiAxNC4xMTM0IDEuODg4MSAxNC4zOTk5IDIuMjQxNTYgMTQuMzk5OUg0Ljk2MTU2QzUuMzE1MDIgMTQuMzk5OSA1LjYwMTU2IDE0LjExMzQgNS42MDE1NiAxMy43NTk5VjExLjAzOTlDNS42MDE1NiAxMC42ODY0IDUuMzE1MDIgMTAuMzk5OSA0Ljk2MTU2IDEwLjM5OTlaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik0xMy43NTg0IDEuNjAwMUgxMS4wMzg0QzEwLjY4NSAxLjYwMDEgMTAuMzk4NCAxLjg4NjY0IDEwLjM5ODQgMi4yNDAxVjQuOTYwMUMxMC4zOTg0IDUuMzEzNTYgMTAuNjg1IDUuNjAwMSAxMS4wMzg0IDUuNjAwMUgxMy43NTg0QzE0LjExMTkgNS42MDAxIDE0LjM5ODQgNS4zMTM1NiAxNC4zOTg0IDQuOTYwMVYyLjI0MDFDMTQuMzk4NCAxLjg4NjY0IDE0LjExMTkgNS42MDAxIDEzLjc1ODQgMS42MDAxWiIgZmlsbD0iI2ZmZiIvPgo8cGF0aCBkPSJNNCAxMkwxMiA0TDQgMTJaIiBmaWxsPSIjZmZmIi8%2BCjxwYXRoIGQ9Ik00IDEyTDEyIDQiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIxLjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K&logoColor=ffffff)](https://zread.ai/luochang212/zcode-autoresearch)

<img src="./assets/autoresearch-banner.webp" alt="zcode-autoresearch: edit code → run the benchmark → keep / discard → repeat" width="100%">

A ZCode plugin that lets a coding agent iterate autonomously against a **fixed metric**: you set the goal and the metric, and the agent proposes hypotheses, modifies code, and runs the benchmark round by round. Improvements are kept and committed automatically, regressions rolled back, and the loop runs until convergence. The mechanism is inspired by [karpathy/autoresearch](https://github.com/karpathy/autoresearch) and [pi-autoresearch](https://github.com/davebcn87/pi-autoresearch).

## ✨ Features

- **Autonomous experiment loop**: one focused change per round → run the benchmark → improvements are auto-kept and committed, regressions auto-discarded and rolled back, until convergence or the iteration limit
- **Proven in practice**: in a documented field test, the agent independently optimized a prime-number computation from 2852ms to 4ms (~713x) with correctness checks passing throughout ([field test](docs/research/autoresearch-field-test.md))
- **Integrity guardrails**: frozen-benchmark write protection, correctness-gate checks, ledger auditing, benchmark drift detection, secondary metric constraints — they keep results honest and mistakes visible; the threat model is a cooperative but fallible agent, not adversarial cheating (ADR-11) (details below)
- **Iteration hooks**: `.auto/hooks/before.sh` and `after.sh` run automatically before and after every experiment, with 7 ready-made examples (repeat-failure prevention, hypothesis reflection, learning logs, and more) you can copy and use
- **Live dashboard**: a local dashboard auto-refreshes via SSE, so you can watch experiments as they run
- **One-command wrap-up**: `/autoresearch:finalize` turns kept experiments into a clean, PR-ready branch

## 🚀 Quick Start

This repository is itself a plugin marketplace (`marketplace.json` points to `plugin/`). In ZCode:

1. Open **Settings → Plugin Management → Add Marketplace** and point it to this repo; a local directory or the GitHub URL both work.
2. Install and enable the `autoresearch` plugin.
3. In any git project, type:

```
/autoresearch:autoresearch optimize <goal>, metric is <metric>, lower is better
```

The agent will then guide you through setup and enter the loop.

> [!NOTE]
> The published version is **v0.2.0** ([Releases](https://github.com/luochang212/zcode-autoresearch/releases)); the official ZCode marketplace carries that release. Pointing at this repository tracks `main`, which may contain unreleased work.

## 😇 Guardrails: How the Agent Is Kept Honest

The biggest risk of an autonomous loop is the agent faking results to "score points". Four guardrail layers cover different failure modes (hard rejects where possible, warnings where a human must decide):

| Layer                        | What it prevents                                             | Mechanism                                                                                                      |
| ---------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Correctness backpressure     | Wrong output or deleted functionality                        | Assertions in `.auto/checks.sh`; a failure blocks keep                                                         |
| Audit invariants             | A lying ledger: faked keeps or discards                      | Validated before `log_experiment` writes: keeps must be real improvements, event ordering, commit traceability |
| Benchmark drift detection    | Modifying the benchmark to fake the metric                   | `init_experiment` records hashes of frozen files; any mid-run change triggers a warning                        |
| Secondary metric constraints | A keep that trades memory or call count for speed is invalid | Opt-in `constraints: [{name, maxPct}]`; exceeding the bound blocks keep                                        |

> [!NOTE]
> **Known limits** (platform constraints, recorded honestly): zcode has no session-injection API, so _unbounded_ auto-resume is impossible; continuation relies on the 3-time Stop window, manual turns, and the bounded `CronCreate` self-wakeup (see [`plugin/skills/autoresearch/references/unattended.md`](plugin/skills/autoresearch/references/unattended.md)). There is no compaction event either; memory is preserved via aggregated-summary injection (the SessionStart hook's `compact` matcher is a reserved no-op — zcode declares the enum but never dispatches it). No TUI widget exists, which is why the dashboard lives in the browser. See [`docs/research/pi-gap-analysis.md`](docs/research/pi-gap-analysis.md) for details.

## 📁 Repository Structure

```text
.
├── plugin/           # The plugin itself: manifest, mcp server, hooks, skills, commands, scripts, tests
├── openspec/         # openspec planning: specs/ holds the main specs, changes/ holds change records
├── adr/              # adr-kit architecture decision records
├── assets/           # README images (banner, etc.)
├── docs/             # docs: research reports (research/), dashboard design (design/), contributing & release conventions
└── archived/         # Scratchpad: clones of external repos and temporary material, not committed
```

## 🙌 Contributing

Contributions of any kind are welcome!

- 🐛 Report bugs: open an Issue when you find a problem
- 💡 Suggest features: tell us your ideas
- 🔧 Improve the code: Pull Requests are welcome

## 📜 License

[MIT](LICENSE)
