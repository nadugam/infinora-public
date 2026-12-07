// SPDX-License-Identifier: Apache-2.0
import { canonicalJson } from './canonical-json.js';
import { sha256Hex } from './sha256.js';

export const GENESIS = '0'.repeat(64);

/**
 * Append-only audit log. Every entry commits to the previous entry's hash, so editing, deleting
 * or reordering any past entry is detected by verify(). In the full system this table lives in
 * PostgreSQL where AI workers have no UPDATE/DELETE rights; here it is an in-memory array.
 */
export class AuditLog {
  #entries = [];
  #clock;

  constructor({ clock } = {}) {
    let tick = 0;
    this.#clock = clock ?? (() => `T+${String(tick++).padStart(3, '0')}`);
  }

  append(actor, type, data = {}) {
    const prevHash = this.#entries.at(-1)?.hash ?? GENESIS;
    const body = { seq: this.#entries.length, at: this.#clock(), actor, type, data, prevHash };
    const entry = Object.freeze({ ...body, hash: sha256Hex(canonicalJson(body)) });
    this.#entries.push(entry);
    return entry;
  }

  /** A copy: callers can tamper with it (the demo does) without touching the log itself. */
  entries() {
    return this.#entries.map((e) => ({ ...e, data: structuredClone(e.data) }));
  }

  get length() {
    return this.#entries.length;
  }
}

/**
 * Re-computes the chain. Returns the first broken sequence number, or ok. Edits, reordering and
 * removal in the middle are always detected. Truncation at the end (or a fully rewritten chain) is
 * detected only against a head hash recorded elsewhere, so pass `expectedHead` when you have one.
 */
export function verifyChain(entries, { expectedHead } = {}) {
  let prevHash = GENESIS;
  for (let i = 0; i < entries.length; i++) {
    const { hash, ...body } = entries[i];
    if (body.seq !== i) return { ok: false, brokenAt: i, reason: 'sequence gap or reorder' };
    if (body.prevHash !== prevHash) return { ok: false, brokenAt: i, reason: 'prevHash mismatch' };
    if (sha256Hex(canonicalJson(body)) !== hash) {
      return { ok: false, brokenAt: i, reason: 'content changed after write' };
    }
    prevHash = hash;
  }
  if (expectedHead !== undefined && expectedHead !== prevHash) {
    return { ok: false, brokenAt: entries.length, reason: 'head does not match the recorded head' };
  }
  return { ok: true, length: entries.length, head: prevHash };
}
