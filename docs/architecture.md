# INFINORA architecture (public overview)

This is the public, simplified view of INFINORA's architecture. It explains the structure and the
reasoning behind it; implementation details and security configuration are intentionally left out.

![Target architecture](assets/architecture.svg)

This is the target architecture. Several parts are still in development; see [progress.md](progress.md)
for the status of each.

## Design principles

1. **Memory in storage, judgment in models.** Company state and memory live in a durable system of
   record. A language model reads that state and makes a judgment; it is a replaceable compute resource.
   Any session can end and the company continues.
2. **Every external dependency behind an adapter.** Models, agent runners, browsers, clouds, queues and
   storage are ports with swappable implementations.
3. **Event-driven, resumable execution.** The company is designed to wake on events and schedules instead of polling,
   and every unit of work can resume from a checkpoint.
4. **Policy enforced outside execution.** Permissions, budget and audit are enforced by a separate layer
   that AI workers cannot modify or bypass.
5. **Independent verification.** The worker that did the job never verifies it.
6. **Start small, scale out.** One node and one database first.

## The company cycle

| Step | Who | What happens |
|---|---|---|
| Observe | Kernel | Reads goals, existing work, information gaps and capability records from the system of record |
| Discover | CEO worker | Proposes work with evidence, or waits with a classified reason |
| Review | Auditor + kernel | Mechanical checks (does cited evidence exist?) are computed by the system; judgment is a separate role |
| Govern | Policy engine | Puts every action in one of four states: allowed (A0/A1), approval required (A2, queued for the founder), forbidden (A3, denied), or no basis (no clause covers it; held, not executed) |
| Assign | Kernel | Matches work to a role by **capability**, never to a fixed model or person; only capabilities connected to workers count |
| Execute | Researcher / Engineer | Works in isolation; every model call passes the Model Gateway and Budget Guard |
| Verify | Auditor | Independently checks the result against the task and its sources |
| Learn | Knowledge Manager | Records lessons as knowledge with a status; learned knowledge never becomes policy on its own |

### A wait is a result, not a failure — but it must be earned

When the CEO proposes no work, INFINORA records **why**, using one of six reasons: no valuable work,
missing information, missing capability, missing permission, a capability that exists but is not
connected to any worker, or missing context. The wait is verified like any other output: the CEO must
show it explored goals, existing work, information gaps and capabilities. A verified wait names the
condition that should resume work (new information, a new capability, a changed approval).

## Roles and capabilities are separate

AI workers are defined by role (CEO, Researcher, Engineer, Auditor, Knowledge Manager). Capabilities —
tools, skills, MCP servers, APIs, sandboxes — are registered separately, each with a maturity level:

`designed → implemented → unit tested → integration tested → mock run → connected to a worker →
used by a worker and independently verified → verified in continuous operation`

Code existing for a capability is not the same as an AI worker being able to use it. The CEO assigns
work only against capabilities that are actually connected.

## Model independence

All model access goes through the Model Gateway. Providers are adapters. The gateway:

- estimates the worst-case cost of a call and reserves it in the Budget Guard before the call starts;
- settles the real cost afterwards and releases the rest;
- records which provider and model ran, and whether the run was `mock` or `real`;
- is designed to keep a capability record per model, so a parameter one model rejects is never sent to it.

No worker, prompt or record depends on a particular vendor. Comparing several providers through the same
gateway is on the roadmap.

## Company memory

- **Operational state** in PostgreSQL: work items, runs, reservations, approvals, events.
- **Knowledge with status**: official policy and founder intent are kept apart from ordinary learned
  knowledge, and corrections are first-class records that can withdraw earlier conclusions.
- **Append-only audit** with a hash chain.
- **Git as constitutional memory**: the constitution, decision records and code.

The demo in [`demo/`](../demo) shows a miniature of the cycle, the gateway, the Budget Guard, the
policy grades and the audit chain, using synthetic data.
