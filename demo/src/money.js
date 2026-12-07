// SPDX-License-Identifier: Apache-2.0
// Money is always an integer number of micro-USD (1 USD = 1,000,000). No floating-point money.
export const MICRO_PER_USD = 1_000_000;

export function assertMicroUsd(value, label = 'amount') {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${label} must be a non-negative integer micro-USD, got ${value}`);
  }
  return value;
}

/** Display only. Never feed the result back into arithmetic. */
export function formatUsd(micro) {
  assertMicroUsd(micro);
  const whole = Math.floor(micro / MICRO_PER_USD);
  const frac = String(micro % MICRO_PER_USD).padStart(6, '0');
  return `$${whole}.${frac}`;
}
