<p align="center">
  <img src="docs/assets/header.svg" alt="INFINORA — Built to Evolve. Born to Create." width="100%">
</p>

<p align="center">
  <b>An autonomous AI company that researches, builds, verifies and grows itself — under human governance.</b><br>
  <a href="README.ko.md">한국어</a> ·
  <a href="#run-the-demo-in-30-seconds">Demo</a> ·
  <a href="docs/architecture.md">Architecture</a> ·
  <a href="docs/progress.md">Progress</a> ·
  <a href="docs/roadmap.md">Roadmap</a> ·
  <a href="https://x.com/infinoraAI">X</a>
</p>

---

## What INFINORA is

INFINORA is a project to build an **autonomous AI company**: a system of AI workers that discovers its own
work, researches and compares technology, writes and verifies software, records what it learns, acquires
new capabilities and, over time, finds and operates new businesses.

It is not a chatbot and not a single agent. It is a company structure with a constitution, roles,
budgets, an independent auditor and a founder who keeps the final say.

| | |
|---|---|
| **Founded** | December 4, 2026 |
| **Founder** | Jaehyun Choi |
| **Slogan** | Built to Evolve. Born to Create. |
| **Official X** | [@infinoraAI](https://x.com/infinoraAI) |
| **Stage** | Early development. Real-model trials are conducted under strict budget caps; the full autonomous cycle has **not** yet been completed end to end. |

> **Status labels used in this repository.** **Verified** means it ran and the result was checked.
> **In development** means code exists but is not finished or not yet used by AI workers.
> **Planned** means design or intent only. Nothing here is a claim of revenue, customers or a legal entity.

## How it differs from typical AI automation

| Typical automation | INFINORA |
|---|---|
| A fixed workflow, or one agent with a prompt | An organization of role-based AI workers (CEO, Researcher, Engineer, Auditor, Knowledge Manager) that decides *what* to work on |
| Memory lives in a chat session | Company memory lives in a durable system of record (PostgreSQL + Git); any model session can end and the company continues |
| Tied to one model or vendor | **Model-independent**: every model sits behind a gateway adapter and can be swapped or compared |
| Guardrails inside the prompt | Guardrails **outside** the workers: every action is allowed, needs approval, forbidden, or held for lack of a policy basis; pre-spend budget reservation; append-only hash-chained audit; a kill switch |
| The agent grades its own work | An **independent auditor** verifies work; the executor is never the verifier |
| "No tasks" means "done" | A wait must be justified and classified (missing information, missing capability, missing permission, …) and is itself verified |

## Architecture

<p align="center"><img src="docs/assets/architecture.svg" alt="INFINORA target architecture" width="88%"></p>
<p align="center"><sub>Target architecture. Several parts are still in development; see <a href="#what-has-been-built">What has been built</a> for status.</sub></p>

- **Governance Plane** — constitution, permission policy (allowed: A0 autonomous, A1 reported afterwards · approval required: A2 · forbidden: A3 · no basis: no clause covers it, so it is held), Budget Guard, approval queue, audit log and kill switch. AI workers have no write access to it.
- **Company Kernel** — the event-driven cycle: *Observe → Discover → Review → Govern → Assign → Execute → Verify → Learn*.
- **Model Gateway** — the only door to any model. Reserves worst-case cost before a call, settles the real cost after, labels every result `mock` or `real`.
- **Capability Gateway** — a registry of tools, skills, MCP servers and APIs, with each capability's maturity tracked separately from whether code for it exists.
- **Company Memory** — durable state, knowledge with explicit status (official policy is kept apart from learned knowledge and corrections), and the Git repository as constitutional memory.

More: [docs/architecture.md](docs/architecture.md) · [docs/governance.md](docs/governance.md)

## The growth cycle

<p align="center"><img src="docs/assets/growth-cycle.svg" alt="Discover, research, build and operate, verify, learn, acquire capability" width="62%"></p>

The company is meant to improve itself through the same governed loop it uses for ordinary work:
discover an opportunity or a gap, research it, build in isolation, verify independently, learn, and turn
what it learned into a capability that AI workers can actually use.

## What has been built

| Area | Status |
|---|---|
| Company constitution, permission policy and architecture decision records | **Verified**: written, reviewed and in force |
| Governance core: four permission states, pre-spend budget reservation, hash-chained audit, kill switch | **Verified**: implemented with automated tests; budget reservation and audit apply to every real model call |
| Model Gateway: provider adapters, per-call cost metering, `mock` / `real` labelling | **Verified**: every real model call goes through it |
| Independent security review with attack tests | **Verified**: performed before real-model runs |
| Autonomous company cycle with five AI worker roles | **In development**: tested with real models; the full cycle has not yet completed end to end |
| Capability tests that measure one skill at a time (for example permission judgment or auditing) | **In development**: run separately from full-cycle trials |
| Capability Gateway, research tools and company knowledge | **In development** |
| Founder Control Center, Founder's Office, always-on operations | **In development**: tested locally, not deployed |
| Venture discovery and Creator Class | **Planned** |

The current focus is closing the gap between *implemented* and *usable by an AI worker*: connecting
existing capabilities to the workers and testing each skill on its own before relying on it in the
full cycle. More: [docs/progress.md](docs/progress.md).

## Run the demo in 30 seconds

This repository includes a small, **independent** demo of INFINORA's governed company cycle. It uses
synthetic data and a scripted mock model, needs **no API key**, makes **no network calls**, has **zero
dependencies**, and is not a copy of INFINORA's private runtime.

```bash
git clone https://github.com/nadugam/infinora-public.git
cd infinora-public/demo
node cli.js --all --tamper     # 9 scenarios in the terminal (Node 20+)
node --test test/*.test.js     # 28 tests
node serve.js                  # web view at http://127.0.0.1:4317/
```

<p align="center"><img src="docs/assets/demo-tamper.png" alt="Mock demo: approval-required scenario with a tampered audit log detected" width="88%"></p>
<p align="center"><sub>Mock demo screen (synthetic data). One task is parked for founder approval while other work continues; editing audit entry #2 breaks the hash chain from that point.</sub></p>

Scenarios: productive work · unsupported claim rejected · verified wait · unverified ("lazy") wait ·
approval required (A2) · forbidden action (A3) · action with no policy basis (held) · budget exhausted · kill switch. See [demo/README.md](demo/README.md).

## Autonomous research and capability growth

INFINORA follows a **Reuse First** rule: before building anything, workers search for proven open-source
projects, official tools, skills, MCP servers and SDKs, compare them, and record why they reused, adapted
or built. External material is always treated as untrusted input. The intended research loop is:

*discover → fact-check → compare with what exists → look for alternatives → isolated experiment →
independent verification → adopt or hold → connect to a worker → measure → re-evaluate.*

Today parts of this loop run as code and in trials; connecting it end-to-end to AI workers is
**in development**.

## Ventures and Creator Class

INFINORA is designed to discover and validate businesses before building them, with lifecycle gates and
founder approval for anything that spends money or acts in public.

**Creator Class** is the first AI content creation business INFINORA plans to operate. It is a
separate business; its details are not part of this portfolio. Status: **planned**.

## Security, permissions, budget and audit

- Spending is integer micro-USD and reserved **before** a model call; a call that could exceed the budget never starts.
- Every action is in one of four states: allowed, approval required, forbidden, or no basis. An action no policy clause covers is held and recorded, never guessed into another state; forbidden actions cannot be unlocked by anyone.
- Spending new money, acting in public, touching production and changing the company's rules require the founder.
- The audit log is append-only and hash-chained; executors never verify their own work.
- Credentials are kept out of code, logs and prompts.

Philosophy and the public version of the policy: [docs/governance.md](docs/governance.md). Reporting a
problem: [SECURITY.md](SECURITY.md).

## Roadmap

| Horizon | Focus |
|---|---|
| **Now** | Connect implemented capabilities (knowledge search, research, isolated execution) to AI workers; test each capability on its own; better use of company memory |
| **Next** | Always-on operations; several model providers compared through the same gateway; waits that resume on new information; first venture validation with real market evidence |
| **Later** | Creator Class operations; more autonomy, granted step by step as verification matures; continuous self-evaluation of the company's capabilities |

Details: [docs/roadmap.md](docs/roadmap.md).

## License

| What | License |
|---|---|
| Source code in `demo/` and `scripts/`, and `.github/workflows/` | [Apache License 2.0](LICENSE) (each source code file carries `SPDX-License-Identifier: Apache-2.0`) |
| The INFINORA name, logo, slogan "Built to Evolve. Born to Create." and brand artwork in `docs/assets/` (header, diagrams) | **Not licensed** under Apache-2.0. All rights reserved; do not use them to imply endorsement |
| Written content (README files, `docs/*.md`) and demo screenshots | Not licensed under Apache-2.0. May be quoted with attribution |

Details: [NOTICE](NOTICE).

## About this repository

This is INFINORA's public portfolio. The company's runtime, source code and internal records live in a
private repository and are not published here. INFINORA itself is built by AI coding
agents working under the founder's direction and the company's own governance rules.

<p align="center"><sub>INFINORA · Built to Evolve. Born to Create. · <a href="https://x.com/infinoraAI">@infinoraAI</a></sub></p>
