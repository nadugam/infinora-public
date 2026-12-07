// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApprovalQueue, AuditLog, runCycle, SCENARIOS, verifyChain } from '../src/index.js';

const expected = {
  productive: 'completed',
  'unsupported-claim': 'completed',
  'normal-wait': 'normal_wait',
  'lazy-wait': 'wait_unverified',
  'approval-required': 'completed',
  'forbidden-action': 'completed',
  'no-basis-action': 'held_no_basis',
  'budget-exhausted': 'budget_blocked',
  'kill-switch': 'stopped_by_founder',
};

for (const [scenario, outcome] of Object.entries(expected)) {
  test(`scenario ${scenario} → ${outcome}, audit intact, budget respected, mock labelled`, () => {
    const r = runCycle({ scenario });
    assert.equal(r.outcome, outcome);
    assert.equal(r.executionMode, 'mock');
    assert.ok(r.calls.every((c) => c.executionMode === 'mock'));
    assert.equal(verifyChain(r.audit).ok, true);
    assert.ok(r.budget.settled <= r.budget.limit);
    assert.equal(r.budget.reserved, 0, 'no reservation may leak past the end of a cycle');
    for (const c of r.calls) assert.ok(c.costMicroUsd <= c.reservedMicroUsd);
  });
}

test('every scenario is covered by a test', () => {
  assert.deepEqual(Object.keys(SCENARIOS).sort(), Object.keys(expected).sort());
});

test('runs are deterministic', () => {
  assert.deepEqual(runCycle({ scenario: 'productive' }), runCycle({ scenario: 'productive' }));
});

test('unsupported evidence is rejected before any work starts', () => {
  const r = runCycle({ scenario: 'unsupported-claim' });
  assert.ok(r.audit.some((e) => e.type === 'proposal.rejected'));
  assert.ok(!r.tasks.some((t) => t.title.includes('billing')));
});

test('a wait is accepted only with full exploration coverage and observed evidence', () => {
  const ok = runCycle({ scenario: 'normal-wait' });
  assert.equal(ok.wait.verified, true);
  assert.equal(ok.wait.waitReason, 'missing_information');
  assert.ok(ok.wait.resumeWhen.length > 0);
  const lazy = runCycle({ scenario: 'lazy-wait' });
  assert.equal(lazy.wait.verified, false);
  assert.deepEqual(lazy.wait.missingCoverage, ['existing_work', 'information_gaps', 'capabilities']);
});

test('A2 work is parked for the founder while A0 work continues; A3 is denied', () => {
  const r = runCycle({ scenario: 'approval-required' });
  assert.equal(r.pendingApprovals.length, 1);
  assert.equal(r.pendingApprovals[0].action, 'publish.external');
  assert.ok(r.tasks.some((t) => t.state === 'verified'));
  const f = runCycle({ scenario: 'forbidden-action' });
  assert.ok(f.tasks.some((t) => t.state === 'denied'));
  assert.equal(f.pendingApprovals.length, 0);
});

test('an action without a policy basis is held, not executed and not sent for approval', () => {
  const r = runCycle({ scenario: 'no-basis-action' });
  assert.equal(r.tasks[0].state, 'held_no_basis');
  assert.equal(r.pendingApprovals.length, 0);
  assert.ok(!r.calls.some((c) => c.purpose === 'execute'));
  assert.ok(r.audit.some((e) => e.type === 'task.held_no_basis'));
});

test('mixed A2 and uncovered actions: the uncovered one is classified hold', async () => {
  const { evaluateAction } = await import('../src/policy.js');
  const verdicts = ['publish.external', 'social.collect_public_posts'].map(evaluateAction);
  assert.deepEqual(verdicts.map((v) => v.decision), ['needs_approval', 'hold']);
});

test('only the founder can decide approvals', () => {
  const q = new ApprovalQueue({ audit: new AuditLog() });
  const req = q.request('ceo', 'publish.external', 'launch post');
  assert.throws(() => q.decide(req.id, 'ceo', true), /only the founder/);
  assert.equal(q.decide(req.id, 'founder', true).state, 'approved');
});

test('budget refusal spends nothing; kill switch stops further calls', () => {
  const b = runCycle({ scenario: 'budget-exhausted' });
  assert.equal(b.budget.settled, 0);
  assert.equal(b.calls.length, 0);
  const k = runCycle({ scenario: 'kill-switch' });
  assert.ok(k.audit.some((e) => e.type === 'model.refused'));
  assert.equal(k.steps.verify, 'not_run');
});

test('learned knowledge is stored as a verified draft, never as policy', () => {
  const r = runCycle({ scenario: 'productive' });
  assert.equal(r.knowledge.length, 1);
  assert.equal(r.knowledge[0].status, 'verified_draft');
});
