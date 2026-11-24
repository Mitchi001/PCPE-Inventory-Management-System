# PDF Appendix L review: printed pages 118–132

Reviewed all 34 named tables beginning on physical PDF pages 132–146, plus the `inventory_helper_scope_member` continuation on physical page 147 (printed page 133). Compared every documented field, base type/width, primary key, and reference table to `.tmp/pdf-database-review/live-schema.json`, captured from database `pcpe_phase1b2_clean_production_20261007` at 2026-10-18T21:00:49+08:00. The live schema is newer than the docs snapshot and is the authority for these findings.

## Required database-alignment edits

| Printed page (PDF page) | Table | Exact edit | Evidence in live schema |
|---|---|---|---|
| 120 (134) | `classification` | For `classification_id (PK)`, change Reference Table from `classification` to `-`. Keep it as a PK. | `classification_id INT(11)` is the primary key and has no foreign key or self-reference. |
| 124 (138) | `asset_batch` | Remove row 11, `unit_of_measure VARCHAR(50)`. Renumber the remaining rows; retain `unit_of_measure_id`. | This text column is absent; `unit_of_measure_id INT(10) UNSIGNED` is present and references `unit_of_measure.unit_of_measure_id`. The table currently has 14 fields. |
| 125 (139) | `asset` | Remove row 6, `unit_of_measure VARCHAR(50)`. Retain `unit_of_measure_id`. | The text column is absent. The normalized unit ID remains. |
| 125 (139) | `asset` | Remove row 19, `registration_inspection_assignment_id (FK)`, including its reference to `inspection_assignment`. Renumber the asset rows across printed pp125–126. | This field and relationship are absent. The table currently has 30 fields. Do not remove the other registration fields or the `inspection_assignment` table just because this column was removed. |
| 129 (143) | `inventory_count_session` | Remove rows 3 `start_date DATETIME`, 4 `end_date DATETIME`, 10 `scope_id INT(11)`, and 11 `scope_value VARCHAR(150)`. | These four fields are absent. Scheduled dates remain as `scheduled_start_date DATE` and `scheduled_end_date DATE`; actual times remain `started_at DATETIME` and `ended_at DATETIME`. |
| 130 (144) | `inventory_count_session` | Remove row 19, `scope_meta TEXT`. | Field is absent. |
| 129–130 (143–144) | `inventory_count_session` | Add `department_id (FK)`, type `INT`, width `11`, reference table `department`; describe as the department defining the inventory scope. Renumber all fields. | Nullable `department_id INT(11)` references `department.department_id`; it follows `scope_type` in the current schema. Current table has 20 fields (24 in PDF minus 5 removed plus 1 added). |
| 130 (144) | `inventory_session_clerk` | Remove the entire four-field table design. | The table no longer exists. Keep `inventory_count_session.assigned_clerk_user_id`, the existing field for a clerk assigned to a session. |
| Near 130 (144) | Missing `inventory_session_office` | Add a new table design, preferably next to the session tables. | Existing current table, absent throughout the PDF: columns `inventory_count_session_id INT(11) NOT NULL` and `office_id INT(11) NOT NULL`; composite primary key `(inventory_count_session_id, office_id)`; FKs to `inventory_count_session.inventory_count_session_id` and `office.office_id`, respectively. No other columns or timestamps. Describe as the offices included in an inventory session. |

## Type precision: retain the widths but document UNSIGNED

The PDF omits `UNSIGNED` for these current fields. If the data-type column is intended to reproduce the database design, use the full type below (or add an Unsigned column). These are precision omissions, distinct from removed/added columns.

| Printed page | Table.field | Exact current type |
|---|---|---|
| 120 | `article.article_id` | `INT(10) UNSIGNED` |
| 121 | `unit_of_measure.unit_of_measure_id` | `INT(10) UNSIGNED` |
| 121 | `fund_source.fund_source_id` | `INT(10) UNSIGNED` |
| 124 | `asset_batch.article_id` | `INT(10) UNSIGNED` |
| 124 | `asset_batch.unit_of_measure_id` | `INT(10) UNSIGNED` |
| 125 | `asset.unit_of_measure_id` | `INT(10) UNSIGNED` |
| 126 | `asset.article_id` | `INT(10) UNSIGNED` |
| 126 | `asset_component.asset_component_id` | `BIGINT(20) UNSIGNED` |
| 127 | `asset_component.quantity` | `INT(10) UNSIGNED` |
| 130 | `inventory_count_session.revision_number` | `INT(10) UNSIGNED` |
| 130 | `inventory_year_count.inventory_year` | `INT(10) UNSIGNED` |
| 131 | `inventory_helper_invitation.id` | `BIGINT(20) UNSIGNED` |
| 132 | `inventory_helper_session_scope.invitation_id` | `BIGINT(20) UNSIGNED` |
| 133 continuation | `inventory_helper_scope_member.invitation_id` | `BIGINT(20) UNSIGNED` |

## Description/notation refinements (not structural mismatches)

- Printed p127, `accountability_document.reference_type`: current type is exactly `ENUM('ICS','PAR')`. The PDF says only `ENUM` and lists PAR/ICS as examples. State the exact two allowed values rather than presenting them as open-ended examples.
- Printed pp124/126, `asset_batch.fund_source` and `asset.fund_source`: existing `VARCHAR(10)` FKs correctly reference table `fund_source`, but target `fund_source.fund_code`, not its numeric `fund_source_id`. Add the target column to the description or reference notation to prevent ambiguity. Do not change these fields to integers.
- Printed p128, `issuance.inspected_at`: replace the generic description "Stores the date and time associated with inspected" with "Date and time when the returned asset was inspected."
- Printed p123, `scanner_api_token.expires_at`: improve "Stores the date and time associated with expires" to "Date and time when the scanner API token expires."
- Printed p128, `issuance_form_snapshots.payload`: use `-` in Reference Table, consistent with other scalar fields; its type is `LONGTEXT` as currently shown (the word wraps).

## Tables that can be kept

No removed/missing fields, base type/width mismatches, or incorrect PK/FK markings were found for these existing tables (unsigned/type notation refinements above still apply where listed):

`user_type` (p118), `user` (p118, all 15 fields match exactly), `user_type_feature_permission` (p119), `user_feature_permission` (p119), `status` (p119), `department` (pp119–120), `office` (p120), `article` (p120), `unit_of_measure` (p121), `condition_rate` (p121), `location` (p121), `fund_source` (p121), `supplier` (p122), `notification` (p122), `audit_trail` (p122), `system_settings` (p123), `scanner_api_token` (p123), `delivery` (p123), `asset_component` (pp126–127), `accountability_document` (p127), `transaction_type` (p127), `issuance` (pp127–128), `issuance_form_snapshots` (pp128–129), `inventory_year_count` (p130), `inventory_user_session_join` (p131), `inventory_helper_invitation` (p131), `inventory_helper_session_scope` (p132), `inventory_session_helper` (p132), `inventory_helper_scope_member` (pp132–133).

Important key details already correct in the PDF: `inventory_user_session_join` has only `user_id` as PK; `inventory_helper_session_scope` has only `invitation_id` as PK; `inventory_helper_scope_member` has only `inventory_session_helper_id` as PK. Do not change these into composite keys while editing.

## Extraction caveat

`pdftotext -layout` misorders some cells on physical pages 140/142/144 (printed pp126/128/130). A second extraction with `pdftotext -table` reconstructed all those rows correctly. Their type/width pairings match current fields. Do not claim those printed pages are visually broken based only on the initial text extraction; inspect rendered pages before recommending layout fixes.
