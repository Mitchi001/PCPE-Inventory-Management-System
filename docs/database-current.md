# Current database architecture — Phase 1B-7

**24 November 2026 addition:** `unserviceable_asset_flag` now stores inventory flags, additional observations and links to inspection/disposal review. Migration `2026_11_24_000001_create_unserviceable_asset_flags` is recorded in batch 13. The live business schema has **58 tables, 543 columns and 155 foreign keys**. Existing business values and table definitions were preserved, and the runtime account still has only its existing DML privileges. See the [flag-list workflow and deployment checks](unserviceable-asset-list-2026-11-24.md).

The diagrams, detailed totals and verification tables below describe the **18 October snapshot**. The November addition is documented by the linked note and its migration; it does not alter the immutable baseline or the earlier tables.

**Current schema update (18 October 2026):** The latest lifecycle assessment table is now `asset_lifecycle_assessment`, renamed from `replacement_rule_latest`. The copied `property_number` and `asset_name` columns were removed; current identifiers are read from asset master data. All remaining assessment fields, rows, scores, evidence, indexes and relationships were retained. Fixed 12-month repair metrics and configurable-window metrics remain distinct. See the [lifecycle simplification report](lifecycle-assessment-simplification-2026-10-18.md). Earlier inspection-location, report, inventory/account and registration cleanups remain in effect. Current business totals are 57 tables, 526 columns, 28 additional unique indexes and 148 foreign keys. The immutable Phase 1A baseline remains 58 tables and 542 columns. Dated reports and comparisons remain historical records.

**Documentation authority:** the deployed schema is **pcpe-phase1a-v1 plus the October 9 downtime cleanup, October 14 unit normalization, October 15 transfer timestamps, disposal descriptions, inventory session normalization and single-clerk assignments, October 16 account status default, duplicate inventory index cleanup and asset registration-inspection link removal, and October 18 unserviceable-report workflow unification, registered inspection observation locations and lifecycle assessment simplification**, verified on October 18, 2026. This document supersedes older schema descriptions for current-state use. Current metadata is preserved in [schema-after-lifecycle-assessment-simplification.json](schema-after-lifecycle-assessment-simplification.json).

- [ERD overview and eight module diagrams](manuscript-database-erd.md) ? [Standalone visual viewer](erd/index.html)
- [Complete physical Mermaid source](manuscript-database-erd.mmd)
- [Concise 57-table data dictionary](database-data-dictionary.md)
- [Detailed physical dictionary](manuscript-database-schema.md), [printable HTML](manuscript-database-schema.html), [Word document](manuscript-database-schema.docx)
- [Exact FK directions, cardinalities and actions](database-relationships-current.md)
- [Old ERD discrepancy list](erd-comparison-2026-10-08.md)
- [Verification summary](phase1b7-verification.json)
- [Phase report](PHASE-1B-7-REPORT.md)

## Authority and schema verification

| Item | Current value |
| --- | --- |
| Service | PCPEMariaDBClean |
| Endpoint | 127.0.0.1:33318 |
| Database | pcpe_phase1b2_clean_production_20261007 |
| Server | MariaDB 10.4.32 |
| Frozen business baseline | pcpe-phase1a-v1 |
| Business tables / columns | 57 / 526 |
| Primary keys | 57 |
| Additional unique indexes | 28 |
| Ordinary indexes | 144 |
| Foreign keys | 148 |
| CHECK constraints | 3 |
| Views / triggers / routines / events | 0 / 0 / 0 / 0, verified with administrative metadata visibility |
| Separate registry | migrations; adopted batch-1 marker, batch-2 downtime cleanup, batch-3 unit normalization, batch-4 transfer log timestamps, batch-5 disposal type descriptions, batch-6 inventory session normalization, batch-7 single-clerk assignments, batch-8 account status default and duplicate inventory index cleanup, batch-9 asset registration-inspection link removal, batch-10 unserviceable-report workflow unification, batch-11 registered inspection observation locations, and batch-12 lifecycle assessment simplification |
| Runtime SQL account | pcpe_app@127.0.0.1; SELECT, INSERT, UPDATE, DELETE on the exact production database |

Index totals count index definitions, not constituent columns. The business schema has 229 index definitions represented by 248 index-column metadata rows. Including the registry gives 58 tables, 529 columns, 58 PKs and 249 index-column metadata rows. The registry is operational infrastructure, outside the business ERD and the immutable baseline.

At the October 8 verification, all business table names, column definitions/defaults/nullability, PK/unique/ordinary indexes, FK endpoints/actions, CHECKs, collations and normalized SHOW CREATE definitions were compared exactly. Only live AUTO_INCREMENT next values are excluded from structural equality; they are separately checked for preservation. No inference from the old PNG, migration filenames or table-name suffixes is used as the source of truth.

The schema has mixed deployed collations and existing redundancies. They remain as deployed. The three CHECKs validate JSON in inventory_rescan.previous_observation, inventory_rescan.corrected_observation and issuance_form_snapshots.payload; exact clauses are in the dictionary. A JSON-validity CHECK does not define additional business rules for JSON contents.

## Organization and relationship conventions

| Module | Owned business tables |
| --- | ---: |
| A. Organization / Users | 7 |
| B. Asset Master Data, components and retained delivery references | 11 |
| C. Accountability / Issuance / Transfer / Return | 8 |
| D. Inventory, helpers, physical verification and report snapshots | 12 |
| E. Inspection / Maintenance | 4 |
| F. Disposal / Unserviceable | 6 |
| G. Lifecycle / Notifications | 5 |
| H. System / Audit | 4 |

Each entity has one owning module. A repeated parent box in a module diagram supplies cross-module context; it is not a duplicate database entity. All 148 relationships are assigned once by child-table ownership. The complete diagram uses exact physical table and FK names. The overview deliberately selects fewer tables and relationships.

An FK goes from a referencing child column to a referenced parent key. Diagrams place parent on the left. Nullable FKs permit zero or one parent; NOT NULL FKs require one. Parent-to-child minimum is always zero. A full child PK or UNIQUE contained in the FK columns restricts the parent to at most one child; otherwise zero-to-many is shown. Composite unique membership alone does not make each member individually unique. MariaDB nullable uniqueness must not be misrepresented as mandatory participation.

Department → offices, office → locations, classification → articles, batch → assets, session → counts and asset → maintenance are represented as constrained by their actual nullable or required child links. Inspection has several real paths through assignments, inspection_record, inventory counts and asset links; these are shown separately rather than replacing them with an invented generic relationship.

Asset office/location links remain nullable: a registered asset need not have an office in the physical schema. Office/department head user references and accountability_document.issued_to_user_id describe different stored relationships. The schema alone does not enforce that every accountable person equals the currently referenced head; do not add such a constraint to the ERD.

Important association limits include inventory_session_office's (session,office) composite PK; the sole user PK in inventory_user_session_join; the sole invitation PK in inventory_helper_session_scope; and the sole helper PK in inventory_helper_scope_member. The detailed dictionary lists each association's exact FKs and uniqueness rather than treating every association as unrestricted many-to-many.

## Implemented architecture decisions

1. **Lifecycle:** `asset_lifecycle_assessment` is the authoritative deployed latest-assessment table, with one row per asset at most. It replaces the name `replacement_rule_latest` and retains the asset PK/FK while reading current property numbers and names from asset master data. asset_lifecycle_snapshot is absent. lifecycle_rule_version, asset_lifecycle_review and lifecycle_notification are separate version/review/notification structures. Latest derived assessments are not original issuance evidence.
2. **Inventory corrections:** inventory_rescan is deployed. It records previous/corrected JSON observations, base version, reason and review metadata. Its ordinary count FK permits history; its separate nullable unique open-count FK limits active linkage. No undocumented equality/status CHECK is invented.
3. **Timestamp corrections:** the nine Phase 1A fields below explicitly default to CURRENT_TIMESTAMP without automatic ON UPDATE. Other deliberate auto-updating fields remain unchanged. Exact definitions, including defaults and nullability, come from the frozen baseline.
4. **Migration tracking:** the healthy registry contains marker 2026_10_01_000000_pcpe_phase1a_v1 in batch 1, the downtime cleanup in batch 2, unit normalization in batch 3, transfer log timestamps in batch 4, disposal type descriptions in batch 5, inventory session normalization in batch 6, single-clerk assignments in batch 7, account status default and duplicate inventory index cleanup in batch 8, asset registration-inspection link removal in batch 9, unserviceable-report workflow unification in batch 10, registered inspection observation locations in batch 11, and lifecycle assessment simplification in batch 12. All 51 historical migrations remain under backend-laravel/database/migrations-history/pre-baseline and outside normal migration discovery. Never reconstruct history by replaying their up()/down(). Strategy B remains baseline SQL plus future reviewed incremental migrations.
5. **Runtime schema boundary:** Phase 1B-5 source review and observed requests established zero normal-request DDL, historical initialization/normalization, unintended reference provisioning and historical snapshot insertion within the documented coverage. Explicit operator schema/adoption tools still exist. This documentation phase does not rerun application requests or expand certification to every possible input.
6. **Least privilege:** Phase 1B-6 reduced pcpe_app to four DML privileges on the literal production database. Underscores are escaped in the grant scope so similarly named databases do not inherit access. Metadata validation works under those grants. Schema deployment, backup and recovery use separately authorized administrative credentials; do not temporarily elevate the runtime account for migrations. The baseline name-prefix guard also matches this production name and is not an isolation guarantee.
7. **Historical issuance:** approved legacy documents 2–18 intentionally have no issuance_form_snapshots. Their read-only views are labeled reconstructed/non-original and carry provenance/signature warnings. Viewing does not persist a snapshot. Saved snapshots are preserved; new issuance and transfer capture occurs within their business transactions. Unexpected missing snapshots are not silently reconstructed; historical transfer without proven snapshot evidence remains blocked under the implemented policy.
8. **Legacy web isolation:** prior phases denied legacy migration/install entry paths under includes/migration.php, api_legacy_backup, archive_legacy_php, .tmp and migrations-history. Deny files remain protected. This phase does not invoke mutating legacy URLs or change Apache configuration.
9. **Reference ownership:** request-time missing reference provisioning and historical repair were retired. Explicit authorized administrator reference CRUD remains normal business behavior. GF/STF, capability role labels, required settings/permissions and other prerequisites need controlled provisioning for a fresh usable installation; the schema-only baseline does not supply live reference or organization rows. No installer is introduced here.
10. **Ordinary DML remains ordinary DML:** authentication token lifecycle, authorized CRUD, audits and derived lifecycle refresh continue. Some GET paths perform existing derived business writes; zero DDL is not a claim that every GET is SQL-read-only. The documentation verification uses direct SELECT/SHOW within read-only transactions, not those HTTP paths.

| Phase 1A table | Corrected field |
| --- | --- |
| inventory_helper_invitation | expires_at |
| asset_lifecycle_review | created_at |
| inventory_physical_verification | recorded_at |
| inventory_report_snapshots | created_at |
| issuance_form_snapshots | created_at |
| lifecycle_rule_version | created_at |
| return_receipts | created_at |
| shared_unserviceable_report_versions | created_at |
| unserviceable_reports | created_at |

These are the Phase 1A names: the version table is now `unserviceable_report_versions`. The standalone `unserviceable_reports` table in that historical list was retired; the current table with that name is the renamed workflow table and retains its nullable `created_at` definition.

11. **Inventory scope normalization:** `inventory_count_session.department_id` is a nullable department FK; office scope membership is stored in `inventory_session_office` with a composite PK and two FKs. Display labels and compatibility API metadata are derived from reference records. Actual timestamps remain in `started_at`/`ended_at`, scheduled dates remain separate, and parent/revision/user links are retained. Runtime inventory checks use the immutable baseline plus the versioned `database/schema/inventory-session-scope-v2.json` contract.

12. **Single clerk per session:** `assigned_clerk_user_id` is the assignment used by session, scanner, physical verification, rescan and report queries. The membership table was retired after preserving all five named owners. A missing assignment is migrated only from one unambiguous valid clerk; otherwise migration stops for review. An additional old shared assignment no longer grants control or scanner access. Starting a helper session requires the same assigned clerk as its main inventory.

13. **Account default and inventory index cleanup:** `user.status_id` defaults to 16 (Active), consistent with existing account creation; the migration does not change existing users' statuses. `inventory_count` retains `unique_session_asset` on `(inventory_count_session_id, asset_id)` and no longer duplicates it as `uq_session_asset`. Foreign keys and nullable `asset_id` uniqueness semantics are preserved. These changes are recorded by `2026_10_16_000001_correct_user_status_default_and_inventory_count_index` without rewriting the immutable baseline.

14. **Retired registration-inspection backlink:** `asset.registration_inspection_assignment_id`, its foreign key and its supporting index were removed by `2026_10_16_000002_remove_asset_registration_inspection_link`. Inspection assignments and inspection records retain their direct asset links. Normal inventory, return and report inspection workflows use their existing relationships. The original four backlink values were backed up before removal; inspection history is not reconstructed from the removed column.

15. **Unified unserviceable reports:** `unserviceable_reports` is the only report store and workflow. It is the renamed former `shared_unserviceable_reports`; `unserviceable_report_versions` is its retained history table. The former standalone table was empty and was removed only after that precondition was checked. Report and version IDs, payloads, timestamps and `report_inspection_assignment.report_id` relationships are preserved.

    Inventory findings and eligible return/maintenance or older inventory inspections enter the common workflow. Eligible completed inspections can be explicitly reused only while their source and asset assessment remain current and fully verified, with the original inspector retained. Already disposed cases use a completed archive action backed by actual disposal and inspection evidence; historical-disposal provenance is recorded at capture time without inventing earlier approvals, and an archived report cannot authorize another disposal. Legacy report routes are aliases of the same controller; no standalone report writer remains.

    Every new actual disposal requires a finalized unified report reference matching the asset and source, and any reused legacy inspection must still be current at completion. An older pending plan may therefore need a reviewed, finalized unified report before its disposal can be recorded; existing plans, reports and already disposed records are not rewritten.

    A finalized report can be returned for correction only before any actual disposal; after correction and refinalization, the method plan must be reviewed and linked to the latest report version before completion. Reusing a fully verified historical inspection can retain its original disabled inspector without creating a new assignment or reactivating that account; legacy batches are separated by original inspector. Canonical report-number and report/version unique indexes remain enforced. The hashed foreign-key names are retained; physical report FKs now reference `unserviceable_reports.id`.

16. **Registered inspection observation locations:** `inspection_record.observed_location_id` is a nullable signed integer FK to `location.location_id`, with a supporting ordinary index. New inspection submissions require a valid registered location; the server saves its display label in the existing `observed_location` field as historical evidence. Existing records retain NULL IDs and their original labels. Renaming a location does not rewrite saved observation labels. ON UPDATE CASCADE preserves a reference if its key changes; ON DELETE SET NULL clears only the reference when deletion is otherwise permitted, retaining the observation text. This is an observation link, not an update to the asset's assigned `location_id` or office.

17. **Lifecycle assessment simplification:** `asset_lifecycle_assessment` retains 33 fields and its original primary key, indexes and foreign-key names after renaming `replacement_rule_latest` and removing its two copied identity fields. `maintenance_count_12m`, `repeated_fault_count_12m` and `repair_cost_12m` summarize a fixed 12-month interval; `repair_count_window`, `repeated_fault_count_window` and `repair_cost_window` use `repair_window_months`. The intervals can differ, so both metric sets are retained. Scores, threshold inputs, rule-version references, risk indicators, custody evidence and audit timestamps remain as persisted; simplification does not recompute historical assessments or rewrite document snapshots.

## Future normalization considerations

**NOT IMPLEMENTED — FUTURE DATABASE REDESIGN**

These are investigation topics, not approved changes. Each needs interview/business-rule review, historical-data impact analysis, explicit authorization and a separate migration plan. Current diagrams preserve every existing relationship.

| Topic | Existing state and possible future review |
| --- | --- |
| Classification/article overlap | asset and asset_batch store both classification_id and article_id; article also references classification. Determine whether redundant selection should be validated or derived without changing historical meaning. |
| Office/location overlap | asset stores office_id and location_id while location references office. Nullable placement and location_assignment_type must be preserved until their business semantics are agreed. |
| User office/department overlap | user stores office_id and department_id; office also references department. Review cross-department and head/accountability cases before removing either. |
| Status representation | Shared status_id references coexist with enum/string workflow status columns. Do not collapse different lifecycle state machines merely because fields share a name. |
| Audit detail depth | audit_trail already contains details. Review structured before/after values, actor/context and retention requirements without asserting those richer semantics already exist. |
| QR uniqueness | asset.qr_code_string has no UNIQUE constraint in this baseline. property_number and nullable serial_number have their own unique indexes. Inventory QR strings are observation values, not automatically unique asset identifiers. Decide format, duplicate/NULL handling and historical compatibility before adding constraints. |
| Fund representations | Fund textual codes remain FK targets with UPDATE CASCADE. Changing their identifier model requires preserving administrator labels and historical documents. Units have been normalized to IDs; current names come from the reference table and saved document snapshots retain their original labels. |
| Historical evidence | Do not backfill original issuance evidence from current mutable records. Any later explicit reconstruction or source recovery needs provenance and a separately approved policy. |

## Reproduction and historical artifacts

Run `python docs/build_current_database_docs.py` to regenerate current offline documentation from `schema-after-lifecycle-assessment-simplification.json`. Run `python docs/validate_database_docs.py` to validate the exports and exact reviewed incremental changes against the immutable baseline and the inventory scope contract. The comparison generator remains an October 8 historical tool and must not be used to overwrite its dated comparison with later metadata. Neither tool connects to a database or alters the immutable package. Live evidence is recorded separately, not fabricated by the generator. The format of manuscript-schema-metadata.json now follows the baseline's table/column/index/FK arrays; the old map format is retained in database-history/2026-09-16 for comparison.

The original PNG and dated September exports/reports are historical evidence, not current authority. The September 29 database-finalized-schema.sql lacks inventory_rescan and the later timestamp fixes. Updated manuscript SQL is documentation-only and must not be executed as a migration. Documentation generators update Markdown, HTML, DOCX, metadata and Mermaid sources; no application source or database baseline is edited.

Physical scanner hardware was not tested in this documentation phase. Existing certification scope and warnings remain in the Phase 1B-5/6 reports. No Phase 2 or Phase 3 work is included.
