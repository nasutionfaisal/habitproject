// Run: node apps-script/Code.test.mjs  (checks the Sheet row conversion round-trips)
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ctx = { Utilities: { formatDate: d => d.toISOString().slice(0, 10) }, Session: { getScriptTimeZone: () => 'UTC' } };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('./Code.gs', import.meta.url), 'utf8'), ctx);

const state = {
  habits: [{ id: 'b', name: 'Read', color: 'ink', start: '2026-12-01' }, { id: 'a', name: 'Walk', color: 'jade', start: '2026-12-20' }],
  log: { a: { '2026-12-21': true, '2026-12-20': true }, b: { '2026-12-02': true }, gone: { '2026-12-03': true } }
};
const plain = x => JSON.parse(JSON.stringify(x)); // vm objects come from another realm
const rows = plain(ctx.toRows(state));
assert.deepEqual(rows.habits[1], ['b', 'Read', 'ink', 1, '2026-12-01']);
assert.deepEqual(rows.log.map(r => r[0]), ['date', '2026-12-02', '2026-12-20', '2026-12-21']);

// What Sheets hands back: text-formatted cells, so numbers and booleans may come back as strings.
const asText = rs => rs.map(r => r.map(String));
const back = ctx.fromRows(asText(rows.habits), asText(rows.log));
assert.deepEqual(plain(back), { habits: state.habits, log: { a: state.log.a, b: state.log.b } });

// A date cell Sheets converted (made inside the vm so instanceof Date holds) anyway still comes back as YYYY-MM-DD.
const dated = ctx.fromRows([['id'], ['x', 'X', 'ink', 1, vm.runInContext("new Date('2026-12-05T00:00:00Z')", ctx)]], [['date'], [vm.runInContext("new Date('2026-12-06T00:00:00Z')", ctx), 'x', 'X', true]]);
assert.equal(dated.habits[0].start, '2026-12-05');
assert.ok(dated.log.x['2026-12-06']);

console.log('Code.gs row conversion: ok');
