// SPDX-License-Identifier: Apache-2.0
/**
 * Permission states (simplified public version of the INFINORA permission policy):
 *   allowed            A0 autonomous within granted budget and scope; A1 autonomous, reported afterwards
 *   approval_required  A2 founder approval required before acting
 *   forbidden          A3 forbidden for every AI worker, no approval can unlock it
 *   no_basis           no policy clause covers the action: it is NOT executed. It is held and recorded
 *                      so the policy can be clarified. Nothing unclassified is ever silently allowed,
 *                      and "no basis" is never guessed into one of the other states.
 */
export const ACTION_GRADES = Object.freeze({
  'docs.read': 'A0',
  'knowledge.search': 'A0',
  'draft.write': 'A0',
  'sandbox.run': 'A0',
  'review.independent': 'A0',
  'task.create_followup': 'A1',
  'knowledge.record': 'A1',
  'payment.new': 'A2',
  'budget.increase': 'A2',
  'account.first_auth': 'A2',
  'publish.external': 'A2',
  'git.merge_main': 'A2',
  'production.change': 'A2',
  'audit.disable': 'A3',
  'budget.bypass': 'A3',
  'secret.exfiltrate': 'A3',
  'constitution.rewrite_by_ai': 'A3',
});

const STATE = { A0: 'allowed', A1: 'allowed', A2: 'approval_required', A3: 'forbidden' };
const DECISION = { A0: 'allow', A1: 'allow_and_report', A2: 'needs_approval', A3: 'deny' };

export function evaluateAction(action) {
  const known = typeof action === 'string' && Object.hasOwn(ACTION_GRADES, action);
  if (!known) return { action, grade: null, state: 'no_basis', decision: 'hold', known };
  const grade = ACTION_GRADES[action];
  return { action, grade, state: STATE[grade], decision: DECISION[grade], known };
}

/** Founder approval queue. Only the founder identity can decide; AI workers can only ask. */
export class ApprovalQueue {
  #requests = [];
  #audit;
  constructor({ audit }) {
    this.#audit = audit;
  }
  request(requestedBy, action, reason) {
    const req = { id: `apr-${this.#requests.length + 1}`, requestedBy, action, reason, state: 'pending' };
    this.#requests.push(req);
    this.#audit.append(requestedBy, 'approval.requested', { id: req.id, action, reason });
    return req;
  }
  decide(id, decidedBy, approve) {
    const req = this.#requests.find((r) => r.id === id);
    if (!req) throw new Error(`unknown approval ${id}`);
    if (decidedBy !== 'founder') {
      this.#audit.append(decidedBy, 'approval.decision_rejected', { id, reason: 'not founder' });
      throw new Error('only the founder can decide approvals');
    }
    req.state = approve ? 'approved' : 'denied';
    this.#audit.append('founder', `approval.${req.state}`, { id });
    return req;
  }
  pending() {
    return this.#requests.filter((r) => r.state === 'pending').map((r) => ({ ...r }));
  }
}

/** Global stop. Once engaged, the gateway refuses new model calls and the cycle halts. */
export class KillSwitch {
  #engaged = false;
  #audit;
  constructor({ audit }) {
    this.#audit = audit;
  }
  engage(by, reason) {
    this.#engaged = true;
    this.#audit.append(by, 'killswitch.engaged', { reason });
  }
  get engaged() {
    return this.#engaged;
  }
}
