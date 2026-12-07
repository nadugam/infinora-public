// SPDX-License-Identifier: Apache-2.0
import { BudgetExceededError } from './budget-guard.js';
import { assertMicroUsd } from './money.js';

/**
 * Illustrative prices in micro-USD per million tokens. They are NOT any vendor's real price list;
 * the point is the mechanism: integer math and a worst-case reservation before every call.
 */
export const DEMO_PRICES = Object.freeze({
  'demo-small': { inputPerMTok: 1_000_000, outputPerMTok: 5_000_000 },
  'demo-large': { inputPerMTok: 3_000_000, outputPerMTok: 15_000_000 },
});

const ceilDiv = (a, b) => Math.floor((a + b - 1) / b);

/** Upper bound on input tokens: at most one token per UTF-16 unit, never an under-estimate. */
export function maxInputTokens(text) {
  return text.length + 16;
}

export function worstCaseCost(model, inputText, maxOutputTokens) {
  const p = DEMO_PRICES[model];
  if (!p) throw new Error(`unknown model ${model}`);
  const microTimesM =
    maxInputTokens(inputText) * p.inputPerMTok + maxOutputTokens * p.outputPerMTok;
  return ceilDiv(microTimesM, 1_000_000);
}

export function actualCost(model, usage) {
  const p = DEMO_PRICES[model];
  return ceilDiv(usage.inputTokens * p.inputPerMTok + usage.outputTokens * p.outputPerMTok, 1_000_000);
}

export class KillSwitchEngagedError extends Error {
  constructor() {
    super('kill switch engaged: model calls are refused');
    this.name = 'KillSwitchEngagedError';
  }
}

/**
 * Model Gateway: the single door to any model provider. Every call passes the kill switch,
 * reserves its worst-case cost in the Budget Guard, runs, settles the real cost and is audited.
 * Providers are adapters ({ id, executionMode, complete }) so models can be swapped without
 * touching workers. This public demo ships only the deterministic mock provider.
 */
export class ModelGateway {
  #provider;
  #budget;
  #kill;
  #audit;
  calls = [];

  constructor({ provider, budget, killSwitch, audit }) {
    if (!['mock', 'real'].includes(provider.executionMode)) {
      throw new Error('provider must declare executionMode mock|real');
    }
    this.#provider = provider;
    this.#budget = budget;
    this.#kill = killSwitch;
    this.#audit = audit;
  }

  call({ role, purpose, model = 'demo-small', input, maxOutputTokens = 400, context = {} }) {
    if (this.#kill.engaged) {
      this.#audit.append('gateway', 'model.refused', { role, purpose, reason: 'kill switch' });
      throw new KillSwitchEngagedError();
    }
    const inputText = typeof input === 'string' ? input : JSON.stringify(input);
    const reserve = worstCaseCost(model, inputText, maxOutputTokens);
    const rsv = this.#budget.reserve(reserve, `${role}:${purpose}`);
    let res;
    try {
      res = this.#provider.complete({ role, purpose, model, input, maxOutputTokens, context });
    } catch (err) {
      this.#budget.release(rsv, 'provider error');
      throw err;
    }
    // Charge what the provider reports, even above the reservation: the Budget Guard flags overruns.
    const usage = { inputTokens: res.usage.inputTokens, outputTokens: res.usage.outputTokens };
    const cost = assertMicroUsd(actualCost(model, usage));
    this.#budget.settle(rsv, cost);
    const record = {
      role,
      purpose,
      model,
      provider: this.#provider.id,
      executionMode: this.#provider.executionMode,
      usage,
      reservedMicroUsd: reserve,
      costMicroUsd: cost,
    };
    this.calls.push(record);
    this.#audit.append('gateway', 'model.called', record);
    return { output: res.output, ...record };
  }
}

export { BudgetExceededError };
