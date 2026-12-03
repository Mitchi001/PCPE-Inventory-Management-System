# Head technician maintenance workspace

Both **Head Technician - IT** and **Head Technician - Non-IT** now have a team-specific maintenance overview. Ordinary technicians retain their personal dashboard, Work, History and calendar workflows.

## Dashboard and queues

- Four summary buttons open the corresponding team queue: Unassigned, Due Today, Overdue and Active Work.
- Unassigned includes active jobs without a technician. Active means requested, scheduled or ongoing. Due today and overdue include only scheduled or ongoing jobs with a valid schedule date. An old request date does not make an unscheduled request overdue.
- Priority work lists overdue jobs first, then ongoing, scheduled and requested jobs. Assign/Reassign opens assignment directly; the eye button opens the job details.
- Assigned Work has compact rows and combined search, technician, location and status filters. Requests retains submitted requests, including their closed outcomes.
- Technician Workload shows active, scheduled, ongoing, overdue and completed counts. View Jobs opens that technician's active queue. Completion totals use the selected month and actual recorded completion date; undated or future completions are excluded.
- Calendar opens a daily agenda. Month view selects a day and retains the technician, location and search filters. Requests without a schedule are excluded. Completed records use their completion date rather than their former schedule.
- Dashboard and queue dates use Philippine time. Refresh failures retain the last loaded records and provide Retry. Initial failures display Unavailable rather than zero counts.

The API's existing latest-200-record scope is retained for these screens. When the limit is reached, a visible note explains that counts, workload and filters cover the loaded records. This is not an uncapped lifetime total.

## Assignments and technician accounts

Assignment uses a keyboard-accessible native dialog with asset identity, reported problem, current technician, request date, technician workload, scheduled date and notes. Options stay within the head technician's specialization; there is no fallback to another team. The form validates the technician, request-relative date and note length. Failed saves retain entries and a persistent error. Duplicate submissions and closing during a save are guarded. Reassigning ongoing work preserves its ongoing status.

The technician account screen uses IT/Non-IT names and Add/Edit Technician labels. Creation defaults to the Technician role, and the head technician's specialization is fixed in the form and submitted payload. Existing server authorization remains authoritative for account management and maintenance assignment. No backend permissions, inventory records or database schema were changed for this work.

## Verification

- Frontend unit tests cover queue/count consistency, role filtering, calendar dates, completion months, campus date boundaries and assignment validation.
- `node scripts/head-maintenance-browser-smoke.mjs` exercises the full app for both head roles with isolated Axios fixtures: navigation, combined filters, workload months, agenda/month calendar, direct assignments, validation, failed-save recovery, duplicate-submit protection, busy Escape handling, ongoing reassignment, details, refresh recovery, team account context and mobile/keyboard behavior. Set `PCPE_HEAD_EVIDENCE_DIR` to preserve screenshots.
- The existing ordinary-technician browser checks pass, including completion, failure retention, history and mobile layouts.
- The frontend build and targeted lint checks pass. `Maintenance.jsx` retains its existing 14 unused-variable errors and 3 hook warnings; comparison with its pre-change Git version found no additional lint findings.
- Backend suite: 437 tests, 3,019 assertions, passed. No database migration is required.
