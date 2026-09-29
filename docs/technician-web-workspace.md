# Technician web workspace

The dashboard counts active assignments separately from completed records. Its
summary cards open matching Work filters; Completed this month opens History
with its month filter selected. Priority work puts open jobs past their
scheduled date first, then ongoing and scheduled jobs. Recent outcomes include
Resolved and Beyond Repair records and open a read-only job preview.

Work provides a compact Status dropdown (All active, Requested, Scheduled, Ongoing),
an independent urgency filter (Any urgency, Overdue, Due today), and search by
asset name/property number. Priority sorting puts overdue work first, followed
by ongoing, scheduled, and requested jobs; scheduled-date and asset-name sorts
are also available. Status counts reflect the urgency/search restrictions.
Desktop jobs use full-width compact rows, with cards on narrow screens.
Requested jobs open Schedule, scheduled jobs offer Start work, and ongoing jobs
open the completion form through Complete work. Row actions use icon buttons
with hover/focus tooltips and accessible labels. Details and asset history remain
available. History shows actual work performed, outcome, completion date,
technician, and resulting condition, with period, type, and outcome filters.
Missing legacy values are labeled explicitly. The Technician sidebar contains Work, Calendar,
and History. Head Technician coordination pages keep their existing routes.

Overdue days use the scheduled maintenance date; there is no separate due-date
field. Completed-this-month counts use the actual completion date and the local
current month, independently of the calendar's selected month. Missing historical
completion dates are not inferred from scheduled dates. The API response is
limited to 200 records; the interface explains that counts/search cover loaded
records when the limit is reached.

Completion opens a dialog showing the asset, property number, reported problem,
location, and current status. A separate review precedes submission. Client
validation covers work performed, resulting condition, completion/follow-up
dates, and non-negative finite costs. Beyond Repair requires an Unserviceable
condition and an explanation. Backend authorization and transition validation
remain authoritative. Failed saves retain entries; duplicate submissions are
blocked; success refreshes the queue and opens History.

From `inventory-frontend`:

- `node --test src/maintenancePresentation.test.js src/access.test.js`
- `node scripts/maintenance-browser-smoke.mjs`
- `npm.cmd run build` (Windows)

The browser smoke test uses local Chrome/Edge, an isolated temporary profile,
and mocked Axios responses. It verifies desktop/phone layouts, long outcome
names, summary drilldowns, search/status/date filters, selected-job navigation, form validation,
review without saving, failure retention, phone-width dialog layout, duplicate
submission prevention, and History refresh. It does not modify live records.
Set `CHROMIUM_PATH` if the browser is installed elsewhere. Local port 4189 must
be available.

Use `node scripts/maintenance-browser-smoke.mjs --screenshots` to save layout
captures in a temporary directory printed by the script. Work uses compact
rows on desktop and cards on mobile, without duplicating dashboard summary tiles. Outcome text wraps with a
separate arrow column; scoped styles override the older dot-and-text layout.
