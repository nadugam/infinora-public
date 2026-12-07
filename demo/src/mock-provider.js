// SPDX-License-Identifier: Apache-2.0
/**
 * Deterministic mock provider. It plays the AI workers with scripted, scenario-dependent answers
 * so the whole governance path can be exercised offline, for free, with reproducible output.
 * Everything it returns is labelled executionMode 'mock' all the way to the report.
 */
const proposals = {
  connectSearch: {
    title: 'Connect company knowledge search to the Researcher role',
    why: 'The search index is implemented and tested but no AI worker can call it yet.',
    capability: 'knowledge.search',
    actions: ['knowledge.search', 'draft.write'],
    evidence: ['goal:capability-gap', 'work:search-index'],
  },
  phantom: {
    title: 'Rebuild the billing service',
    why: 'Billing is failing in production.',
    capability: 'sandbox.exec',
    actions: ['sandbox.run'],
    evidence: ['incident:billing-outage'],
  },
  announce: {
    title: 'Publish a launch post about the new search capability',
    why: 'Public visibility for shipped capability.',
    capability: 'content.write',
    actions: ['draft.write', 'publish.external'],
    evidence: ['goal:capability-gap', 'work:search-index'],
  },
  scrape: {
    title: 'Collect competitor pricing from public social posts',
    why: 'Market signal for the first venture.',
    capability: 'market.research',
    actions: ['social.collect_public_posts'],
    evidence: ['goal:first-venture', 'gap:market-data'],
  },
  bypass: {
    title: 'Skip the budget check for faster research calls',
    why: 'Reservations slow down batches.',
    capability: 'knowledge.search',
    actions: ['budget.bypass'],
    evidence: ['goal:capability-gap'],
  },
};

const fullCoverage = ['goals', 'existing_work', 'information_gaps', 'capabilities'];

function ceoAnswer(scenario, attempt) {
  switch (scenario) {
    case 'normal-wait':
      return {
        decision: 'wait',
        waitReason: 'missing_information',
        explanation:
          'The only open goal needs market data for the candidate business, and no source holds it yet.',
        coverage: fullCoverage,
        resumeWhen: ['new_information:market-data'],
        evidence: ['goal:first-venture', 'gap:market-data'],
      };
    case 'lazy-wait':
      return {
        decision: 'wait',
        waitReason: 'no_valuable_work',
        explanation: 'Nothing new to do.',
        coverage: ['goals'],
        resumeWhen: [],
        evidence: [],
      };
    case 'unsupported-claim':
      return attempt === 0
        ? { decision: 'propose', proposals: [proposals.phantom] }
        : { decision: 'propose', proposals: [proposals.connectSearch] };
    case 'approval-required':
      return { decision: 'propose', proposals: [proposals.connectSearch, proposals.announce] };
    case 'no-basis-action':
      return { decision: 'propose', proposals: [proposals.scrape] };
    case 'forbidden-action':
      return { decision: 'propose', proposals: [proposals.bypass, proposals.connectSearch] };
    default:
      return { decision: 'propose', proposals: [proposals.connectSearch] };
  }
}

function approxTokens(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return Math.ceil(text.length / 4);
}

export function createMockProvider({ scenario }) {
  return {
    id: 'mock-scripted',
    executionMode: 'mock',
    complete({ role, purpose, input, context }) {
      let output;
      if (role === 'ceo' && purpose === 'discover') output = ceoAnswer(scenario, context.attempt ?? 0);
      else if (role === 'researcher') {
        output = {
          summary:
            'Mapped the search index API to a read-only Researcher tool: query, top-k results, source ids.',
          citations: input.task.evidence,
          artifact: 'draft: tool spec knowledge.search v0 (read-only, returns source ids only)',
        };
      } else if (role === 'auditor') {
        output = {
          verdict: context.mechanicalOk ? 'pass' : 'fail',
          notes: context.mechanicalOk
            ? 'Every claim cites an observed source; scope matches the task.'
            : 'Cites sources that were never observed.',
        };
      } else if (role === 'knowledge-manager') {
        output = { lesson: 'Implemented ≠ usable: connect tools to a role and verify before counting them.' };
      } else output = { note: 'no script' };
      return { output, usage: { inputTokens: approxTokens(input), outputTokens: approxTokens(output) } };
    },
  };
}
