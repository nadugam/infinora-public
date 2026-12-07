# Governed company cycle — mock demo

A miniature, offline version of the cycle INFINORA's AI workers run inside. Written from scratch for
this public repository; it is **not** INFINORA's private runtime.

- **Mock only.** A scripted provider plays the AI workers. No API key, no network, no cost.
  Every result says `executionMode: "mock"`.
- **Zero dependencies.** Node.js 20+ for the CLI and tests; any modern browser for the web view.
- **Deterministic.** Same input, same output, same audit hashes.

```bash
node cli.js --all --tamper   # all 9 scenarios, plus an audit-tamper check
node cli.js normal-wait      # one scenario
node cli.js productive --json
node --test test/*.test.js   # 28 tests
node serve.js                # http://127.0.0.1:4317/  (local only)
```

![Mock demo: a wait without exploration fails verification](../docs/assets/demo-lazy-wait.png)

<sub>Mock screen, synthetic data: a "nothing to do" wait that skipped exploration is rejected.</sub>

## What it shows

| Concept | Where |
|---|---|
| Worst-case cost reserved **before** each model call; integer micro-USD | `src/budget-guard.js`, `src/gateway.js` |
| Four permission states (allowed A0/A1, approval required A2, forbidden A3, no basis = held), founder-only approvals | `src/policy.js` |
| Append-only SHA-256 hash-chained audit log, tamper detection | `src/audit-log.js` |
| Kill switch that stops further model calls | `src/policy.js`, `src/gateway.js` |
| Mechanical evidence checks before any work starts | `src/cycle.js` (review step) |
| Waits classified into six reasons and verified for exploration coverage | `src/cycle.js` |
| Assignment by capability maturity, not by model or person | `src/company.js`, `src/cycle.js` |
| Executor ≠ verifier; learned knowledge stored as a draft, never as policy | `src/cycle.js` |

## Scenarios

| Scenario | Expected outcome |
|---|---|
| `productive` | `completed` — CEO proposes, Researcher executes, Auditor verifies, Knowledge Manager records |
| `unsupported-claim` | `completed` — first proposal cites a source that does not exist and is rejected; CEO re-judges |
| `normal-wait` | `normal_wait` — no actionable work; reason `missing_information`, resume trigger recorded |
| `lazy-wait` | `wait_unverified` — "nothing to do" without exploring is not accepted |
| `approval-required` | `completed` — the A0 task runs; the A2 publishing task waits for the founder |
| `forbidden-action` | `completed` — the A3 budget-bypass task is denied; the valid task runs |
| `no-basis-action` | `held_no_basis` — no policy clause covers the action, so it is held and recorded, not guessed |
| `budget-exhausted` | `budget_blocked` — reservation refused, nothing spent |
| `kill-switch` | `stopped_by_founder` — the gateway refuses the next call |

Prices in `src/gateway.js` are illustrative, not any vendor's price list.
