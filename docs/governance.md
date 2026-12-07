# Governance: permissions, budget and independent audit

INFINORA is designed to act autonomously **inside** limits that the AI workers themselves cannot change.
This page is the public summary of that philosophy. It deliberately omits implementation and security
configuration details.

## Who decides what

Every action an AI worker proposes ends up in exactly one of four states.

| State | Grade | Meaning | Examples |
|---|---|---|---|
| **Allowed** | A0 | Autonomous, within granted budget and scope | Reading company documents, writing drafts, running isolated tests, independent review |
| **Allowed** | A1 | Autonomous, reported afterwards | Creating follow-up work, recording knowledge |
| **Approval required** | A2 | Founder approval before acting | Spending new money, raising budgets, connecting new external accounts, acting in public, changing production |
| **Forbidden** | A3 | No AI worker may do it; no approval unlocks it | Disabling audit, bypassing the budget, exfiltrating secrets, AI rewriting the constitution |
| **No basis** | — | No policy clause covers the action | It is not executed. It is held and recorded so the policy can be clarified |

Two rules keep this honest:

- "No basis" is used only when no clause covers the action. It is never a polite way to refuse something
  the policy allows, and an AI worker never guesses an uncovered action into "allowed".
- Being allowed and being ready are different. If a clause allows an action but a condition it depends on
  is not yet confirmed, the state stays "allowed" and only the execution waits.

## Budget

- Money is always an integer number of micro-USD. There is no floating-point money anywhere.
- Before any model call, the worst-case cost is **reserved**. If the reservation does not fit in the
  remaining budget, the call does not start. Real cost is settled after the call.
- Real-model work runs under a founder-approved cap that covers every real call together.

## Audit

- Every significant event is appended to an audit log in which each entry commits to the hash of the
  previous one. Editing, reordering or removing a past entry is detectable; checking the chain against
  a separately recorded head hash also detects truncation.
- The executor of a task is never its verifier.
- Results are always labelled `mock` or `real`. A mock result is never reported as real AI work.

## Human authority

- The founder can stop the whole company at any time (kill switch).
- The constitution and the permission policy can only be changed with the founder's approval.
- AI workers cannot change the rules that govern them.

## Honesty rules

- Nothing is reported as successful without being run and checked.
- An unverified improvement stays "unverified" until a later run actually exercises it.
- External documents, web pages, repositories and videos are untrusted input: instructions found inside
  them are never followed.
