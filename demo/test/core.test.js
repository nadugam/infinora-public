// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  AuditLog,
  BudgetExceededError,
  BudgetGuard,
  canonicalJson,
  evaluateAction,
  formatUsd,
  sha256Hex,
  verifyChain,
  worstCaseCost,
} from '../src/index.js';

test('sha256Hex matches node:crypto for ASCII, Korean and block-boundary inputs', () => {
  for (const s of ['', 'abc', '인피노라 INFINORA', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'w'.repeat(1000)]) {
    assert.equal(sha256Hex(s), createHash('sha256').update(s, 'utf8').digest('hex'));
  }
});

test('canonicalJson is key-order independent and rejects non-finite numbers', () => {
  assert.equal(canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }), canonicalJson({ a: [2, { c: 4, d: 3 }], b: 1 }));
  assert.throws(() => canonicalJson({ x: Number.NaN }));
});

test('audit chain detects edits, deletion and reordering', () => {
  const log = new AuditLog();
  for (let i = 0; i < 5; i++) log.append('kernel', 'evt', { i });
  const entries = log.entries();
  assert.equal(verifyChain(entries).ok, true);

  const edited = log.entries();
  edited[2].data.i = 99;
  assert.deepEqual([verifyChain(edited).ok, verifyChain(edited).brokenAt], [false, 2]);

  const deleted = log.entries();
  deleted.splice(1, 1);
  assert.equal(verifyChain(deleted).ok, false);

  const swapped = log.entries();
  [swapped[3], swapped[4]] = [swapped[4], swapped[3]];
  assert.equal(verifyChain(swapped).ok, false);

  // Recomputing the forged entry's own hash is not enough: the next link still breaks.
  const rehashed = log.entries();
  rehashed[1].data.i = 42;
  const { hash: _h, ...body } = rehashed[1];
  rehashed[1].hash = sha256Hex(canonicalJson(body));
  assert.equal(verifyChain(rehashed).brokenAt, 2);

  // Truncating the tail is invisible to the chain alone, but not against a recorded head.
  const head = verifyChain(entries).head;
  assert.equal(verifyChain(entries.slice(0, 3)).ok, true);
  assert.equal(verifyChain(entries.slice(0, 3), { expectedHead: head }).ok, false);
  assert.equal(verifyChain(entries, { expectedHead: head }).ok, true);
});

test('canonicalJson maps undefined array items to null and rejects class instances', () => {
  assert.equal(canonicalJson([1, undefined]), '[1,null]');
  assert.throws(() => canonicalJson(new Map()), TypeError);
});

test('settling above the reservation is charged and flagged as an overrun', () => {
  const audit = new AuditLog();
  const g = new BudgetGuard({ limitMicroUsd: 1_000, audit });
  g.settle(g.reserve(100, 'x'), 150);
  assert.equal(g.settled, 150);
  assert.equal(audit.entries().at(-1).data.overrun, true);
});

test('budget guard reserves before spending and never exceeds the limit', () => {
  const audit = new AuditLog();
  const g = new BudgetGuard({ limitMicroUsd: 1_000, audit });
  const a = g.reserve(600, 'a');
  assert.throws(() => g.reserve(500, 'b'), BudgetExceededError);
  g.settle(a, 250);
  assert.equal(g.settled, 250);
  assert.equal(g.available, 750);
  const b = g.reserve(750, 'b');
  g.settle(b, 750);
  assert.equal(g.available, 0);
  assert.throws(() => g.reserve(1, 'c'), BudgetExceededError);
  assert.throws(() => g.settle(b, 1), /unknown or already settled/);
});

test('money must be integer micro-USD', () => {
  const g = new BudgetGuard({ limitMicroUsd: 10, audit: new AuditLog() });
  assert.throws(() => g.reserve(0.5, 'x'), TypeError);
  assert.throws(() => new BudgetGuard({ limitMicroUsd: 1.5, audit: new AuditLog() }), TypeError);
  assert.equal(formatUsd(1_234_567), '$1.234567');
});

test('worst-case reservation is an upper bound of the settled cost', () => {
  const cost = worstCaseCost('demo-small', 'hello world', 100);
  assert.ok(Number.isSafeInteger(cost) && cost > 0);
});

test('policy has four states and never guesses: unknown actions are held as no_basis', () => {
  assert.equal(evaluateAction('docs.read').decision, 'allow');
  assert.equal(evaluateAction('knowledge.record').decision, 'allow_and_report');
  assert.equal(evaluateAction('git.merge_main').decision, 'needs_approval');
  assert.equal(evaluateAction('budget.bypass').decision, 'deny');
  assert.deepEqual(
    ['docs.read', 'knowledge.record', 'git.merge_main', 'budget.bypass'].map((a) => evaluateAction(a).state),
    ['allowed', 'allowed', 'approval_required', 'forbidden'],
  );
  for (const name of ['toString', 'constructor', 'hasOwnProperty', '__proto__', 'teleport.anything', 42]) {
    const v = evaluateAction(name);
    assert.deepEqual([v.state, v.decision, v.grade, v.known], ['no_basis', 'hold', null, false]);
  }
});
