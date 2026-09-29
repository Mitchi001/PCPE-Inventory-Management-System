# pcpe_scanner_app

PCPE inventory scanner for staff and invited helpers.

## Clerk inventory workflow

Clerks use **Home**, **Scan**, and **History**. The app automatically loads the
current year's main inventory assigned to the signed-in clerk through
`GET /api/inventory-sessions?mode=scanner`. It does not join an office session or
change the web dashboard's saved session selection.

The backend uses the main count designated by **Physical Inventory** in the web
dashboard and verifies the clerk's direct or shared assignment. For legacy data
without a year designation, it accepts a single assigned planned, ongoing, or
paused main inventory for the current year. Multiple candidates require attention
in the web dashboard; the scanner never guesses or falls back to another clerk's
inventory, a helper session, or a previous year.

Planned and paused inventories explain why scanning is unavailable. A designated
completed inventory remains available for history. Starting, resuming, and
assigning inventories stays in the web dashboard. Home reloads on opening,
refresh, and app resume, and the assignment is checked again before entering Scan.
Existing queued scans retain their original inventory IDs.

Deploy the updated Laravel backend with the updated scanner app. The scanner will
show an error if an older backend cannot resolve the main inventory assignment.
Helper invitation access and its assigned scope continue to work independently.

## Helper scanner

The helper screen shows the inventory status, helper name, and assigned locations
above **Scan QR code**. Manual property-number lookup stays available, with inline
validation for an empty entry. Editing the number clears the previous preview so
the helper must review the new asset before confirming it. Duplicate scans retain
their warning and confirmation flow.

**Recent scans** opens the helper's own history. Saved scans show the asset name
and property number with **Scan next**; offline scans keep their pending-upload
status. Assigned-asset progress is omitted because helper invitation responses do
not currently supply scope-specific totals.

## Inspector workspace

Inspector navigation includes Home, Work, and History. Home counts open the
corresponding work filter or submitted results. Work separates pending,
in-progress, and clarification assignments. Reviewing assignment details does
not start an inspection; select **Start inspection** when ready. Existing
in-progress assignments offer **Continue inspection**.

The inspection form groups asset verification, findings, and submission review.
The review dialog shows the result before the final submit. History uses the
inspector's saved inspection records and is read-only, including findings,
observed condition/location, verification checks, and remarks. A completed
assignment may have several saved results; history entries are inspection
records, while Home counts are assignments.

Pull to refresh or use the toolbar refresh button to check for assignments and
results. Returning from an inspection reloads the workspace. The existing API
limits assignment and history responses to 200 entries; the app displays a
notice when a response reaches that limit.

## Technician workspace

Technicians use Home, Scan, Work, and History. Home shows loaded scheduled,
ongoing, and resolved job counts. Work filters active jobs by status; History
searches asset names and property numbers and opens saved records read-only.
The existing API returns the latest 100 jobs. A notice explains that counts and
search cover the loaded records when this limit is reached.

Open **View job**, then **Verify asset**. Verification sends the selected job ID
along with the scanned QR/property number. A mismatched scan clears previous
repair actions. Reviewing or verifying does not start work: **Start work** is an
explicit action for scheduled jobs. For ongoing jobs, **Continue work** opens
the outcome form. The general scanner still supports asset detail lookup and
starting a new repair/checkup when the server allows it.

Completion requires work performed and resulting asset condition. Beyond Repair
requires Unserviceable and an explanation. The review dialog shows the outcome,
condition, notes, dates, and cost before submission. Missing historical values
remain **Not recorded**. Refresh or pull down to reload jobs; returning from a
job or the scanner also refreshes the workspace. Camera use needs a browser
that permits camera access for the app's origin.

## Local network connection

1. Ask the network administrator to reserve an IP address for the server computer
   in the router's DHCP settings. Use the network adapter that the server normally
   connects through. This is configured on the network, not by the scanner app.
2. Run the backend so phones can reach it. For local development, from
   `backend-laravel`, run `php artisan serve --host=0.0.0.0 --port=8000`.
   Keep the server running and allow its port through the server's firewall on
   the intended local network. Use the existing web server for deployed setups.
3. Connect the phone to a network that can reach the server. Guest Wi-Fi or client
   isolation may prevent devices on the same Wi-Fi from communicating.
4. Open **Server settings** on the login screen, enter the server's actual URL
   (for example, `http://192.168.1.50:8000/api`), and select **Test**, then **Save**.
   The example address is a placeholder; use the assigned server address.

The app remembers the URL. It checks `/health` when the login screen opens, after
saving server settings, and when the login screen is visible as the app resumes.
Checks time out after five seconds. **Retry** checks again after a failure;
**Check again** refreshes an available status. Sign-in stays available during a
check or a failed check.

This status reports API reachability at the time of the check, not successful
authentication or database availability. It does not discover new server IPs,
configure the router, or continuously monitor Wi-Fi changes while the app stays
open. Use **Retry** or **Check again** after changing networks, or update
**Server settings** if the server address changes.

## Getting Started

This project is a starting point for a Flutter application.

A few resources to get you started if this is your first Flutter project:

- [Learn Flutter](https://docs.flutter.dev/get-started/learn-flutter)
- [Write your first Flutter app](https://docs.flutter.dev/get-started/codelab)
- [Flutter learning resources](https://docs.flutter.dev/reference/learning-resources)

For help getting started with Flutter development, view the
[online documentation](https://docs.flutter.dev/), which offers tutorials,
samples, guidance on mobile development, and a full API reference.
