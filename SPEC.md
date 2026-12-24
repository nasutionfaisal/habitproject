# Daruma: spec

A personal habit tracker for one iPhone. No streaks: the record only counts up.

## Platform
- PWA: plain HTML, CSS and JS, no framework, no build step. Installed through Safari's "Add to Home Screen".
- Hosted on GitHub Pages from a public repo. The code holds no secrets.
- Works offline through a service worker. The Geist font is bundled locally, not loaded from Google Fonts.
- Built on Windows. No Mac, no paid Apple Developer account.

## Habits
- Binary: done or not done, once per day, every day. No weekly schedules, no counts.
- Fields: name (up to 40 characters), colour (Ink, Coral, Tangerine, Amber, Jade or Sky), start date (default today, never in the future).
- No end date. Text only, no per-habit icons.
- Add, edit and delete (with 8-second Undo). Reorder by drag on the Reorder screen, or with the arrow keys on a focused handle.

## Screens
- **Your habits:** "N% done" for today. One card per habit with its name, a check button, "kept / days since start", and a dot grid of the last 90 days. Floating bar: Settings, Add, Reorder.
- **Habit:** days total, days completed, % since start, and the full dot grid. Bar: Close, check today, View calendar.
- **Calendar:** month grids, weeks start Monday. Tap any past day to fix it.
- **New / Edit habit**, **Reorder**, **Settings**.
- Dots: habit colour = done, grey = missed, faint = still to come. Yellow ring = today, and yellow means nothing else.
- Light and dark mode follow the iPhone setting.
- Language: English.

## Data
- The phone is the master copy, stored in localStorage.
- Backup to Google Sheets through an Apps Script web app ("Anyone with link") with a secret token. The URL and token are entered in Settings and saved on the phone only.
- The full data is pushed about 2 s after each change. If offline, the next change retries.
- Sheet layout: tab `Habits` (id, name, colour, order, start) and tab `Log` (date, habit, done). Both are rewritten on each push.
- "Restore from Sheet" overwrites the phone's data after a confirm dialog. No merging. No JSON export.

## App icon
- The Daruma eyes: left eye scribbled in, right eye empty. Thin black line (5 on a 180 grid) on white. The only scribble in the app.
- Shipped as a 180×180 PNG `apple-touch-icon`.

## Out of v1
Streaks, reminders, widgets, Apple Health, notes, an overview/stats screen, end dates, multi-device sync.
