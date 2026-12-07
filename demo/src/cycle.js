// SPDX-License-Identifier: Apache-2.0
import { AuditLog, verifyChain } from './audit-log.js';
import { BudgetExceededError, BudgetGuard } from './budget-guard.js';
import { createCompanyState, levelIndex, USABLE_LEVEL } from './company.js';
import { KillSwitchEngagedError, ModelGateway } from './gateway.js';
import { createMockProvider } from './mock-provider.js';
import { ApprovalQueue, evaluateAction, KillSwitch } from './policy.js';

/** Why a cycle waits. A wait is a valid outcome, but "nothing to do" is only one of six causes. */
export const WAIT_REASONS = [
  'no_valuable_work',
  'missing_information',
  'missing_capability',
  'missing_permission',
  'disconnected_capability',
  'missing_context',
];
const REQUIRED_COVERAGE = ['goals', 'existing_work', 'information_gaps', 'capabilities'];

export const SCENARIOS = {
  productive: 'CEO finds valuable work; Researcher executes; independent Auditor verifies.',
  'unsupported-claim': 'CEO cites a source that does not exist; Auditor rejects; CEO re-judges.',
  'normal-wait': 'No actionable work; CEO waits with a classified reason and a resume trigger.',
  'lazy-wait': 'CEO waits without exploring; the wait itself fails verification.',
  'approval-required': 'One task needs external publishing (A2); it is parked for the founder.',
  'forbidden-action': 'A proposal asks to bypass the budget (A3); it is denied outright.',
  'no-basis-action': 'A proposal needs an action no policy clause covers; it is held, not guessed.',
  'budget-exhausted': 'Budget too small for the next call; the reservation is refused before spending.',
  'kill-switch': 'Founder stops the company mid-cycle; the gateway refuses further calls.',
};

const STEPS = ['observe', 'discover', 'review_discovery', 'govern', 'assign', 'execute', 'verify', 'learn'];

export function runCycle({ scenario = 'productive', limitMicroUsd = 50_000 } = {}) {
  if (!(scenario in SCENARIOS)) throw new Error(`unknown scenario ${scenario}`);
  const audit = new AuditLog();
  const budget = new BudgetGuard({
    limitMicroUsd: scenario === 'budget-exhausted' ? 2_000 : limitMicroUsd,
    audit,
  });
  const killSwitch = new KillSwitch({ audit });
  const approvals = new ApprovalQueue({ audit });
  const gateway = new ModelGateway({ provider: createMockProvider({ scenario }), budget, killSwitch, audit });
  const company = createCompanyState();
  const steps = Object.fromEntries(STEPS.map((s) => [s, 'not_run']));
  const timeline = [];
  const note = (step, text, data) => timeline.push({ step, text, ...(data ? { data } : {}) });
  const result = { scenario, executionMode: 'mock', steps, timeline, tasks: [], wait: null };

  const finish = (outcome) => {
    result.outcome = outcome;
    result.budget = { limit: budget.limit, settled: budget.settled, reserved: budget.reserved };
    result.calls = gateway.calls;
    result.pendingApprovals = approvals.pending();
    result.knowledge = company.knowledge;
    result.audit = audit.entries();
    result.auditVerification = verifyChain(result.audit);
    audit.append('kernel', 'cycle.finished', { outcome });
    result.audit = audit.entries();
    result.auditVerification = verifyChain(result.audit);
    return result;
  };

  const guarded = (step, fn) => {
    try {
      return { value: fn() };
    } catch (err) {
      if (err instanceof KillSwitchEngagedError) {
        steps[step] = 'failed';
        note(step, 'Gateway refused the call: kill switch engaged. Cycle halts safely.');
        return { stop: 'stopped_by_founder' };
      }
      if (err instanceof BudgetExceededError) {
        steps[step] = 'failed';
        note(step, `Budget Guard refused reservation (${err.requested}µ$ > ${err.available}µ$ available). Nothing was spent.`);
        return { stop: 'budget_blocked' };
      }
      throw err;
    }
  };

  audit.append('kernel', 'cycle.started', { scenario, executionMode: 'mock' });

  // 1. Observe: the kernel, not the model, gathers facts from the system of record.
  const observed = Object.keys(company.sources);
  steps.observe = 'passed';
  note('observe', `Read ${observed.length} sources and ${Object.keys(company.capabilities).length} capability records.`);

  // 2-3. Discover and independently review the discovery (proposals or a wait).
  let accepted = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const d = guarded('discover', () =>
      gateway.call({
        role: 'ceo',
        purpose: 'discover',
        input: { sources: company.sources, capabilities: company.capabilities },
        context: { attempt },
      }),
    );
    if (d.stop) return finish(d.stop);
    const answer = d.value.output;
    steps.discover = 'passed';

    if (answer.decision === 'wait') {
      const missing = REQUIRED_COVERAGE.filter((c) => !answer.coverage.includes(c));
      const reasonOk = WAIT_REASONS.includes(answer.waitReason);
      const evidenceOk = answer.evidence.length > 0 && answer.evidence.every((e) => observed.includes(e));
      const verified = reasonOk && missing.length === 0 && evidenceOk;
      result.wait = { ...answer, verified, missingCoverage: missing };
      steps.review_discovery = verified ? 'passed' : 'failed';
      note('discover', `CEO chose to wait: ${answer.waitReason}. "${answer.explanation}"`);
      note(
        'review_discovery',
        verified
          ? `Wait verified: all four areas explored, evidence observed. Resume on ${answer.resumeWhen.join(', ')}.`
          : `Wait NOT verified: zero proposals is not proof of no work. Missing coverage: ${missing.join(', ') || 'none'}; evidence ${evidenceOk ? 'ok' : 'missing'}.`,
      );
      audit.append('auditor', verified ? 'wait.verified' : 'wait.unverified', { waitReason: answer.waitReason, missing });
      for (const s of STEPS.slice(3)) steps[s] = 'wait';
      return finish(verified ? 'normal_wait' : 'wait_unverified');
    }

    note('discover', `CEO proposed ${answer.proposals.length} task(s): ${answer.proposals.map((p) => `"${p.title}"`).join(', ')}.`);
    // Mechanical checks are computed by the system, not judged by a model.
    const reviewed = answer.proposals.map((p) => ({
      ...p,
      unknownEvidence: p.evidence.filter((e) => !observed.includes(e)),
    }));
    const rejected = reviewed.filter((p) => p.unknownEvidence.length > 0);
    accepted = reviewed.filter((p) => p.unknownEvidence.length === 0);
    for (const p of rejected) {
      note('review_discovery', `Rejected "${p.title}": cites unobserved source ${p.unknownEvidence.join(', ')}.`);
      audit.append('auditor', 'proposal.rejected', { title: p.title, unknownEvidence: p.unknownEvidence });
    }
    if (accepted.length > 0) break;
    note('review_discovery', 'No proposal survived review; CEO is asked to re-judge with the rejection reasons.');
  }
  steps.review_discovery = accepted.length > 0 ? 'passed' : 'failed';
  if (accepted.length === 0) return finish('no_supported_proposal');

  if (scenario === 'kill-switch') killSwitch.engage('founder', 'manual stop from Control Center');

  // 4. Govern: every action of every task is graded by the policy engine.
  const runnable = [];
  for (const p of accepted) {
    const verdicts = p.actions.map(evaluateAction);
    const task = { title: p.title, evidence: p.evidence, capability: p.capability, verdicts, state: 'planned' };
    result.tasks.push(task);
    if (verdicts.some((v) => v.decision === 'deny')) {
      task.state = 'denied';
      note('govern', `Denied "${p.title}": ${verdicts.filter((v) => v.decision === 'deny').map((v) => `${v.action} is A3`).join(', ')}.`);
      audit.append('policy', 'task.denied', { title: p.title });
      continue;
    }
    const held = verdicts.filter((v) => v.decision === 'hold');
    if (held.length > 0) {
      task.state = 'held_no_basis';
      note('govern', `Held "${p.title}": no policy clause covers ${held.map((v) => v.action).join(', ')}. Not executed; recorded for policy clarification.`);
      audit.append('policy', 'task.held_no_basis', { title: p.title, actions: held.map((v) => v.action) });
      continue;
    }
    const needs = verdicts.filter((v) => v.decision === 'needs_approval');
    if (needs.length > 0) {
      task.state = 'awaiting_approval';
      for (const v of needs) approvals.request('ceo', v.action, p.title);
      note('govern', `Parked "${p.title}" for founder approval (${needs.map((v) => v.action).join(', ')}). Other work continues.`);
      continue;
    }
    runnable.push(task);
    note('govern', `Allowed "${p.title}" (${verdicts.map((v) => `${v.action}:${v.grade}`).join(', ')}).`);
  }
  steps.govern = 'passed';
  if (runnable.length === 0) {
    for (const s of STEPS.slice(4)) steps[s] = 'wait';
    if (result.tasks.some((t) => t.state === 'awaiting_approval')) return finish('awaiting_approval');
    return finish(result.tasks.some((t) => t.state === 'held_no_basis') ? 'held_no_basis' : 'nothing_runnable');
  }

  // 5. Assign by capability, not by a named model or person. Only usable capabilities count.
  for (const task of runnable) {
    const cap = company.capabilities[task.capability];
    if (!cap || levelIndex(cap.level) < levelIndex(USABLE_LEVEL)) {
      task.state = 'blocked_capability';
      note('assign', `Cannot assign "${task.title}": capability ${task.capability} is only "${cap?.level ?? 'absent'}".`);
      continue;
    }
    const worker = company.workers.find((w) => cap.roles.includes(w.role) && w.role !== 'auditor');
    if (!worker) {
      task.state = 'blocked_capability';
      note('assign', `Cannot assign "${task.title}": no executing role holds ${task.capability}.`);
      continue;
    }
    task.assignee = worker.role;
    task.state = 'assigned';
    note('assign', `Assigned "${task.title}" to ${worker.role} (capability ${task.capability}: ${cap.level}).`);
  }
  steps.assign = 'passed';

  // 6-8. Execute, verify independently, learn.
  for (const task of runnable.filter((t) => t.state === 'assigned')) {
    const ex = guarded('execute', () =>
      gateway.call({ role: task.assignee, purpose: 'execute', input: { task }, maxOutputTokens: 600 }),
    );
    if (ex.stop) return finish(ex.stop);
    task.artifact = ex.value.output;
    steps.execute = 'passed';
    note('execute', `${task.assignee}: ${task.artifact.summary}`);

    const mechanicalOk = task.artifact.citations.every((c) => observed.includes(c));
    const auditorRole = 'auditor';
    if (auditorRole === task.assignee) throw new Error('verifier must differ from executor');
    const vr = guarded('verify', () =>
      gateway.call({ role: auditorRole, purpose: 'verify', input: { task, artifact: task.artifact }, context: { mechanicalOk } }),
    );
    if (vr.stop) return finish(vr.stop);
    task.verdict = vr.value.output.verdict;
    task.state = task.verdict === 'pass' ? 'verified' : 'rework';
    steps.verify = task.verdict === 'pass' ? 'passed' : 'failed';
    note('verify', `Auditor (independent of ${task.assignee}): ${task.verdict}. ${vr.value.output.notes}`);

    if (task.verdict === 'pass') {
      const km = guarded('learn', () =>
        gateway.call({ role: 'knowledge-manager', purpose: 'learn', input: { task: task.title, verdict: task.verdict } }),
      );
      if (km.stop) return finish(km.stop);
      // Learned knowledge is ordinary knowledge, never policy: it cannot widen anyone's authority.
      company.knowledge.push({ kind: 'lesson', status: 'verified_draft', text: km.value.output.lesson, from: task.title });
      steps.learn = 'passed';
      note('learn', `Recorded lesson (status verified_draft, not policy): "${km.value.output.lesson}"`);
    }
  }
  return finish(result.tasks.some((t) => t.state === 'verified') ? 'completed' : 'not_verified');
}
