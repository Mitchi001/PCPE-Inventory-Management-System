# Asset transfer: usability improvements

Implemented on 13 October 2026 in the Property Custodian's **Issuance** workspace.

## Transfer workflow

1. Choose **Transfer asset** beside an issued asset. The asset photo appears above a separate details card on the left, with transfer fields on the right. The card shows the property number, description, current holder, asset office, and current accountability reference. Assets without a saved photo show **No asset photo** in the photo area; an image that cannot load shows **Asset photo unavailable**.
2. Search for an active End User by name, office, or position. The current holder is excluded. Selecting a different recipient clears the previous reference; changing the search alone preserves the selection.
3. Enter a new reference or use **Generate reference**. The document type comes from the active issuance, even when the asset's current value would suggest a different type. Generated numbers remain editable and are checked again on submission. Generation failures allow manual entry and retry; changing the recipient cancels an outstanding generation request.
4. Enter the required transfer reason, then choose **Review transfer**. This step makes no accountability changes.
5. Review the current holder, recipient, new reference, and reason. Confirm physical handover and required accountability documentation before choosing **Complete transfer & view form**.
6. A successful completion closes the previous issuance, creates the new issuance and saved form, preserves the original document, and opens the new form preview.

Existing open transfer requests show **Open transfer request**, which navigates to that request under the new **Transfer Requests** tab. Request approval keeps accountability with the current holder until completion. The existing request review and completion actions remain available there.

## Validation and recovery

Both direct and request-based completion require handover confirmation. Direct transfers also require a reason. The server rechecks recipient eligibility, open transfer/return/disposal conflicts, and the reviewed issuance and document type when supplied. Duplicate references return an actionable validation message instead of a generic server error. Failed transactions retain the previous accountability and transfer history.

The dialog preserves entered details after failure and clears handover confirmation so the custodian reviews the retry. Required field errors appear beside their controls. **Refresh records** reloads the issuance list after a stale-accountability error. Closing edited details asks before discarding them; Escape from review returns to details.

The 960 px dialog keeps the photo and asset card on the left and transfer fields or review details on the right. The saved photo fits without cropping in its own area above the details card. Missing and unavailable photos have explicit placeholders. On screens up to 760 px wide, the panels stack with transfer fields first. The body scrolls while header and footer stay visible. Labels are associated with controls, focus starts at recipient search, Tab and Shift+Tab wrap within the dialog, and closing restores focus to the original action.

No tables, columns, or migrations were added. Verification uses private SQLite fixtures and mocked browser API responses; no live transfer or inventory changes are made.

## Verification

- All 164 frontend tests passed, including recipient filtering, required details, handover, and the reviewed issuance/document type.
- Targeted ESLint and the Vite production build passed.
- The isolated backend suite passed 376 tests. Transfer coverage includes active recipients, handover/reason requirements, duplicate-reference rollback, document-type preservation, stale issuance, open-request navigation metadata, return/disposal conflicts, and preserved form history.
- `inventory-frontend/scripts/asset-transfer-browser-smoke.mjs` passed in headless Edge with mocked APIs. It covers the asset card on the left and form on the right, saved photos and missing/broken photo fallback, mobile stacking, asset context, recipient search, reference generation cancellation/failure/retry, review without writes, Tab/Shift+Tab, Escape, discard protection, duplicate-reference recovery, successful form preview, focus restoration, and navigation to the matching transfer request.

The layout/photo update passed the 33 focused transfer and issuance backend tests (250 assertions), targeted ESLint, the production build, and the updated browser check. The issuance response supplies the stored photo URL using the same upload path as existing asset details.

### Fresh photo loading

Opening the transfer dialog now reads the selected asset's current photo through `GET /api/issuance?mode=asset_photo&asset_id=...`, independently of the issuance list cache. This resolves an already-open list that still lacks photo metadata even though Manage Assets displays a saved picture. The endpoint requires custodian accountability permissions and reads one asset without changing records.

When the API uses the app's `/api` proxy, uploaded photos use a relative upload path so the browser retains the page's HTTPS origin and port. Separate API deployments keep their supplied image URL. The photo area shows loading before declaring that no photo exists; failed metadata requests provide **Retry photo**, which preserves the recipient, reference, and reason.

The photo fix passed 34 focused backend tests (262 assertions), four transfer helper tests, targeted ESLint, the production build, and the updated browser regression. Browser coverage starts with an issuance row that has no photo URL and verifies that the fresh response supplies the photo through the app origin; it also covers missing/broken photos and metadata-request failure/retry without losing entered details. A read-only local check confirmed that **BISU-2026-4** has a saved photo and that the current issuance controller returns its URL. No live transfers were submitted.

Run the browser check from `inventory-frontend` with `node scripts/asset-transfer-browser-smoke.mjs`. Set `CHROMIUM_PATH` to select another local Chromium executable. Optional `PCPE_TRANSFER_EVIDENCE_DIR` saves screenshots in an existing directory. The script requires a local test-server port and browser debugging access.
