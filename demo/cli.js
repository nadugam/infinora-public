#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Usage: node demo/cli.js [scenario|--all] [--json] [--tamper]
import { formatUsd, runCycle, SCENARIOS, verifyChain } from './src/index.js';

const args = process.argv.slice(2);
const json = args.includes('--json');
const tamper = args.includes('--tamper');
const names = args.includes('--all') ? Object.keys(SCENARIOS) : [args.find((a) => !a.startsWith('--')) ?? 'productive'];

for (const name of names) {
  if (!(name in SCENARIOS)) {
    console.error(`unknown scenario "${name}". Choose one of: ${Object.keys(SCENARIOS).join(', ')}`);
    process.exit(2);
  }
  const r = runCycle({ scenario: name });
  if (json) {
    console.log(JSON.stringify(r, null, 2));
    continue;
  }
  console.log(`\n=== ${name} — ${SCENARIOS[name]}`);
  console.log('executionMode: mock (no real AI was called; costs are computed, not billed)');
  for (const t of r.timeline) console.log(`  [${t.step}] ${t.text}`);
  console.log(`  outcome: ${r.outcome}`);
  console.log(`  steps:   ${Object.entries(r.steps).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  console.log(`  budget:  spent ${formatUsd(r.budget.settled)} of ${formatUsd(r.budget.limit)} (reserved now ${formatUsd(r.budget.reserved)}), ${r.calls.length} model calls`);
  console.log(`  audit:   ${r.audit.length} entries, chain ${r.auditVerification.ok ? 'intact' : 'BROKEN'}`);
  if (tamper && r.audit.length > 2) {
    const forged = r.audit.map((e) => ({ ...e }));
    forged[2] = { ...forged[2], data: { ...forged[2].data, amount: 1 } };
    const v = verifyChain(forged);
    console.log(`  tamper:  edited entry #2 → verify: ${v.ok ? 'not detected (bug!)' : `detected at #${v.brokenAt} (${v.reason})`}`);
  }
}
