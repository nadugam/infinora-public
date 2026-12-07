# Progress

Labels: **Verified** (it ran and the result was checked) · **In development** (code exists, but it is not
finished or not yet used by AI workers) · **Planned** (design or intent only).

This page lists milestones, not daily development numbers. INFINORA's source code and internal records
are in a private repository.

## Foundations

| Area | Status |
|---|---|
| Founding mission, constitution, permission policy and operating policy | **Verified**: written, reviewed and in force |
| Architecture decision records for every major design choice | **Verified**: written and reviewed |
| TypeScript monorepo of independent packages that depend on each other only through shared contracts | **In development**, with an automated test suite |
| Independent security review with attack tests | **Verified**: performed before real-model runs |

## Real AI

INFINORA runs two kinds of real-model tests, always under strict budget caps, and reports them separately:

- **Full autonomous-cycle trials** test the whole company loop. The CEO worker chooses the work itself;
  nothing is assigned to it.
- **Capability tests** give one worker a specific task with a known correct answer, to measure one skill
  at a time, for example judging permissions or auditing someone else's work.

| Milestone | Status |
|---|---|
| Real model calls through the Model Gateway with pre-spend budget reservation and audit | **Verified** |
| Full autonomous-cycle trials | **In development**: several stages of the cycle have completed with real models; the full cycle has not yet completed end to end |
| Capability tests | **In development**: findings feed directly into fixes before the next test |
| Every real call is reserved against an approved cap before it starts | **Verified** |

Every outcome, including a wait or a failure, is recorded with its cause and leads to a concrete fix.
Two lessons shape the current roadmap: claims without evidence must be rejected mechanically, and a
capability that exists in code is not yet a capability an AI worker can use.

## In development

| Area | Status |
|---|---|
| Founder Control Center (web), organization view and master plan | In development, tested locally |
| Founder's Office and Morning Briefing | In development, tested locally |
| Always-on operations service with a persistent company database and approval queue | In development, not deployed |
| Capability Gateway and technology intelligence (registry of tools, skills, MCP servers, APIs) | In development |
| Read-only research over company documents | In development |
| Venture portfolio with lifecycle gates | In development |

## Planned

- Creator Class, the first AI content creation business INFINORA plans to operate.
- Comparing several model providers through the same gateway.
- More autonomy, granted step by step as verification matures.
