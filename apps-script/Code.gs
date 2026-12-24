// Daruma backup. Paste into Extensions > Apps Script of your Google Sheet.
// Set a script property named TOKEN (Project settings > Script properties), then
// Deploy > New deployment > Web app, execute as Me, access Anyone. Put the /exec URL and the token in Daruma's Settings.

var HABITS = 'Habits', LOG = 'Log';

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'The request was not JSON.' }); }
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token) return reply({ ok: false, error: 'Add a TOKEN script property in Apps Script first.' });
  if (req.token !== token) return reply({ ok: false, error: "The token doesn't match the one in the script." });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (req.action === 'backup') {
      if (!req.state || !Array.isArray(req.state.habits) || typeof req.state.log !== 'object') return reply({ ok: false, error: 'The backup had no habits in it.' });
      var rows = toRows(req.state);
      write(ss, HABITS, rows.habits);
      write(ss, LOG, rows.log);
      return reply({ ok: true });
    }
    if (req.action === 'restore') return reply({ ok: true, state: fromRows(read(ss, HABITS), read(ss, LOG)) });
    return reply({ ok: false, error: 'Unknown action.' });
  } finally {
    lock.releaseLock();
  }
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function toRows(state) {
  var names = {};
  var habits = [['id', 'name', 'colour', 'order', 'start']];
  state.habits.forEach(function (h, i) { names[h.id] = h.name; habits.push([h.id, h.name, h.color, i + 1, h.start]); });
  var log = [];
  Object.keys(state.log).forEach(function (id) {
    if (!(id in names)) return;
    Object.keys(state.log[id]).forEach(function (d) { if (state.log[id][d]) log.push([d, id, names[id], true]); });
  });
  log.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
  return { habits: habits, log: [['date', 'habit_id', 'habit', 'done']].concat(log) };
}

function fromRows(habitRows, logRows) {
  var habits = habitRows.slice(1).filter(function (r) { return r[0] !== ''; })
    .sort(function (a, b) { return Number(a[3]) - Number(b[3]); })
    .map(function (r) { return { id: String(r[0]), name: String(r[1]), color: String(r[2]), start: day(r[4]) }; });
  var log = {};
  habits.forEach(function (h) { log[h.id] = {}; });
  logRows.slice(1).forEach(function (r) {
    var id = String(r[1]);
    if (log[id] && (r[3] === true || String(r[3]).toUpperCase() === 'TRUE')) log[id][day(r[0])] = true;
  });
  return { habits: habits, log: log };
}

// Sheets may turn a typed date into a Date; hand it back as YYYY-MM-DD.
function day(v) {
  return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v);
}

function write(ss, name, rows) {
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clearContents();
  var range = sheet.getRange(1, 1, rows.length, rows[0].length);
  range.setNumberFormat('@'); // keep dates as plain text
  range.setValues(rows);
}

function read(ss, name) {
  var sheet = ss.getSheetByName(name);
  return sheet ? sheet.getDataRange().getValues() : [];
}
