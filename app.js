'use strict';
// Daruma design prototype: local data only, Sheet sync not wired.

const KEY = 'daruma.v1';
const view = document.getElementById('view');
const bar = document.getElementById('bar');
const toast = document.getElementById('toast');
const live = document.getElementById('live');

const PATHS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  sort: '<path d="m21 16-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  grip: '<path d="M4 9h16M4 15h16"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'
};
const icon = (n, w = 1.8) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[n]}</svg>`;
const COLORS = ['ink', 'coral', 'tangerine', 'amber', 'jade', 'sky'];
const hue = h => `--hc: var(--habit-${h.color || 'ink'})${h.color === 'amber' ? '; --hc-on: var(--habit-on-light)' : ''}`;

// dates as local YYYY-MM-DD strings
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const daysBetween = (a, b) => Math.round((b - a) / 86400000);
const fmt = (d, o) => d.toLocaleDateString('en-GB', o);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Trust boundary: data from storage or the Sheet is checked before use. Returns null if unusable.
function clean(s) {
  if (!s || !Array.isArray(s.habits) || typeof s.log !== 'object' || s.log === null) return null;
  const habits = s.habits.filter(h => h && typeof h.id === 'string' && typeof h.name === 'string' && h.name.trim() && DAY.test(h.start))
    .map(h => ({ id: h.id, name: h.name.trim().slice(0, 40), start: h.start, color: COLORS.includes(h.color) ? h.color : 'ink' }));
  const log = {};
  habits.forEach(h => { log[h.id] = {}; Object.keys(s.log[h.id] || {}).forEach(d => { if (DAY.test(d) && s.log[h.id][d]) log[h.id][d] = true; }); });
  return { habits, log };
}
const load = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) || fallback; } catch { return fallback; } };

let state = clean(load(KEY, null)) || { habits: [], log: {} };
let settings = load(KEY + '.sheet', { url: '', token: '' });
let sync = load(KEY + '.sync', { at: '', error: '', dirty: false });
let syncing = false;
const storeSync = () => localStorage.setItem(KEY + '.sync', JSON.stringify(sync));
const connected = () => !!(settings.url && settings.token);
const save = () => { localStorage.setItem(KEY, JSON.stringify(state)); sync.dirty = true; storeSync(); schedulePush(2000); };

// Google Sheets backup through the Apps Script web app (apps-script/Code.gs).
// A string body goes as text/plain, so the browser sends no CORS preflight, which Apps Script can't answer.
async function call(action, extra) {
  let r;
  try { r = await fetch(settings.url, { method: 'POST', body: JSON.stringify({ token: settings.token, action, ...extra }) }); }
  catch { throw new Error("Couldn't reach the Sheet. Check your connection and the web app URL."); }
  if (!r.ok) throw new Error(`The Sheet answered with error ${r.status}.`);
  let j;
  try { j = await r.json(); } catch { throw new Error("That URL didn't answer like the Daruma script. Use the web app URL that ends in /exec."); }
  if (!j.ok) throw new Error(j.error || 'The Sheet refused the request.');
  return j;
}
let pushTimer;
function schedulePush(ms) {
  if (!connected()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(push, ms);
}
async function push() {
  if (!connected() || syncing || !navigator.onLine) return;
  syncing = true; refreshSettings();
  const sent = JSON.stringify(state);
  try {
    await call('backup', { state });
    sync = { at: new Date().toISOString(), error: '', dirty: JSON.stringify(state) !== sent };
  } catch (e) { sync.error = e.message; }
  syncing = false; storeSync(); refreshSettings();
  if (sync.dirty && !sync.error) schedulePush(2000);
}
async function restore(btn) {
  if (!connected() || syncing) return;
  if (!confirm("Replace every habit and day on this phone with the copy in your Sheet? This can't be undone.")) return;
  syncing = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Restoring…';
  try {
    const j = await call('restore');
    const s = clean(j.state);
    if (!s) throw new Error("The Sheet's data didn't look like Daruma data, so nothing was changed.");
    state = s; localStorage.setItem(KEY, JSON.stringify(state));
    sync = { at: new Date().toISOString(), error: '', dirty: false };
    storeSync(); syncing = false;
    location.hash = '#/today';
  } catch (e) { sync.error = e.message; storeSync(); syncing = false; refreshSettings(); }
}
// update the status line in place, so text being typed in Settings survives
const refreshSettings = () => { const el = document.getElementById('sync-status'); if (el) el.innerHTML = syncStatus(); };
window.addEventListener('online', () => { if (sync.dirty) schedulePush(0); });
if (sync.dirty) schedulePush(1000);

const done = (id, day) => !!(state.log[id] && state.log[id][day]);
function toggle(id, day) {
  state.log[id] = state.log[id] || {};
  if (state.log[id][day]) delete state.log[id][day]; else state.log[id][day] = true;
  save();
}
function tally(h) {
  const t = today(), start = parse(h.start);
  const total = Math.max(0, daysBetween(start, t) + 1);
  const kept = Object.keys(state.log[h.id] || {}).filter(k => k >= h.start && k <= iso(t)).length;
  return { total, kept, pct: total ? Math.round(kept / total * 100) : 0 };
}

// one dot per day, oldest first; the row is filled out with days still to come
function dots(h, cols, cap) {
  const t = today(), { total } = tally(h);
  const n = Math.min(total, cap), cells = Math.max(cols, Math.ceil(n / cols) * cols);
  let s = '';
  for (let i = 0; i < cells; i++) {
    if (i >= n) { s += '<span class="d d--later"></span>'; continue; }
    const day = iso(addDays(t, i - n + 1));
    s += `<span class="d${done(h.id, day) ? ' d--on' : ''}${i === n - 1 ? ' d--today' : ''}"></span>`;
  }
  return `<div class="grid" style="--cols: ${cols}" aria-hidden="true">${s}</div>`;
}

let toastTimer;
function say(msg, action) {
  clearTimeout(toastTimer);
  toast.innerHTML = '';
  if (!msg) return;
  const span = document.createElement('span'); span.textContent = msg; toast.append(span);
  if (action) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'textbtn'; b.textContent = action.label;
    b.addEventListener('click', () => { action.run(); say(''); });
    toast.append(b);
  }
  toastTimer = setTimeout(() => say(''), 8000);
}

// screens: each returns [main, bar]
const homeBar = `<a class="circle" href="#/settings" aria-label="Settings">${icon('settings')}</a>
  <a class="circle circle--ink" href="#/new" aria-label="Add a habit">${icon('plus', 2)}</a>
  <a class="circle" href="#/reorder" aria-label="Reorder habits">${icon('sort')}</a>`;

function screenToday() {
  const key = iso(today());
  if (!state.habits.length) {
    return [`<div class="top"><h1>Your habits</h1></div>
      <div class="card empty"><h2>Nothing to tick yet.</h2><p>Add a habit with the plus below. It shows up here every day.</p></div>`, homeBar];
  }
  const n = state.habits.filter(h => done(h.id, key)).length;
  const cards = state.habits.map(h => {
    const { total, kept } = tally(h), on = done(h.id, key);
    return `<li class="card habit" style="${hue(h)}">
      <div class="habit__head">
        <a class="habit__link habit__name" href="#/habit/${h.id}">${esc(h.name)}</a>
        <button type="button" class="check" data-check="${h.id}" aria-pressed="${on}" aria-label="${esc(h.name)}, done today">${icon('check', 2.4)}</button>
      </div>
      <p class="count"><b>${kept}</b><span>/ ${plural(total, 'day')}</span></p>
      ${dots(h, 30, 90)}
    </li>`;
  }).join('');
  return [`<div class="top"><h1>Your habits</h1><span class="pill num">${Math.round(n / state.habits.length * 100)}% done</span></div>
    <ul class="list">${cards}</ul>`, homeBar];
}

function screenHabit(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return notFound();
  const { total, kept, pct } = tally(h), on = done(h.id, iso(today()));
  return [`<div class="card record" style="${hue(h)}">
      <div class="top" style="margin: 0; padding: 0"><h1>${esc(h.name)}</h1>
        <a class="textbtn kebab" href="#/edit/${h.id}" aria-label="Edit ${esc(h.name)}">${icon('more', 2.4)}</a></div>
      <ul class="stats">
        <li><b>${total}</b> ${total === 1 ? 'day' : 'days'} total</li>
        <li><b>${kept}</b> ${kept === 1 ? 'day' : 'days'} completed</li>
        <li><b>${pct}%</b> of days since you started</li>
      </ul>
      ${dots(h, 12, Infinity)}
    </div>`,
    `<a class="circle" href="#/today" aria-label="Close">${icon('x')}</a>
     <button type="button" class="circle circle--check" style="${hue(h)}" data-check="${h.id}" aria-pressed="${on}" aria-label="${esc(h.name)}, done today">${icon('check', 2.4)}</button>
     <a class="pill" href="#/habit/${h.id}/calendar">${icon('calendar')}View calendar</a>`];
}

function screenCalendar(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return notFound();
  const t = today(), start = parse(h.start);
  const months = [];
  for (let m = new Date(t.getFullYear(), t.getMonth(), 1); m >= new Date(start.getFullYear(), start.getMonth(), 1); m = new Date(m.getFullYear(), m.getMonth() - 1, 1)) months.push(m);
  const heads = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<abbr title="${d}">${d[0]}</abbr>`).join('');
  const blocks = months.map(m => {
    const len = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    let cells = '<span></span>'.repeat((m.getDay() + 6) % 7);
    for (let d = 1; d <= len; d++) {
      const day = new Date(m.getFullYear(), m.getMonth(), d), k = iso(day);
      if (k < h.start) cells += '<span></span>';
      else if (day > t) cells += '<span class="day-later" aria-hidden="true"></span>';
      else {
        const isToday = k === iso(t);
        cells += `<button type="button" class="day${isToday ? ' day--today' : ''}" data-day="${k}" aria-pressed="${done(h.id, k)}" aria-label="${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}${isToday ? ', today' : ''}"></button>`;
      }
    }
    return `<section class="month" aria-label="${fmt(m, { month: 'long', year: 'numeric' })}"><h2>${fmt(m, { month: 'long', year: m.getFullYear() === t.getFullYear() ? undefined : 'numeric' })}</h2><div class="cal">${heads}${cells}</div></section>`;
  }).join('');
  return [`<div class="top"><a class="textbtn" href="#/habit/${h.id}">${icon('back')}${esc(h.name)}</a></div>
    <div class="card stack" data-habit="${h.id}" style="${hue(h)}">
      <p class="hint" style="margin: 0">Tap a day to fix it.</p>${blocks}</div>`, ''];
}

function screenForm(id) {
  const h = id ? state.habits.find(x => x.id === id) : null;
  if (id && !h) return notFound();
  const color = h ? h.color || 'ink' : 'ink';
  const swatches = COLORS.map(c => `<label class="swatch" style="--hc: var(--habit-${c})"><input type="radio" name="color" value="${c}"${c === color ? ' checked' : ''} aria-label="${c[0].toUpperCase() + c.slice(1)}"><span></span></label>`).join('');
  const back = h ? '#/habit/' + h.id : '#/today';
  return [`<form class="form" id="habit-form" novalidate data-id="${h ? h.id : ''}">
      <div class="formtop"><a class="textbtn" href="${back}">Cancel</a><h1>${h ? 'Edit habit' : 'New habit'}</h1>
        <button type="submit" class="textbtn textbtn--strong">Save</button></div>
      <div class="card field"><label for="name">Name</label>
        <input class="input input--big" id="name" name="name" type="text" maxlength="40" autocomplete="off" required aria-required="true" aria-describedby="name-help" value="${h ? esc(h.name) : ''}">
        <p class="help" id="name-help">What you do, in a few words.</p></div>
      <div class="card field"><p class="label" id="colour-label">Colour</p><div class="swatches" role="radiogroup" aria-labelledby="colour-label">${swatches}</div></div>
      <div class="card field"><label for="start">Start date</label>
        <input class="input" id="start" name="start" type="date" required aria-required="true" aria-describedby="start-help" value="${h ? h.start : iso(today())}" max="${iso(today())}">
        <p class="help" id="start-help">The record counts from this day.</p></div>
      ${h ? '<button type="button" class="btn btn--danger" id="delete">Delete habit</button>' : ''}
    </form>`, ''];
}

function screenReorder() {
  const rows = state.habits.map(h => `<li class="card" data-id="${h.id}"><span class="habit__name">${esc(h.name)}</span>
    <button type="button" class="handle" aria-label="Move ${esc(h.name)}" aria-describedby="sort-hint">${icon('grip', 2)}</button></li>`).join('');
  return [`<div class="top"><h1>Reorder</h1><a class="textbtn textbtn--strong" href="#/today">Done</a></div>
    <p class="hint" id="sort-hint">Drag a handle. Or focus it and press the up and down arrows.</p>
    <ul class="list sort" id="sort">${rows}</ul>`, ''];
}

function syncStatus() {
  const when = sync.at ? fmt(new Date(sync.at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  let pill, line, cls = '';
  if (!connected()) [pill, line] = ['Not connected', 'Nothing leaves this phone.'];
  else if (syncing) [pill, line] = ['Working…', 'Talking to your Sheet.'];
  else if (sync.error) [pill, line, cls] = ['Backup failed', `${sync.error} Your changes are safe on this phone.`, ' help--error'];
  else if (sync.dirty) [pill, line] = ['Waiting', navigator.onLine ? 'Backing up in a moment.' : 'Backs up when you are online.'];
  else if (sync.at) [pill, line] = ['Backed up', `Last backup ${when}.`];
  else [pill, line] = ['Connected', 'The first backup runs after your next change.'];
  return `<span class="pill">${pill}</span><span class="${cls.trim()}">${esc(line)}</span>`;
}

function screenSettings() {
  return [`<div class="top"><h1>Settings</h1><a class="textbtn textbtn--strong" href="#/today">Done</a></div>
    <form class="card" id="sheet-form" novalidate>
      <h2>Back up to Google Sheets</h2>
      <p class="status" id="sync-status" aria-live="polite">${syncStatus()}</p>
      <div class="field"><label for="url">Web app URL</label>
        <input class="input" id="url" name="url" type="url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(settings.url)}" aria-describedby="url-help">
        <p class="help" id="url-help">From Deploy, then Web app, in your Sheet's Apps Script.</p></div>
      <div class="field"><label for="token">Token</label>
        <input class="input" id="token" name="token" type="password" autocomplete="off" value="${esc(settings.token)}" aria-describedby="token-help">
        <p class="help" id="token-help">The secret you set in the script.</p></div>
      <div class="actions"><button type="submit" class="btn">Save and back up</button>
        <button type="button" class="btn btn--quiet" id="restore" aria-disabled="${!connected()}" aria-describedby="restore-help">Restore from Sheet</button>
        <p class="help" id="restore-help">${connected() ? 'Replaces everything on this phone with the Sheet’s copy.' : 'Connect a Sheet first.'}</p></div>
    </form>`, ''];
}

function notFound() {
  return [`<div class="top"><a class="textbtn" href="#/today">${icon('back')}Your habits</a></div>
    <div class="card empty"><h2>That habit is gone.</h2><p>It was deleted, or the link is old.</p></div>`, ''];
}

// wiring
function render() {
  const [, route, id, sub] = (location.hash || '#/today').split('/');
  const map = { today: screenToday, habit: () => sub === 'calendar' ? screenCalendar(id) : screenHabit(id), new: () => screenForm(), edit: () => screenForm(id), reorder: screenReorder, settings: screenSettings };
  const [main, actions] = (map[route] || screenToday)();
  view.innerHTML = main; bar.innerHTML = actions; bar.hidden = !actions;
  const h1 = view.querySelector('h1');
  document.title = route && route !== 'today' && map[route] && h1 ? `${h1.textContent}, Daruma` : 'Daruma';
  if (route === 'reorder') wireSort();
}

document.addEventListener('click', e => {
  const c = e.target.closest('[data-check]');
  if (c) {
    const id = c.dataset.check, inBar = !!c.closest('#bar');
    toggle(id, iso(today()));
    render();
    (inBar ? bar : view).querySelector(`[data-check="${id}"]`).focus();
    return;
  }
  const d = e.target.closest('[data-day]');
  if (d) {
    const id = d.closest('[data-habit]').dataset.habit, k = d.dataset.day;
    toggle(id, k);
    d.setAttribute('aria-pressed', done(id, k));
    return;
  }
  if (e.target.closest('#delete')) {
    const id = document.getElementById('habit-form').dataset.id;
    const i = state.habits.findIndex(x => x.id === id), h = state.habits[i], log = state.log[id];
    state.habits.splice(i, 1); delete state.log[id]; save();
    location.hash = '#/today';
    say(`Deleted ${h.name}.`, { label: 'Undo', run: () => { state.habits.splice(i, 0, h); state.log[id] = log; save(); render(); } });
    return;
  }
  const r = e.target.closest('#restore');
  if (r && r.getAttribute('aria-disabled') !== 'true') restore(r);
});

view.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'habit-form') {
    const nameEl = f.elements.namedItem('name'); // f.name is the form's own name, not the field
    const name = nameEl.value.trim(), start = f.start.value, color = f.elements.namedItem('color').value || 'ink';
    const nameOk = name.length > 0, startOk = /^\d{4}-\d{2}-\d{2}$/.test(start) && start <= iso(today());
    setError(nameEl, nameOk ? '' : 'Give the habit a name.', 'What you do, in a few words.');
    setError(f.start, startOk ? '' : 'Pick a start date, today or earlier.', 'The record counts from this day.');
    if (!nameOk) return nameEl.focus();
    if (!startOk) return f.start.focus();
    if (f.dataset.id) { const h = state.habits.find(x => x.id === f.dataset.id); Object.assign(h, { name, start, color }); save(); location.hash = '#/habit/' + h.id; }
    else { const id = 'h' + Date.now().toString(36); state.habits.push({ id, name, start, color }); state.log[id] = {}; save(); location.hash = '#/today'; }
  }
  if (f.id === 'sheet-form') {
    const url = f.url.value.trim(), token = f.token.value.trim();
    const urlOk = !url || /^https:\/\/script\.google\.com\/.+\/exec$/.test(url), tokenOk = !url || token.length > 0;
    setError(f.url, urlOk ? '' : 'Use the web app URL from script.google.com that ends in /exec.', "From Deploy, then Web app, in your Sheet's Apps Script.");
    setError(f.token, tokenOk ? '' : 'Enter the token you set in the script.', 'The secret you set in the script.');
    if (!urlOk) return f.url.focus();
    if (!tokenOk) return f.token.focus();
    settings = { url, token };
    localStorage.setItem(KEY + '.sheet', JSON.stringify(settings));
    sync = { at: '', error: '', dirty: connected() };
    storeSync();
    render(); // the status line shows the result; no toast
    document.getElementById('url').focus();
    if (connected()) push();
  }
});
view.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true') setError(e.target, '', e.target.dataset.help); });

function setError(input, msg, help) {
  const p = document.getElementById(input.id + '-help');
  input.dataset.help = help;
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  p.textContent = msg || help;
  p.classList.toggle('help--error', !!msg);
}

// drag to reorder, plus arrow keys on the handle
function wireSort() {
  const list = document.getElementById('sort');
  const commit = () => { const order = [...list.children].map(li => li.dataset.id); state.habits.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save(); };
  const gap = () => parseFloat(getComputedStyle(list).rowGap) || 0;
  list.addEventListener('keydown', e => {
    const handle = e.target.closest('.handle'); if (!handle) return;
    const li = handle.closest('li');
    if (e.key === 'ArrowUp' && li.previousElementSibling) list.insertBefore(li, li.previousElementSibling);
    else if (e.key === 'ArrowDown' && li.nextElementSibling) list.insertBefore(li.nextElementSibling, li);
    else return;
    e.preventDefault(); handle.focus(); commit();
    live.textContent = `${li.querySelector('.habit__name').textContent}, position ${[...list.children].indexOf(li) + 1} of ${list.children.length}.`;
  });
  list.addEventListener('pointerdown', e => {
    const handle = e.target.closest('.handle'); if (!handle) return;
    const li = handle.closest('li'); let startY = e.clientY;
    handle.setPointerCapture(e.pointerId);
    li.classList.add('is-dragging');
    const move = ev => {
      let dy = ev.clientY - startY;
      for (;;) { // a fast flick can cross several rows in one event
        const prev = li.previousElementSibling, next = li.nextElementSibling;
        const step = el => el.offsetHeight + gap();
        if (next && dy > step(next) / 2) { const s = step(next); list.insertBefore(next, li); startY += s; dy -= s; }
        else if (prev && -dy > step(prev) / 2) { const s = step(prev); list.insertBefore(li, prev); startY -= s; dy += s; }
        else break;
      }
      li.style.transform = `translateY(${dy}px)`;
    };
    const up = () => { li.classList.remove('is-dragging'); li.style.transform = ''; handle.removeEventListener('pointermove', move); commit(); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up, { once: true });
    handle.addEventListener('pointercancel', up, { once: true });
  });
}

window.addEventListener('hashchange', () => { render(); view.focus({ preventScroll: true }); window.scrollTo(0, 0); });
render();
