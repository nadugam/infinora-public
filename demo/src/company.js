// SPDX-License-Identifier: Apache-2.0
/**
 * The demo company's observable state. In the full system this comes from PostgreSQL (company
 * memory, work items, capability registry); here it is a fixed fixture so runs are reproducible.
 */

/** Capability maturity ladder. Code existing is not the same as an AI worker being able to use it. */
export const CAPABILITY_LEVELS = [
  'designed',
  'implemented',
  'unit_tested',
  'integration_tested',
  'mock_run',
  'connected_to_worker',
  'worker_used_and_verified',
  'operations_verified',
];

export const levelIndex = (level) => CAPABILITY_LEVELS.indexOf(level);
export const USABLE_LEVEL = 'connected_to_worker';

export function createCompanyState() {
  return {
    sources: {
      'goal:capability-gap': 'Close the gap between implemented features and what AI workers can actually use.',
      'goal:first-venture': 'Validate a first venture with real market evidence before building.',
      'work:search-index': 'Knowledge search index: implemented, unit + integration tested, not connected to any role.',
      'work:audit-chain': 'Hash-chained audit log: in operation.',
      'gap:market-data': 'No market data source is connected; venture validation is blocked on information.',
    },
    capabilities: {
      'knowledge.search': { level: 'connected_to_worker', roles: ['researcher', 'auditor'], grade: 'A0' },
      'sandbox.exec': { level: 'integration_tested', roles: ['engineer'], grade: 'A0' },
      'content.write': { level: 'connected_to_worker', roles: ['researcher'], grade: 'A0' },
      'market.research': { level: 'designed', roles: ['researcher'], grade: 'A2' },
    },
    workers: [
      { id: 'w-ceo', role: 'ceo' },
      { id: 'w-res', role: 'researcher' },
      { id: 'w-eng', role: 'engineer' },
      { id: 'w-aud', role: 'auditor' },
      { id: 'w-km', role: 'knowledge-manager' },
    ],
    knowledge: [],
  };
}
