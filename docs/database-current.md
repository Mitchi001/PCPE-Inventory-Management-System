# Current database architecture — Phase 1B-7

**Current schema update (9 October 2026):** [Downtime cleanup](lifecycle-downtime-cleanup-2026-10-09.md) removed two unused lifecycle attributes. Current business totals are 58 tables and 540 columns; the immutable Phase 1A baseline remains 542 columns. The dated Phase 1B-7 report and comparison remain historical records.

**Documentation authority:** the deployed schema is **pcpe-phase1a-v1 plus the October 9 downtime cleanup**, verified on October 9, 2026. This document supersedes older schema descriptions for current-state use. No proposed normalization is represented as implemented.

- [ERD overview and eight module diagrams](manuscript-database-erd.md) ? [Standalone visual viewer](erd/index.html)
- [Complete physical Mermaid source](manuscript-database-erd.mmd)
- [Concise 58-table data dictionary](database-data-dictionary.md)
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
| Business tables / columns | 58 / 540 |
| Primary keys | 58 |
| Additional unique indexes | 30 |
| Ordinary indexes | 144 |
| Foreign keys | 148 |
| CHECK constraints | 4 |
| Views / triggers / routines / events | 0 / 0 / 0 / 0, verified with administrative metadata visibility |
| Separate registry | migrations; adopted batch-1 marker plus batch-2 downtime cleanup |
| Runtime SQL account | pcpe_app@127.0.0.1; SELECT, INSERT, UPDATE, DELETE on the exact production database |

Index totals count index definitions, not constituent columns. The business schema has 232 index definitions represented by 252 index-column metadata rows. Including the registry gives 59 tables, 543 columns, 59 PKs and 253 index-column metadata rows. The registry is operational infrastructure, not a business entity or part of the immutable 58-table baseline.

At the October 8 verification, all business table names, column definitions/defaults/nullability, PK/unique/ordinary indexes, FK endpoints/actions, CHECKs, collations and normalized SHOW CREATE definitions were compared exactly. Only live AUTO_INCREMENT next values are excluded from structural equality; they are separately checked for preservation. No inference from the old PNG, migration filenames or table-name suffixes is used as the source of truth.

The schema has mixed deployed collations and existing redundancies. They remain as deployed. The four CHECKs validate JSON in inventory_rescan.previous_observation, inventory_rescan.corrected_observation, issuance_form_snapshots.payload and unserviceable_reports.snapshot; exact clauses are in the dictionary. A JSON-validity CHECK does not define additional business rules for JSON contents.

## Organization and relationship conventions

| Module | Owned business tables |
| --- | ---: |
| A. Organization / Users | 7 |
| B. Asset Master Data, components and retained delivery references | 11 |
| C. Accountability / Issuance / Transfer / Return | 8 |
| D. Inventory, helpers, physical verification and report snapshots | 12 |
| E. Inspection / Maintenance | 4 |
| F. Disposal / Unserviceable | 7 |
| G. Lifecycle / Notifications | 5 |
| H. System / Audit | 4 |

Each entity has one owning module. A repeated parent box in a module diagram supplies cross-module context; it is not a duplicate database entity. All 148 relationships are assigned once by child-table ownership. The complete diagram uses exact physical table and FK names. The overview deliberately selects fewer tables and relationships.

An FK goes from a referencing child column to a referenced parent key. Diagrams place parent on the left. Nullable FKs permit zero or one parent; NOT NULL FKs require one. Parent-to-child minimum is always zero. A full child PK or UNIQUE contained in the FK columns restricts the parent to at most one child; otherwise zero-to-many is shown. Composite unique membership alone does not make each member individually unique. MariaDB nullable uniqueness must not be misrepresented as mandatory participation.

Department → offices, office → locations, classification → articles, batch → assets, session → counts and asset → maintenance are represented as constrained by their actual nullable or required child links. Inspection has several real paths through assignments, inspection_record, inventory counts and asset links; these are shown separately rather than replacing them with an invented generic relationship.

Asset office/location links remain nullable: a registered asset need not have an office in the physical schema. Office/department head user references and accountability_document.issued_to_user_id describe different stored relationships. The schema alone does not enforce that every accountable person equals the currently referenced head; do not add such a constraint to the ERD.

Important association limits include inventory_session_clerk's (session,user) composite PK; the sole user PK in inventory_user_session_join; the sole invitation PK in inventory_helper_session_scope; and the sole helper PK in inventory_helper_scope_member. The detailed dictionary lists each association's exact FKs and uniqueness rather than treating every association as unrestricted many-to-many.

## Implemented architecture decisions

1. **Lifecycle:** replacement_rule_latest is the authoritative deployed latest-assessment table, with one row per asset at most. asset_lifecycle_snapshot is absent. lifecycle_rule_version, asset_lifecycle_review and lifecycle_notification are separate version/review/notification structures. Latest derived assessments are not original issuance evidence.
2. **Inventory corrections:** inventory_rescan is deployed. It records previous/corrected JSON observations, base version, reason and review metadata. Its ordinary count FK permits history; its separate nullable unique open-count FK limits active linkage. No undocumented equality/status CHECK is invented.
3. **Timestamp corrections:** the nine Phase 1A fields below explicitly default to CURRENT_TIMESTAMP without automatic ON UPDATE. Other deliberate auto-updating fields remain unchanged. Exact definitions, including defaults and nullability, come from the frozen baseline.
4. **Migration tracking:** the healthy registry contains marker 2026_10_01_000000_pcpe_phase1a_v1 in batch 1 and the downtime cleanup in batch 2. All 51 historical migrations remain under backend-laravel/database/migrations-history/pre-baseline and outside normal migration discovery. Never reconstruct history by replaying their up()/down(). Strategy B remains baseline SQL plus future reviewed incremental migrations.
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

## Future normalization considerations

**NOT IMPLEMENTED — FUTURE DATABASE REDESIGN**

These are investigation topics, not approved changes. Each needs interview/business-rule review, historical-data impact analysis, explicit authorization and a separate migration plan. Current diagrams preserve every existing relationship.

| Topic | Existing state and possible future review |
| --- | --- |
| Classification/article overlap | asset and asset_batch store both classification_id and article_id; article also references classification. Determine whether redundant selection should be validated or derived without changing historical meaning. |
| Office/location overlap | asset stores office_id and location_id while location references office. Nullable placement and location_assignment_type must be preserved until their business semantics are agreed. |
| User office/department overlap | user stores office_id and department_id; office also references department. Review cross-department and head/accountability cases before removing either. |
| Status representation | Shared status_id references coexist with enum/string workflow status columns. Do not collapse different lifecycle state machines merely because fields share a name. |
| Inventory scope structure | scope_type/id/value/meta, parent sessions, invitations and helper scope/member tables coexist. A generic scope_id is not a declared polymorphic FK. Review actual one-row helper-scope limits before proposing another model. |
| Duplicate session/asset unique indexes | inventory_count retains both unique_session_asset and uq_session_asset on (inventory_count_session_id, asset_id). Review index dependencies before any future removal. asset_id is nullable; NULL semantics remain relevant. |
| Audit detail depth | audit_trail already contains details. Review structured before/after values, actor/context and retention requirements without asserting those richer semantics already exist. |
| QR uniqueness | asset.qr_code_string has no UNIQUE constraint in this baseline. property_number and nullable serial_number have their own unique indexes. Inventory QR strings are observation values, not automatically unique asset identifiers. Decide format, duplicate/NULL handling and historical compatibility before adding constraints. |
| Unit and fund representations | Unit IDs coexist with text units, and fund textual codes are FK targets with UPDATE CASCADE. Changing to another identifier model requires preserving administrator labels and historical documents. |
| Historical evidence | Do not backfill original issuance evidence from current mutable records. Any later explicit reconstruction or source recovery needs provenance and a separately approved policy. |

## Reproduction and historical artifacts

Run `python docs/build_manuscript_schema.py` to regenerate current offline documentation from the verified post-cleanup metadata. Run `python docs/validate_database_docs.py` to validate the exports and exact two-column delta against the immutable baseline. The comparison generator remains an October 8 historical tool and must not be used to overwrite its dated comparison with post-cleanup metadata. Neither tool connects to a database or alters the immutable package. Live evidence is recorded separately, not fabricated by the generator. The format of manuscript-schema-metadata.json now follows the baseline's table/column/index/FK arrays; the old map format is retained in database-history/2026-09-16 for comparison.

The original PNG and dated September exports/reports are historical evidence, not current authority. The September 29 database-finalized-schema.sql lacks inventory_rescan and the later timestamp fixes. Updated manuscript SQL is documentation-only and must not be executed as a migration. Documentation generators update Markdown, HTML, DOCX, metadata and Mermaid sources; no application source or database baseline is edited.

Physical scanner hardware was not tested in this documentation phase. Existing certification scope and warnings remain in the Phase 1B-5/6 reports. No Phase 2 or Phase 3 work is included.
