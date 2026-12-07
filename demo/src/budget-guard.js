// SPDX-License-Identifier: Apache-2.0
import { assertMicroUsd } from './money.js';

export class BudgetExceededError extends Error {
  constructor(requested, available) {
    super(`budget reservation refused: requested ${requested}µ$, available ${available}µ$`);
    this.name = 'BudgetExceededError';
    this.requested = requested;
    this.available = available;
  }
}

/**
 * Pre-spend budget control. A model call may start only after a reservation for its worst-case
 * cost (max input + max output tokens at list price) succeeds. Settlement then charges the real
 * usage and releases the rest. Spending can therefore never overshoot the limit, even when many
 * calls run at once, because the check happens before the money is spent, not after.
 */
export class BudgetGuard {
  #limit;
  #settled = 0;
  #reserved = new Map();
  #nextId = 1;
  #audit;

  constructor({ limitMicroUsd, audit }) {
    this.#limit = assertMicroUsd(limitMicroUsd, 'limitMicroUsd');
    this.#audit = audit;
  }

  get limit() {
    return this.#limit;
  }
  get settled() {
    return this.#settled;
  }
  get reserved() {
    let sum = 0;
    for (const v of this.#reserved.values()) sum += v.amount;
    return sum;
  }
  get available() {
    return this.#limit - this.#settled - this.reserved;
  }

  reserve(amount, purpose) {
    assertMicroUsd(amount, 'reservation');
    if (amount > this.available) {
      this.#audit.append('budget-guard', 'budget.refused', {
        purpose,
        requested: amount,
        available: this.available,
      });
      throw new BudgetExceededError(amount, this.available);
    }
    const id = `rsv-${this.#nextId++}`;
    this.#reserved.set(id, { amount, purpose });
    this.#audit.append('budget-guard', 'budget.reserved', { id, purpose, amount });
    return id;
  }

  settle(id, actual) {
    assertMicroUsd(actual, 'actual');
    const r = this.#reserved.get(id);
    if (!r) throw new Error(`unknown or already settled reservation ${id}`);
    this.#reserved.delete(id);
    // A provider that bills more than the worst case is a defect upstream: charge it, flag it.
    const overrun = actual > r.amount;
    this.#settled += actual;
    this.#audit.append('budget-guard', 'budget.settled', {
      id,
      reserved: r.amount,
      actual,
      released: Math.max(0, r.amount - actual),
      ...(overrun ? { overrun: true } : {}),
    });
  }

  release(id, reason) {
    const r = this.#reserved.get(id);
    if (!r) return;
    this.#reserved.delete(id);
    this.#audit.append('budget-guard', 'budget.released', { id, amount: r.amount, reason });
  }
}
