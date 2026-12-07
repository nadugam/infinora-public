// SPDX-License-Identifier: Apache-2.0
import { CAPABILITY_LEVELS, createCompanyState, formatUsd, runCycle, SCENARIOS, verifyChain } from '../src/index.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
};

let current = null;
let entries = [];

function render(scenario) {
  current = runCycle({ scenario });
  entries = current.audit.map((e) => ({ ...e, data: structuredClone(e.data) }));
  for (const b of $('scenarios').children) b.classList.toggle('active', b.dataset.s === scenario);
  $('scenario-desc').textContent = SCENARIOS[scenario];
  $('pipeline').replaceChildren(
    ...Object.entries(current.steps).map(([step, state]) => el('li', { class: `step ${state}` }, el('span', {}, step.replace('_', ' ')), el('small', {}, state.replace('_', ' ')))),
  );
  $('outcome').textContent = current.outcome;
  $('timeline').replaceChildren(...current.timeline.map((t) => el('li', {}, el('b', {}, t.step), ' ', t.text)));
  const pct = Math.min(100, (current.budget.settled / current.budget.limit) * 100);
  $('meter-fill').style.width = `${pct.toFixed(2)}%`;
  $('budget-text').textContent = `Spent ${formatUsd(current.budget.settled)} of ${formatUsd(current.budget.limit)} · ${current.calls.length} mock model calls · open reservations ${formatUsd(current.budget.reserved)}`;
  $('calls').replaceChildren(
    ...current.calls.map((c) => el('tr', {}, el('td', {}, c.role), el('td', {}, c.purpose), el('td', {}, `${c.reservedMicroUsd}µ$`), el('td', {}, `${c.costMicroUsd}µ$`))),
  );
  $('approvals').replaceChildren(
    ...(current.pendingApprovals.length
      ? current.pendingApprovals.map((a) => el('li', {}, `${a.id} · ${a.action} · requested by ${a.requestedBy} · ${a.state}`))
      : [el('li', { class: 'muted' }, 'None pending.')]),
  );
  renderAudit();
  $('verify-result').textContent = '—';
  $('verify-result').className = 'badge';
}

function renderAudit(broken) {
  $('audit').replaceChildren(
    ...entries.map((e) =>
      el('tr', { class: broken !== undefined && e.seq >= broken ? 'broken' : '' }, el('td', {}, e.seq), el('td', {}, e.actor), el('td', {}, e.type), el('td', { class: 'mono' }, `${e.hash.slice(0, 12)}…`), el('td', { class: 'mono' }, `${e.prevHash.slice(0, 12)}…`)),
    ),
  );
}

function renderCaps() {
  const state = createCompanyState();
  $('caps').replaceChildren(
    ...Object.entries(state.capabilities).map(([id, c]) => {
      const idx = CAPABILITY_LEVELS.indexOf(c.level);
      return el(
        'div',
        { class: 'cap' },
        el('div', { class: 'cap-head' }, el('b', {}, id), el('span', { class: 'muted' }, ` ${c.roles.join(', ')} · ${c.grade}`)),
        el('div', { class: 'ladder' }, ...CAPABILITY_LEVELS.map((lvl, i) => el('span', { class: i <= idx ? 'on' : '', title: lvl }, ''))),
        el('small', { class: 'muted' }, c.level.replaceAll('_', ' ')),
      );
    }),
  );
}

$('scenarios').append(...Object.keys(SCENARIOS).map((s) => {
  const b = el('button', { type: 'button' }, s);
  b.dataset.s = s;
  b.addEventListener('click', () => render(s));
  return b;
}));
$('tamper').addEventListener('click', () => {
  if (entries.length > 2) {
    entries[2].data = { ...entries[2].data, forged: true };
    $('verify-result').textContent = 'entry #2 edited — press Verify';
    $('verify-result').className = 'badge warn';
  }
});
$('verify').addEventListener('click', () => {
  const v = verifyChain(entries);
  $('verify-result').textContent = v.ok ? `intact · ${v.length} entries` : `BROKEN at #${v.brokenAt} · ${v.reason}`;
  $('verify-result').className = `badge ${v.ok ? 'ok' : 'bad'}`;
  renderAudit(v.ok ? undefined : v.brokenAt);
});
renderCaps();
render('productive');
