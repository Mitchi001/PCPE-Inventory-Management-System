# Current database schema and data dictionary — Phase 1B-7

BISU PCPE Inventory Management System. Baseline pcpe-phase1a-v1; live verification October 9, 2026. 58 business tables, 540 columns, 58 primary keys, 30 additional unique indexes, 144 ordinary indexes, 148 foreign keys and four CHECK constraints. Metadata only: no business records, credentials or token values.

Production: PCPEMariaDBClean, 127.0.0.1:33318, pcpe_phase1b2_clean_production_20261007. The adopted migrations registry is separate. See database-current.md for architecture, preservation evidence and future considerations.

PK/FK/UK are membership labels. Composite uniqueness applies to the whole key. NULL (metadata) and SQL-literal default strings remain distinct; exact DDL is in manuscript-database-schema.sql. Diagram types are abbreviated; this dictionary preserves complete definitions. Application-only references are not promoted to FKs.

## Table inventory

| Table | Purpose | Module |
| --- | --- | --- |
| accountability_document | Stores PAR and ICS document references and the issuing and accountable users. | Accountability / Issuance / Transfer / Return |
| article | Defines articles under property classifications. | Asset Master Data |
| asset | Stores individual property records, identification, value, condition, location, and registration details. | Asset Master Data |
| asset_batch | Groups assets with shared descriptive and delivery-reference information. | Asset Master Data |
| asset_component | Records components belonging to individual assets. | Asset Master Data |
| asset_disposal_plan | Records disposal plans, source references and report evidence for an asset. | Disposal / Unserviceable |
| asset_lifecycle_review | Records lifecycle review decisions and linked inspection or disposal cases. | Lifecycle / Notifications |
| asset_maintenance_log | Records maintenance requests, repairs, technician details, costs, and downtime. | Inspection / Maintenance |
| asset_return | Tracks return approval, inspection linkage, and physical receipt of issued assets. | Accountability / Issuance / Transfer / Return |
| asset_transfer_logs | Records asset accountability transfers. | Accountability / Issuance / Transfer / Return |
| asset_transfer_request | Tracks requested accountability transfers, approval and completion linkage. | Accountability / Issuance / Transfer / Return |
| audit_trail | Records user actions and their timestamps. | System / Audit |
| classification | Defines property classifications and standard useful lives. | Asset Master Data |
| condition_rate | Defines asset condition ratings. | Asset Master Data |
| delivery | Stores retained delivery and supplier references associated with asset batches. | Asset Master Data |
| department | Defines organizational departments and their heads. | Organization / Users |
| disposal | Stores finalized asset disposal information. | Disposal / Unserviceable |
| disposal_case | Tracks disposal recommendations, review, and finalization. | Disposal / Unserviceable |
| disposal_type | Defines modes of disposal. | Disposal / Unserviceable |
| fund_source | Defines funding codes and names. | Asset Master Data |
| inspection_assignment | Tracks inspection assignment, progress, and clarification details. | Inspection / Maintenance |
| inspection_record | Stores inspection observations, verification results, and findings. | Inspection / Maintenance |
| inventory_count | Stores scan/count records and discrepancy review information. | Inventory |
| inventory_count_session | Defines inventory sessions, schedules, scopes, and responsible personnel. | Inventory |
| inventory_helper_invitation | Stores time-limited helper invitations and token hashes. | Inventory |
| inventory_helper_scope_member | Associates a helper with an invitation. | Inventory |
| inventory_helper_session_scope | Associates an invitation with an inventory scope session and encrypted QR information. | Inventory |
| inventory_physical_verification | Preserves physical-verification decisions and observations separately from scan records. | Inventory |
| inventory_report_snapshots | Preserves generated physical-count report data, filters, signatories, and count revision for historical retrieval. | Inventory |
| inventory_rescan | Records proposed scan corrections, previous/corrected observations, versions and review decisions. | Inventory |
| inventory_session_clerk | Associates assigned clerks with inventory sessions. | Inventory |
| inventory_session_helper | Stores helper devices and participation details for inventory sessions. | Inventory |
| inventory_user_session_join | Stores a user-to-session association; the user ID alone is the primary key. | Inventory |
| inventory_year_count | Maps an inventory year to its designated count session. | Inventory |
| issuance | Records asset issuance, return dates, conditions, and accountability-document linkage. | Accountability / Issuance / Transfer / Return |
| issuance_form_snapshots | Preserves the stored payload for an accountability document. | Accountability / Issuance / Transfer / Return |
| lifecycle_notification | Stores user/asset lifecycle notifications and their acknowledgement state. | Lifecycle / Notifications |
| lifecycle_rule_version | Preserves versioned lifecycle assessment parameters and the recorded author/reason. | Lifecycle / Notifications |
| location | Defines rooms/buildings and their office associations. | Organization / Users |
| notification | Stores user notifications and read status. | Lifecycle / Notifications |
| office | Defines offices, department associations, and office heads. | Organization / Users |
| replacement_rule_latest | Stores the latest persisted lifecycle scores, indicators, and replacement recommendations per asset. | Lifecycle / Notifications |
| report_inspection_assignment | Associates unserviceable reports with inspection assignments. | Inspection / Maintenance |
| return_receipts | Preserves return receipt identifiers, document fields and payloads linked to a return or maintenance record. | Accountability / Issuance / Transfer / Return |
| return_receipt_sequences | Stores the last issued return receipt number per year. | Accountability / Issuance / Transfer / Return |
| scanner_api_token | Stores hashed scanner authentication tokens and expiration times. | System / Audit |
| shared_unserviceable_reports | Stores shared unserviceable-property reports and verification workflow state. | Disposal / Unserviceable |
| shared_unserviceable_report_versions | Preserves numbered versions and payloads of shared unserviceable reports. | Disposal / Unserviceable |
| status | Defines reusable status labels and descriptions. | Asset Master Data |
| supplier | Stores supplier reference and contact information. | Asset Master Data |
| system_settings | Stores application settings as key-value pairs. | System / Audit |
| transaction_type | Defines asset transaction types. | System / Audit |
| unit_of_measure | Defines units used to describe asset quantities. | Asset Master Data |
| unserviceable_reports | Stores unserviceable-property report references and snapshots. | Disposal / Unserviceable |
| user | Stores user accounts, role and organizational assignments, and profile information. | Organization / Users |
| user_feature_permission | Stores feature/page permissions for individual users. | Organization / Users |
| user_type | Defines user roles. | Organization / Users |
| user_type_feature_permission | Stores feature/page permissions for user roles. | Organization / Users |

## Detailed physical dictionary

### accountability_document

Stores PAR and ICS document references and the issuing and accountable users.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| accountability_document_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| reference_type | enum('ICS','PAR') | UK | NO | NULL (metadata) | utf8mb4_general_ci |
| accountability_reference_number | varchar(100) | UK | NO | NULL (metadata) | utf8mb4_general_ci |
| issued_to_user_id | int(11) | FK | NO | NULL (metadata) | — |
| issued_by_user_id | int(11) | FK | YES | NULL | — |
| date_issued | datetime | — | NO | current_timestamp() | — |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_acc_doc_issued_by_user | ordinary | issued_by_user_id | BTREE |
| idx_acc_doc_issued_to_user | ordinary | issued_to_user_id | BTREE |
| PRIMARY | PK | accountability_document_id | BTREE |
| uq_acc_doc_type_number | UNIQUE | reference_type, accountability_reference_number | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_acc_doc_issued_by_user | issued_by_user_id → user.(user_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_acc_doc_issued_to_user | issued_to_user_id → user.(user_id) | 1 | 0..many | RESTRICT / RESTRICT |

### article

Defines articles under property classifications.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| article_id | int(10) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| classification_id | int(11) | FK | YES | NULL | — |
| article_name | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| is_active | tinyint(1) | — | NO | 1 | — |
| created_at | datetime | — | NO | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_article_classification | ordinary | classification_id | BTREE |
| idx_article_name | ordinary | article_name | BTREE |
| PRIMARY | PK | article_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_article_classification | classification_id → classification.(classification_id) | 0..1 | 0..many | RESTRICT / RESTRICT |

### asset

Stores individual property records, identification, value, condition, location, and registration details.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| asset_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| property_number | varchar(100) | UK | NO | NULL (metadata) | utf8mb4_general_ci |
| description | text | — | YES | NULL | utf8mb4_general_ci |
| date_acquired | date | — | YES | NULL | — |
| asset_value | decimal(15,2) | — | YES | NULL | — |
| unit_of_measure | varchar(50) | — | NO | 'unit' | utf8mb4_general_ci |
| unit_of_measure_id | int(10) unsigned | FK | YES | NULL | — |
| actual_useful_life | int(11) | — | YES | NULL | — |
| residual_value | decimal(15,2) | — | YES | NULL | — |
| qr_code_string | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| po_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| invoice_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| serial_number | varchar(150) | UK | YES | NULL | utf8mb4_general_ci |
| last_verified_date | date | — | YES | NULL | — |
| location_id | int(11) | FK | YES | NULL | — |
| status_id | int(11) | FK | YES | NULL | — |
| registration_status | varchar(40) | — | YES | NULL | utf8mb4_general_ci |
| registration_requested_by_user_id | int(11) | FK | YES | NULL | — |
| registration_inspection_assignment_id | int(11) | FK | YES | NULL | — |
| registration_submitted_at | datetime | — | YES | NULL | — |
| registration_reviewed_at | datetime | — | YES | NULL | — |
| registration_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| registration_correction_note | text | — | YES | NULL | utf8mb4_general_ci |
| office_id | int(11) | FK | YES | NULL | — |
| classification_id | int(11) | FK | YES | NULL | — |
| article_id | int(10) unsigned | FK | YES | NULL | — |
| fund_source | varchar(10) | FK | YES | NULL | utf8mb4_unicode_ci |
| supplier_id | int(11) | FK | YES | NULL | — |
| asset_batch_id | int(11) | FK | YES | NULL | — |
| condition_rate_id | int(11) | FK | YES | NULL | — |
| asset_image | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| location_assignment_type | varchar(20) | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| condition_rate_id | ordinary | condition_rate_id | BTREE |
| fk_final_875cafd7987d2b2a905a | ordinary | registration_requested_by_user_id | BTREE |
| fk_final_964c209a193b4eda800b | ordinary | registration_inspection_assignment_id | BTREE |
| idx_asset_article | ordinary | article_id | BTREE |
| idx_asset_batch_id | ordinary | asset_batch_id | BTREE |
| idx_asset_classification_id | ordinary | classification_id | BTREE |
| idx_asset_fund_source | ordinary | fund_source | BTREE |
| idx_asset_unit_of_measure | ordinary | unit_of_measure_id | BTREE |
| location_id | ordinary | location_id | BTREE |
| office_id | ordinary | office_id | BTREE |
| PRIMARY | PK | asset_id | BTREE |
| property_number | UNIQUE | property_number | BTREE |
| status_id | ordinary | status_id | BTREE |
| supplier_id | ordinary | supplier_id | BTREE |
| uq_asset_serial_number | UNIQUE | serial_number | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| asset_ibfk_2 | location_id → location.(location_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| asset_ibfk_3 | status_id → status.(status_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| asset_ibfk_4 | office_id → office.(office_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| asset_ibfk_6 | supplier_id → supplier.(supplier_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| asset_ibfk_7 | condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_asset_article | article_id → article.(article_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_asset_batch | asset_batch_id → asset_batch.(asset_batch_id) | 0..1 | 0..many | CASCADE / SET NULL |
| fk_asset_classification_direct | classification_id → classification.(classification_id) | 0..1 | 0..many | CASCADE / SET NULL |
| fk_final_34290ffef64e3ff3077d | unit_of_measure_id → unit_of_measure.(unit_of_measure_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_3eb8366409e3eb107044 | fund_source → fund_source.(fund_code) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_875cafd7987d2b2a905a | registration_requested_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_964c209a193b4eda800b | registration_inspection_assignment_id → inspection_assignment.(inspection_assignment_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### asset_batch

Groups assets with shared descriptive and delivery-reference information.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| asset_batch_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| delivery_id | int(11) | FK | NO | NULL (metadata) | — |
| batch_code | varchar(100) | UK | YES | NULL | utf8mb4_general_ci |
| description | text | — | YES | NULL | utf8mb4_general_ci |
| classification_id | int(11) | FK | YES | NULL | — |
| article_id | int(10) unsigned | FK | YES | NULL | — |
| fund_source | varchar(10) | FK | YES | NULL | utf8mb4_unicode_ci |
| has_serial_number | tinyint(1) | — | NO | 0 | — |
| quantity_received | int(11) | — | NO | NULL (metadata) | — |
| asset_value | decimal(15,2) | — | YES | NULL | — |
| unit_of_measure | varchar(50) | — | NO | 'unit' | utf8mb4_general_ci |
| unit_of_measure_id | int(10) unsigned | FK | YES | NULL | — |
| created_at | datetime | — | NO | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| asset_image | varchar(255) | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_asset_batch_article | ordinary | article_id | BTREE |
| idx_asset_batch_classification_id_direct | ordinary | classification_id | BTREE |
| idx_asset_batch_delivery | ordinary | delivery_id | BTREE |
| idx_asset_batch_fund_source | ordinary | fund_source | BTREE |
| idx_asset_batch_unit_of_measure | ordinary | unit_of_measure_id | BTREE |
| PRIMARY | PK | asset_batch_id | BTREE |
| uq_asset_batch_code | UNIQUE | batch_code | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_asset_batch_article | article_id → article.(article_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_asset_batch_classification_direct | classification_id → classification.(classification_id) | 0..1 | 0..many | CASCADE / SET NULL |
| fk_asset_batch_delivery | delivery_id → delivery.(delivery_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_7953f47cd948ddc05f0b | fund_source → fund_source.(fund_code) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_b9aa84aef2258c2c33f9 | unit_of_measure_id → unit_of_measure.(unit_of_measure_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### asset_component

Records components belonging to individual assets.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| asset_component_id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| component_name | varchar(150) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| description | text | — | YES | NULL | utf8mb4_unicode_ci |
| serial_number | varchar(150) | — | YES | NULL | utf8mb4_unicode_ci |
| component_image | varchar(255) | — | YES | NULL | utf8mb4_unicode_ci |
| quantity | int(10) unsigned | — | NO | 1 | — |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_asset_component_asset | ordinary | asset_id | BTREE |
| PRIMARY | PK | asset_component_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_asset_component_asset | asset_id → asset.(asset_id) | 1 | 0..many | RESTRICT / CASCADE |

### asset_disposal_plan

Records disposal plans, source references and report evidence for an asset.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| source_type | varchar(255) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| source_id | int(10) unsigned | UK | NO | NULL (metadata) | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| method | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| details | text | — | YES | NULL | utf8mb4_unicode_ci |
| report_reference | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| report_snapshot | longtext | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| recorded_by | int(11) | FK | NO | NULL (metadata) | — |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| asset_disposal_plan_source_type_source_id_unique | UNIQUE | source_type, source_id | BTREE |
| fk_final_60350e50043090f263da | ordinary | asset_id | BTREE |
| fk_final_a5f2a77d2a917d409d91 | ordinary | recorded_by | BTREE |
| PRIMARY | PK | id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_60350e50043090f263da | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_a5f2a77d2a917d409d91 | recorded_by → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### asset_lifecycle_review

Records lifecycle review decisions and linked inspection or disposal cases.

Module: Lifecycle / Notifications

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| review_id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| reviewed_by | int(11) | FK | NO | NULL (metadata) | — |
| reviewer_name | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| submission_key | char(36) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| outcome | varchar(40) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| findings | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| remarks | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| next_review_date | date | — | NO | NULL (metadata) | — |
| risk_level | varchar(40) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| assessment_json | longtext | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| inspection_assignment_id | int(11) | FK | YES | NULL | — |
| disposal_case_id | int(11) | FK | YES | NULL | — |
| created_at | timestamp | — | NO | current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| asset_lifecycle_review_asset_id_review_id_index | ordinary | asset_id, review_id | BTREE |
| asset_lifecycle_review_reviewed_by_next_review_date_index | ordinary | reviewed_by, next_review_date | BTREE |
| asset_lifecycle_review_submission_key_unique | UNIQUE | submission_key | BTREE |
| fk_final_a16a46d011ffde68d312 | ordinary | inspection_assignment_id | BTREE |
| fk_final_d587db41df406e4bbc7f | ordinary | disposal_case_id | BTREE |
| PRIMARY | PK | review_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_a16a46d011ffde68d312 | inspection_assignment_id → inspection_assignment.(inspection_assignment_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_cf94ed1ac34fa92d84a3 | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_d587db41df406e4bbc7f | disposal_case_id → disposal_case.(disposal_case_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_d755e44a11675048d85e | reviewed_by → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### asset_maintenance_log

Records maintenance requests, repairs, technician details, costs, and downtime.

Module: Inspection / Maintenance

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| maintenance_log_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| maintenance_date | date | — | NO | NULL (metadata) | — |
| downtime_started_at | datetime | — | YES | NULL | — |
| resolved_at | datetime | — | YES | NULL | — |
| maintenance_type | varchar(80) | — | YES | NULL | utf8mb4_general_ci |
| maintenance_status | varchar(30) | — | NO | 'reported' | utf8mb4_general_ci |
| fault_type | varchar(120) | — | YES | NULL | utf8mb4_general_ci |
| technician_user_id | int(11) | FK | YES | NULL | — |
| technician_name | varchar(150) | — | YES | NULL | utf8mb4_general_ci |
| technician_contact | varchar(50) | — | YES | NULL | utf8mb4_general_ci |
| repair_cost | decimal(12,2) | — | YES | NULL | — |
| downtime_hours | decimal(10,2) | — | YES | NULL | — |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| requested_by_user_id | int(11) | FK | YES | NULL | — |
| work_done | text | — | YES | NULL | utf8mb4_general_ci |
| follow_up_maintenance_date | date | — | YES | NULL | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| resulting_condition_rate_id | int(11) | FK | YES | NULL | — |
| completed_by_user_id | int(11) | FK | YES | NULL | — |
| completed_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_1b1a85ae78074fada909 | ordinary | resulting_condition_rate_id | BTREE |
| fk_final_878dc413c658d4b39a06 | ordinary | completed_by_user_id | BTREE |
| idx_aml_asset_date | ordinary | asset_id, maintenance_date | BTREE |
| idx_aml_asset_fault | ordinary | asset_id, fault_type | BTREE |
| idx_aml_requested_by_user | ordinary | requested_by_user_id | BTREE |
| idx_aml_technician_user | ordinary | technician_user_id | BTREE |
| PRIMARY | PK | maintenance_log_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_aml_requested_by_user | requested_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / SET NULL |
| fk_asset_maintenance_log_technician_user | technician_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / SET NULL |
| fk_final_1b1a85ae78074fada909 | resulting_condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_3228d51bb9e06c8d4b6a | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_878dc413c658d4b39a06 | completed_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### asset_return

Tracks return approval, inspection linkage, and physical receipt of issued assets.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| asset_return_id | int(10) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| maintenance_log_id | int(11) | FK, UK | NO | NULL (metadata) | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| issuance_id | int(11) | FK | NO | NULL (metadata) | — |
| accountability_document_id | int(11) | FK | YES | NULL | — |
| status | varchar(40) | — | NO | 'approved' | utf8mb4_unicode_ci |
| approved_by_user_id | int(11) | FK | YES | NULL | — |
| approved_at | datetime | — | YES | NULL | — |
| received_by_user_id | int(11) | FK | YES | NULL | — |
| received_at | datetime | — | YES | NULL | — |
| received_location | varchar(255) | — | YES | NULL | utf8mb4_unicode_ci |
| receipt_notes | text | — | YES | NULL | utf8mb4_unicode_ci |
| inspection_assignment_id | int(11) | FK, UK | YES | NULL | — |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| asset_return_asset_id_index | ordinary | asset_id | BTREE |
| asset_return_inspection_assignment_id_unique | UNIQUE | inspection_assignment_id | BTREE |
| asset_return_maintenance_log_id_unique | UNIQUE | maintenance_log_id | BTREE |
| asset_return_status_index | ordinary | status | BTREE |
| fk_final_218c56d754b30c2f5e57 | ordinary | issuance_id | BTREE |
| fk_final_aef7e65b4e0e81ff5d75 | ordinary | accountability_document_id | BTREE |
| fk_final_c5d0e474e35e0a06819a | ordinary | approved_by_user_id | BTREE |
| fk_final_eaf14730dcb8c50c260a | ordinary | received_by_user_id | BTREE |
| PRIMARY | PK | asset_return_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_218c56d754b30c2f5e57 | issuance_id → issuance.(issuance_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_aef7e65b4e0e81ff5d75 | accountability_document_id → accountability_document.(accountability_document_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_c5d0e474e35e0a06819a | approved_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_c66ec08a89ed0d31b25c | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_dbb24df4b0679c9735f1 | maintenance_log_id → asset_maintenance_log.(maintenance_log_id) | 1 | 0..1 | CASCADE / RESTRICT |
| fk_final_e5b426ea4ea223eda3ce | inspection_assignment_id → inspection_assignment.(inspection_assignment_id) | 0..1 | 0..1 | CASCADE / RESTRICT |
| fk_final_eaf14730dcb8c50c260a | received_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### asset_transfer_logs

Records asset accountability transfers.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| asset_transfer_logs_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| transfer_date | datetime | — | YES | current_timestamp() | — |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| asset_id | int(11) | FK | YES | NULL | — |
| transfer_from | int(11) | FK | YES | NULL | — |
| transfer_to | int(11) | FK | YES | NULL | — |
| approved_by | int(11) | FK | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| asset_id | ordinary | asset_id | BTREE |
| fk_final_0d85ea9fdb3e21790789 | ordinary | transfer_from | BTREE |
| fk_final_5193e42782e4425fe6fc | ordinary | approved_by | BTREE |
| fk_final_5a13f59edc7fff3e77f3 | ordinary | transfer_to | BTREE |
| PRIMARY | PK | asset_transfer_logs_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| asset_transfer_logs_ibfk_1 | asset_id → asset.(asset_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_final_0d85ea9fdb3e21790789 | transfer_from → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_5193e42782e4425fe6fc | approved_by → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_5a13f59edc7fff3e77f3 | transfer_to → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### asset_transfer_request

Tracks requested accountability transfers, approval and completion linkage.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| transfer_request_id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| requested_by | int(11) | FK | NO | NULL (metadata) | — |
| current_issuance_id | int(11) | FK | NO | NULL (metadata) | — |
| proposed_recipient_id | int(11) | FK | NO | NULL (metadata) | — |
| reason | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| status | varchar(20) | — | NO | 'pending' | utf8mb4_unicode_ci |
| open_asset_id | int(11) | FK, UK | YES | NULL | — |
| reviewed_by | int(11) | FK | YES | NULL | — |
| reviewed_at | timestamp | — | YES | NULL | — |
| review_remarks | text | — | YES | NULL | utf8mb4_unicode_ci |
| completed_transfer_id | int(11) | FK, UK | YES | NULL | — |
| completed_document_id | int(11) | FK | YES | NULL | — |
| completed_at | timestamp | — | YES | NULL | — |
| legacy_maintenance_log_id | int(11) | FK, UK | YES | NULL | — |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| asset_transfer_request_asset_id_index | ordinary | asset_id | BTREE |
| asset_transfer_request_completed_transfer_id_unique | UNIQUE | completed_transfer_id | BTREE |
| asset_transfer_request_legacy_maintenance_log_id_unique | UNIQUE | legacy_maintenance_log_id | BTREE |
| asset_transfer_request_open_asset_id_unique | UNIQUE | open_asset_id | BTREE |
| asset_transfer_request_proposed_recipient_id_index | ordinary | proposed_recipient_id | BTREE |
| asset_transfer_request_requested_by_index | ordinary | requested_by | BTREE |
| asset_transfer_request_status_index | ordinary | status | BTREE |
| fk_final_7a1b696ee2f7d3f485bb | ordinary | reviewed_by | BTREE |
| fk_final_b0a23e0b4ecdb7d85f7b | ordinary | current_issuance_id | BTREE |
| fk_final_ccffbcc2601a7e22f5c3 | ordinary | completed_document_id | BTREE |
| PRIMARY | PK | transfer_request_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_6be7ba90536b07f56193 | proposed_recipient_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_7a1b696ee2f7d3f485bb | reviewed_by → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_7c2c0d7318306bd51127 | requested_by → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_b0a23e0b4ecdb7d85f7b | current_issuance_id → issuance.(issuance_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_b253421084f0a25660ce | completed_transfer_id → asset_transfer_logs.(asset_transfer_logs_id) | 0..1 | 0..1 | CASCADE / RESTRICT |
| fk_final_b292d72bb64460bb3495 | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_c687fca27f9c5983b739 | open_asset_id → asset.(asset_id) | 0..1 | 0..1 | CASCADE / RESTRICT |
| fk_final_ccffbcc2601a7e22f5c3 | completed_document_id → accountability_document.(accountability_document_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_ec3f34e5de2ecb9139d3 | legacy_maintenance_log_id → asset_maintenance_log.(maintenance_log_id) | 0..1 | 0..1 | CASCADE / RESTRICT |

### audit_trail

Records user actions and their timestamps.

Module: System / Audit

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| audit_trail_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| action | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| timestamp | datetime | — | YES | current_timestamp() | — |
| user_id | int(11) | FK | YES | NULL | — |
| details | longtext | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | audit_trail_id | BTREE |
| user_id | ordinary | user_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| audit_trail_ibfk_1 | user_id → user.(user_id) | 0..1 | 0..many | RESTRICT / RESTRICT |

### classification

Defines property classifications and standard useful lives.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| classification_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| classification_name | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| classification_code | varchar(50) | — | YES | NULL | utf8mb4_general_ci |
| standard_useful_life_years | int(11) | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | classification_id | BTREE |

No declared foreign keys.

### condition_rate

Defines asset condition ratings.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| condition_rate_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| condition_label | varchar(50) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| description | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | condition_rate_id | BTREE |

No declared foreign keys.

### delivery

Stores retained delivery and supplier references associated with asset batches.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| delivery_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| delivery_code | varchar(100) | UK | YES | NULL | utf8mb4_general_ci |
| supplier_id | int(11) | FK | YES | NULL | — |
| po_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| invoice_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| date_received | date | — | YES | NULL | — |
| created_at | datetime | — | NO | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_delivery_supplier | ordinary | supplier_id | BTREE |
| PRIMARY | PK | delivery_id | BTREE |
| uq_delivery_code | UNIQUE | delivery_code | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_delivery_supplier | supplier_id → supplier.(supplier_id) | 0..1 | 0..many | CASCADE / SET NULL |

### department

Defines organizational departments and their heads.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| department_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| department_name | varchar(100) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| department_head | int(11) | FK | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_dept_head | ordinary | department_head | BTREE |
| PRIMARY | PK | department_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_dept_head | department_head → user.(user_id) | 0..1 | 0..many | RESTRICT / SET NULL |

### disposal

Stores finalized asset disposal information.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| disposal_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| date_disposed | date | — | YES | NULL | — |
| iirup_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| appraised_value | decimal(15,2) | — | YES | NULL | — |
| or_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| asset_id | int(11) | FK | YES | NULL | — |
| disposal_type_id | int(11) | FK | YES | NULL | — |
| inventory_count_id | int(11) | FK | YES | NULL | — |
| finalized_by_user_id | int(11) | FK | YES | NULL | — |
| reference_number | varchar(150) | — | YES | NULL | utf8mb4_general_ci |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| method_details | text | — | YES | NULL | utf8mb4_general_ci |
| sale_amount | decimal(15,2) | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_eae5070540fee2deee7a | ordinary | finalized_by_user_id | BTREE |
| idx_disposal_asset | ordinary | asset_id | BTREE |
| idx_disposal_inventory_count | ordinary | inventory_count_id | BTREE |
| idx_disposal_type | ordinary | disposal_type_id | BTREE |
| PRIMARY | PK | disposal_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_371d60cbf8a932c27c37 | asset_id → asset.(asset_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_5c88197a25896bc3d973 | inventory_count_id → inventory_count.(inventory_count_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_6f24934a5978eb611c25 | disposal_type_id → disposal_type.(disposal_type_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_eae5070540fee2deee7a | finalized_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### disposal_case

Tracks disposal recommendations, review, and finalization.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| disposal_case_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| source | varchar(60) | — | NO | 'manual' | utf8mb4_general_ci |
| source_reference_id | int(11) | — | YES | NULL | — |
| recommended_by_user_id | int(11) | FK | YES | NULL | — |
| reviewed_by_user_id | int(11) | FK | YES | NULL | — |
| finalized_by_user_id | int(11) | FK | YES | NULL | — |
| reason | text | — | YES | NULL | utf8mb4_general_ci |
| inspector_findings | text | — | YES | NULL | utf8mb4_general_ci |
| validation_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| status | varchar(40) | — | NO | 'inspector_reviewed' | utf8mb4_general_ci |
| date_disposed | date | — | YES | NULL | — |
| mode_of_disposal | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| reference_number | varchar(150) | — | YES | NULL | utf8mb4_general_ci |
| final_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| disposal_id | int(11) | FK | YES | NULL | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_1d0f2610985e3ad56727 | ordinary | finalized_by_user_id | BTREE |
| fk_final_3518bcafa26865080869 | ordinary | recommended_by_user_id | BTREE |
| fk_final_4ee9cfd92487df2c7ae1 | ordinary | disposal_id | BTREE |
| fk_final_cf13d068ba103a45e605 | ordinary | reviewed_by_user_id | BTREE |
| idx_disposal_case_asset | ordinary | asset_id | BTREE |
| idx_disposal_case_source | ordinary | source, source_reference_id | BTREE |
| idx_disposal_case_status | ordinary | status | BTREE |
| PRIMARY | PK | disposal_case_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_1d0f2610985e3ad56727 | finalized_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_3518bcafa26865080869 | recommended_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_4ee9cfd92487df2c7ae1 | disposal_id → disposal.(disposal_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_67a7dd5b86ba502128fb | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_cf13d068ba103a45e605 | reviewed_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### disposal_type

Defines modes of disposal.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| disposal_type_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| mode_of_disposal | varchar(100) | — | NO | NULL (metadata) | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | disposal_type_id | BTREE |

No declared foreign keys.

### fund_source

Defines funding codes and names.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| fund_source_id | int(10) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| fund_code | varchar(10) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| fund_name | varchar(100) | — | YES | NULL | utf8mb4_unicode_ci |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fund_source_fund_code_unique | UNIQUE | fund_code | BTREE |
| PRIMARY | PK | fund_source_id | BTREE |

No declared foreign keys.

### inspection_assignment

Tracks inspection assignment, progress, and clarification details.

Module: Inspection / Maintenance

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inspection_assignment_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_id | int(11) | FK | YES | NULL | — |
| delivery_id | int(11) | FK | YES | NULL | — |
| supplier_id | int(11) | FK | YES | NULL | — |
| po_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| inspection_scope | varchar(30) | — | NO | 'Asset' | utf8mb4_general_ci |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| assigned_to_user_id | int(11) | FK | NO | NULL (metadata) | — |
| assigned_by_user_id | int(11) | FK | YES | NULL | — |
| assigned_date | datetime | — | YES | current_timestamp() | — |
| reason_for_inspection | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| priority | varchar(30) | — | YES | 'Normal' | utf8mb4_general_ci |
| status | varchar(30) | — | YES | 'Assigned' | utf8mb4_general_ci |
| clarification_reason | text | — | YES | NULL | utf8mb4_general_ci |
| clarification_requested_by_user_id | int(11) | FK | YES | NULL | — |
| clarification_requested_at | datetime | — | YES | NULL | — |
| started_at | datetime | — | YES | NULL | — |
| completed_at | datetime | — | YES | NULL | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_44420747c6eabde528ba | ordinary | assigned_by_user_id | BTREE |
| fk_final_56c7bf1b69ac53a93d85 | ordinary | clarification_requested_by_user_id | BTREE |
| idx_inspection_assignment_asset | ordinary | asset_id | BTREE |
| idx_inspection_assignment_inspector | ordinary | assigned_to_user_id | BTREE |
| idx_inspection_assignment_status | ordinary | status | BTREE |
| inspection_assignment_delivery_id_index | ordinary | delivery_id | BTREE |
| inspection_assignment_inventory_count_id_index | ordinary | inventory_count_id | BTREE |
| inspection_assignment_po_number_index | ordinary | po_number | BTREE |
| inspection_assignment_supplier_id_index | ordinary | supplier_id | BTREE |
| PRIMARY | PK | inspection_assignment_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_0720cbf89f97ad97d050 | delivery_id → delivery.(delivery_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_44420747c6eabde528ba | assigned_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_5455712d6b02069a1659 | inventory_count_id → inventory_count.(inventory_count_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_56c7bf1b69ac53a93d85 | clarification_requested_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_57ef47bd1d766dd36e2b | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_cc245de99144d0f098b1 | assigned_to_user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_f8ebc6c5d70351e66312 | supplier_id → supplier.(supplier_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### inspection_record

Stores inspection observations, verification results, and findings.

Module: Inspection / Maintenance

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inspection_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| inspector_user_id | int(11) | FK | NO | NULL (metadata) | — |
| inspection_assignment_id | int(11) | FK | YES | NULL | — |
| inspection_date | date | — | NO | NULL (metadata) | — |
| observed_location | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| observed_condition_rate_id | int(11) | FK | YES | NULL | — |
| identity_verified | tinyint(1) | — | YES | 0 | — |
| location_verified | tinyint(1) | — | YES | 0 | — |
| condition_verified | tinyint(1) | — | YES | 0 | — |
| findings | text | — | NO | NULL (metadata) | utf8mb4_general_ci |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| inspection_status | varchar(30) | — | YES | 'Completed' | utf8mb4_general_ci |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| appraised_value | decimal(15,2) | — | YES | NULL | — |
| unserviceable_reason | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_fd798de344948f3a2fc0 | ordinary | observed_condition_rate_id | BTREE |
| idx_inspection_record_asset | ordinary | asset_id | BTREE |
| idx_inspection_record_assignment | ordinary | inspection_assignment_id | BTREE |
| idx_inspection_record_inspector | ordinary | inspector_user_id | BTREE |
| PRIMARY | PK | inspection_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_14ffc56e245a806adddf | inspector_user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_6bdd4d3c84466d6789fe | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_c8d7247960f91a5df8d8 | inspection_assignment_id → inspection_assignment.(inspection_assignment_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_fd798de344948f3a2fc0 | observed_condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### inventory_count

Stores scan/count records and discrepancy review information.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inventory_count_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_session_id | int(11) | FK, UK | NO | NULL (metadata) | — |
| asset_id | int(11) | FK, UK | YES | NULL | — |
| scanned_location_id | int(11) | FK | YES | NULL | — |
| observed_condition_rate_id | int(11) | FK | YES | NULL | — |
| scan_datetime | datetime | — | YES | NULL | — |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| scanned_by_user_id | int(11) | FK | YES | NULL | — |
| inventory_session_helper_id | int(11) | FK | YES | NULL | — |
| qr_code_string | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| scanned_at | datetime | — | YES | NULL | — |
| is_duplicate | tinyint(1) | — | YES | 0 | — |
| is_location_match | tinyint(1) | — | YES | 1 | — |
| is_condition_match | tinyint(1) | — | YES | 1 | — |
| discrepancy_status | varchar(40) | — | YES | 'pending' | utf8mb4_general_ci |
| condition_verification_status | varchar(40) | — | YES | 'pending' | utf8mb4_general_ci |
| disposal_verification_status | varchar(40) | — | YES | 'pending' | utf8mb4_general_ci |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| scanned_location_text | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| discrepancy_verified_by_user_id | int(11) | FK | YES | NULL | — |
| condition_verified_by_user_id | int(11) | FK | YES | NULL | — |
| discrepancy_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| condition_verification_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| disposal_verification_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| disposal_verified_by_user_id | int(11) | FK | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_a35eb2f94038eb6f3f3b | ordinary | discrepancy_verified_by_user_id | BTREE |
| fk_final_c42c16d239589d4949f6 | ordinary | inventory_session_helper_id | BTREE |
| fk_final_d47d05b4c2da47fb5317 | ordinary | disposal_verified_by_user_id | BTREE |
| fk_final_e9f77980b554700d3b46 | ordinary | condition_verified_by_user_id | BTREE |
| fk_ic_asset | ordinary | asset_id | BTREE |
| fk_ic_condition | ordinary | observed_condition_rate_id | BTREE |
| fk_ic_location | ordinary | scanned_location_id | BTREE |
| fk_ic_user | ordinary | scanned_by_user_id | BTREE |
| PRIMARY | PK | inventory_count_id | BTREE |
| unique_session_asset | UNIQUE | inventory_count_session_id, asset_id | BTREE |
| uq_session_asset | UNIQUE | inventory_count_session_id, asset_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_260f425ed10146160484 | asset_id → asset.(asset_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_2c960a4bf542f4519947 | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_a35eb2f94038eb6f3f3b | discrepancy_verified_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_c42c16d239589d4949f6 | inventory_session_helper_id → inventory_session_helper.(inventory_session_helper_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_d47d05b4c2da47fb5317 | disposal_verified_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_e9f77980b554700d3b46 | condition_verified_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_ic_condition | observed_condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT / SET NULL |
| fk_ic_location | scanned_location_id → location.(location_id) | 0..1 | 0..many | RESTRICT / SET NULL |
| fk_ic_user | scanned_by_user_id → user.(user_id) | 0..1 | 0..many | RESTRICT / SET NULL |

### inventory_count_session

Defines inventory sessions, schedules, scopes, and responsible personnel.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inventory_count_session_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| inventory_year | int(11) | — | YES | NULL | — |
| start_date | datetime | — | YES | NULL | — |
| end_date | datetime | — | YES | NULL | — |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| status_id | int(11) | FK | YES | NULL | — |
| started_by_user_id | int(11) | FK | YES | NULL | — |
| session_name | varchar(150) | — | NO | 'Inventory Session' | utf8mb4_general_ci |
| scope_type | varchar(50) | — | YES | 'office' | utf8mb4_general_ci |
| scope_id | int(11) | — | YES | NULL | — |
| scope_value | varchar(150) | — | YES | '' | utf8mb4_general_ci |
| created_by_user_id | int(11) | FK | NO | NULL (metadata) | — |
| assigned_clerk_user_id | int(11) | FK | YES | NULL | — |
| assigned_inspector_user_id | int(11) | FK | YES | NULL | — |
| started_at | datetime | — | YES | NULL | — |
| ended_at | datetime | — | YES | NULL | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| scope_meta | text | — | YES | NULL | utf8mb4_general_ci |
| scheduled_start_date | date | — | YES | NULL | — |
| scheduled_end_date | date | — | YES | NULL | — |
| parent_inventory_session_id | int(11) | FK | YES | NULL | — |
| revision_number | int(10) unsigned | — | NO | 1 | — |
| reopened_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_5e75ef144d53bd7f3d86 | ordinary | assigned_clerk_user_id | BTREE |
| fk_final_819b091e87cb7d03fcda | ordinary | assigned_inspector_user_id | BTREE |
| fk_final_e15ab7b5abcfc239361f | ordinary | created_by_user_id | BTREE |
| idx_ics_started_by_user_id | ordinary | started_by_user_id | BTREE |
| idx_ics_status_id | ordinary | status_id | BTREE |
| inventory_count_session_parent_inventory_session_id_index | ordinary | parent_inventory_session_id | BTREE |
| PRIMARY | PK | inventory_count_session_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_08928bf484935ad99b8e | started_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_5e75ef144d53bd7f3d86 | assigned_clerk_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_819b091e87cb7d03fcda | assigned_inspector_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_d671954ef9b9a600788e | status_id → status.(status_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_d89d3071305ecdbb8dec | parent_inventory_session_id → inventory_count_session.(inventory_count_session_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_e15ab7b5abcfc239361f | created_by_user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_helper_invitation

Stores time-limited helper invitations and token hashes.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_session_id | int(11) | FK | NO | NULL (metadata) | — |
| office_id | int(11) | FK | NO | NULL (metadata) | — |
| helper_name | varchar(120) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| token_hash | varchar(64) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_by_user_id | int(11) | FK | NO | NULL (metadata) | — |
| inventory_session_helper_id | int(11) | FK, UK | YES | NULL | — |
| expires_at | timestamp | — | NO | current_timestamp() | — |
| revoked_at | timestamp | — | YES | NULL | — |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_4a99c8b6b4b4106d7188 | ordinary | created_by_user_id | BTREE |
| fk_final_961ed854f5234263afad | ordinary | office_id | BTREE |
| inventory_helper_invitation_inventory_count_session_id_index | ordinary | inventory_count_session_id | BTREE |
| inventory_helper_invitation_inventory_session_helper_id_unique | UNIQUE | inventory_session_helper_id | BTREE |
| inventory_helper_invitation_token_hash_unique | UNIQUE | token_hash | BTREE |
| PRIMARY | PK | id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_2b953881d3240a90b59a | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_4a99c8b6b4b4106d7188 | created_by_user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_961ed854f5234263afad | office_id → office.(office_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_c7d50385e716f012000c | inventory_session_helper_id → inventory_session_helper.(inventory_session_helper_id) | 0..1 | 0..1 | CASCADE / RESTRICT |

### inventory_helper_scope_member

Associates a helper with an invitation.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inventory_session_helper_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| invitation_id | bigint(20) unsigned | FK | NO | NULL (metadata) | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| inventory_helper_scope_member_invitation_id_index | ordinary | invitation_id | BTREE |
| PRIMARY | PK | inventory_session_helper_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_444aacd2fc7e647f6587 | inventory_session_helper_id → inventory_session_helper.(inventory_session_helper_id) | 1 | 0..1 | CASCADE / RESTRICT |
| fk_final_801fefc9aa06d4d0c251 | invitation_id → inventory_helper_invitation.(id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_helper_session_scope

Associates an invitation with an inventory scope session and encrypted QR information.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| invitation_id | bigint(20) unsigned | PK, FK | NO | NULL (metadata) | — |
| scope_session_id | int(11) | FK | NO | NULL (metadata) | — |
| encrypted_qr | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| inventory_helper_session_scope_scope_session_id_index | ordinary | scope_session_id | BTREE |
| PRIMARY | PK | invitation_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_334d22c1a21c1df42d33 | invitation_id → inventory_helper_invitation.(id) | 1 | 0..1 | CASCADE / RESTRICT |
| fk_final_8bac09b9a57b5a1f6ff0 | scope_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_physical_verification

Preserves physical-verification decisions and observations separately from scan records.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| verification_id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_session_id | int(11) | FK | NO | NULL (metadata) | — |
| asset_id | int(11) | FK | NO | NULL (metadata) | — |
| result | varchar(20) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| observed_condition_rate_id | int(11) | FK | YES | NULL | — |
| observed_location | varchar(255) | — | YES | NULL | utf8mb4_unicode_ci |
| accountability_findings | text | — | YES | NULL | utf8mb4_unicode_ci |
| remarks | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| recorded_by_user_id | int(11) | FK | NO | NULL (metadata) | — |
| recorded_at | timestamp | — | NO | current_timestamp() | — |
| custody_json | text | — | YES | NULL | utf8mb4_unicode_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_6e3c7269d202176a34bf | ordinary | recorded_by_user_id | BTREE |
| fk_final_72317657c7d9b97927fb | ordinary | observed_condition_rate_id | BTREE |
| fk_final_ed76338fd8a1bfc5c06f | ordinary | asset_id | BTREE |
| physical_verification_lookup | ordinary | inventory_count_session_id, asset_id, verification_id | BTREE |
| PRIMARY | PK | verification_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_6e3c7269d202176a34bf | recorded_by_user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_72317657c7d9b97927fb | observed_condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_7b2195187c9efb968da3 | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_ed76338fd8a1bfc5c06f | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_report_snapshots

Preserves generated physical-count report data, filters, signatories, and count revision for historical retrieval.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_session_id | int(11) | FK | NO | NULL (metadata) | — |
| revision_number | int(10) unsigned | — | NO | NULL (metadata) | — |
| report_type | varchar(40) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_by_user_id | int(11) | FK | NO | NULL (metadata) | — |
| created_at | timestamp | — | NO | current_timestamp() | — |
| payload | longtext | — | NO | NULL (metadata) | utf8mb4_unicode_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_bdc3f47cebed4271efaa | ordinary | created_by_user_id | BTREE |
| inventory_report_snapshots_inventory_count_session_id_index | ordinary | inventory_count_session_id | BTREE |
| PRIMARY | PK | id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_4feab55199e7745ea55b | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_bdc3f47cebed4271efaa | created_by_user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_rescan

Records proposed scan corrections, previous/corrected observations, versions and review decisions.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| rescan_id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_id | int(11) | FK | NO | NULL (metadata) | — |
| open_inventory_count_id | int(11) | FK, UK | YES | NULL | — |
| submitted_by_user_id | int(11) | FK | NO | NULL (metadata) | — |
| base_version | varchar(64) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| previous_observation | longtext | — | NO | NULL (metadata) | utf8mb4_bin |
| corrected_observation | longtext | — | NO | NULL (metadata) | utf8mb4_bin |
| reason | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| status | varchar(20) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| reviewed_by_user_id | int(11) | FK | YES | NULL | — |
| review_remarks | text | — | YES | NULL | utf8mb4_unicode_ci |
| created_at | datetime | — | NO | NULL (metadata) | — |
| reviewed_at | datetime | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| inventory_rescan_inventory_count_id_rescan_id_index | ordinary | inventory_count_id, rescan_id | BTREE |
| inventory_rescan_open_inventory_count_id_unique | UNIQUE | open_inventory_count_id | BTREE |
| inventory_rescan_reviewed_by_user_id_foreign | ordinary | reviewed_by_user_id | BTREE |
| inventory_rescan_status_rescan_id_index | ordinary | status, rescan_id | BTREE |
| inventory_rescan_submitted_by_user_id_foreign | ordinary | submitted_by_user_id | BTREE |
| PRIMARY | PK | rescan_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| inventory_rescan_inventory_count_id_foreign | inventory_count_id → inventory_count.(inventory_count_id) | 1 | 0..many | RESTRICT / RESTRICT |
| inventory_rescan_open_inventory_count_id_foreign | open_inventory_count_id → inventory_count.(inventory_count_id) | 0..1 | 0..1 | RESTRICT / RESTRICT |
| inventory_rescan_reviewed_by_user_id_foreign | reviewed_by_user_id → user.(user_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| inventory_rescan_submitted_by_user_id_foreign | submitted_by_user_id → user.(user_id) | 1 | 0..many | RESTRICT / RESTRICT |

CHECK corrected_observation: json_valid(`corrected_observation`)

CHECK previous_observation: json_valid(`previous_observation`)

### inventory_session_clerk

Associates assigned clerks with inventory sessions.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inventory_count_session_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| user_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_inventory_session_clerk_user | ordinary | user_id | BTREE |
| PRIMARY | PK | inventory_count_session_id, user_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_2a3cae88f90c3a6c4ae6 | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_53714beb66c93c8ba092 | user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_session_helper

Stores helper devices and participation details for inventory sessions.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inventory_session_helper_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| inventory_count_session_id | int(11) | FK, UK | NO | NULL (metadata) | — |
| helper_name | varchar(120) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| device_id | varchar(191) | UK | NO | NULL (metadata) | utf8mb4_general_ci |
| token_hash | char(64) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| last_seen_at | datetime | — | YES | NULL | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_inventory_helper_session | ordinary | inventory_count_session_id | BTREE |
| idx_inventory_helper_token | ordinary | token_hash | BTREE |
| PRIMARY | PK | inventory_session_helper_id | BTREE |
| uniq_inventory_helper_device | UNIQUE | inventory_count_session_id, device_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_9eaa784b630aad9c4060 | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / RESTRICT |

### inventory_user_session_join

Stores a user-to-session association; the user ID alone is the primary key.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| user_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| inventory_count_session_id | int(11) | FK | NO | NULL (metadata) | — |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_inventory_user_session_join_session | ordinary | inventory_count_session_id | BTREE |
| PRIMARY | PK | user_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_4b051714fc170545303d | user_id → user.(user_id) | 1 | 0..1 | CASCADE / CASCADE |
| fk_final_ab7fbd2138e5912921bf | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 1 | 0..many | CASCADE / CASCADE |

### inventory_year_count

Maps an inventory year to its designated count session.

Module: Inventory

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| inventory_year | int(10) unsigned | PK | NO | NULL (metadata) | — |
| inventory_count_session_id | int(11) | FK, UK | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| inventory_year_count_inventory_count_session_id_unique | UNIQUE | inventory_count_session_id | BTREE |
| PRIMARY | PK | inventory_year | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_778ef62158af44b1cc0e | inventory_count_session_id → inventory_count_session.(inventory_count_session_id) | 0..1 | 0..1 | CASCADE / RESTRICT |

### issuance

Records asset issuance, return dates, conditions, and accountability-document linkage.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| issuance_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| accountability_document_id | int(11) | FK | YES | NULL | — |
| date_issued | datetime | — | YES | current_timestamp() | — |
| date_returned | date | — | YES | NULL | — |
| remarks | text | — | YES | NULL | utf8mb4_general_ci |
| transaction_type_id | int(11) | FK | YES | NULL | — |
| issued_condition_rate_id | int(11) | FK | YES | NULL | — |
| returned_condition_rate_id | int(11) | FK | YES | NULL | — |
| asset_id | int(11) | FK | YES | NULL | — |
| status_id | int(11) | FK | NO | 4 | — |
| return_request_status | varchar(20) | — | NO | 'none' | utf8mb4_general_ci |
| return_request_remarks | text | — | YES | NULL | utf8mb4_general_ci |
| return_requested_by_user_id | int(11) | FK | YES | NULL | — |
| return_requested_at | datetime | — | YES | NULL | — |
| inspected_by_user_id | int(11) | FK | YES | NULL | — |
| inspected_at | datetime | — | YES | NULL | — |
| inspection_remarks | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| asset_id | ordinary | asset_id | BTREE |
| fk_final_175a82f8937bdcad1d33 | ordinary | return_requested_by_user_id | BTREE |
| fk_final_2d9c0022d6250b7f5d46 | ordinary | inspected_by_user_id | BTREE |
| fk_issuance_issued_condition | ordinary | issued_condition_rate_id | BTREE |
| fk_issuance_returned_condition | ordinary | returned_condition_rate_id | BTREE |
| fk_issuance_status | ordinary | status_id | BTREE |
| fk_trans_type | ordinary | transaction_type_id | BTREE |
| idx_issuance_acc_doc_id | ordinary | accountability_document_id | BTREE |
| PRIMARY | PK | issuance_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_175a82f8937bdcad1d33 | return_requested_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_2d9c0022d6250b7f5d46 | inspected_by_user_id → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_issuance_acc_doc | accountability_document_id → accountability_document.(accountability_document_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_issuance_issued_condition | issued_condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_issuance_returned_condition | returned_condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_issuance_status | status_id → status.(status_id) | 1 | 0..many | RESTRICT / RESTRICT |
| fk_trans_type | transaction_type_id → transaction_type.(transaction_type_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| issuance_ibfk_2 | asset_id → asset.(asset_id) | 0..1 | 0..many | RESTRICT / RESTRICT |

### issuance_form_snapshots

Preserves the stored payload for an accountability document.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| accountability_document_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| payload | longtext | — | NO | NULL (metadata) | utf8mb4_bin |
| created_at | timestamp | — | NO | current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | accountability_document_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_5daa9d9e2e5088c14c06 | accountability_document_id → accountability_document.(accountability_document_id) | 1 | 0..1 | CASCADE / RESTRICT |

CHECK payload: json_valid(`payload`)

### lifecycle_notification

Stores user/asset lifecycle notifications and their acknowledgement state.

Module: Lifecycle / Notifications

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| lifecycle_notification_id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| asset_id | int(11) | FK, UK | NO | NULL (metadata) | — |
| user_id | int(11) | FK, UK | NO | NULL (metadata) | — |
| fingerprint | varchar(64) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| revision | int(10) unsigned | — | NO | 1 | — |
| active | tinyint(1) | — | NO | 1 | — |
| risk_level | varchar(40) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| title | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| message | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| rules_json | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| lifecycle_notification_asset_id_user_id_unique | UNIQUE | asset_id, user_id | BTREE |
| lifecycle_notification_user_id_active_index | ordinary | user_id, active | BTREE |
| PRIMARY | PK | lifecycle_notification_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_24c3580bf2af2a05da5e | user_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_cfed99666c8c8a6ed08f | asset_id → asset.(asset_id) | 1 | 0..many | CASCADE / RESTRICT |

### lifecycle_rule_version

Preserves versioned lifecycle assessment parameters and the recorded author/reason.

Module: Lifecycle / Notifications

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| version | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| parameters_json | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_by | int(11) | FK | YES | NULL | — |
| reason | text | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_at | timestamp | — | NO | current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_61feaf19ae51741cf084 | ordinary | created_by | BTREE |
| PRIMARY | PK | version | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_61feaf19ae51741cf084 | created_by → user.(user_id) | 0..1 | 0..many | CASCADE / RESTRICT |

### location

Defines rooms/buildings and their office associations.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| location_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| location_name | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| room_name | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| building | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| office_id | int(11) | FK | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_location_office_id | ordinary | office_id | BTREE |
| PRIMARY | PK | location_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_location_office | office_id → office.(office_id) | 0..1 | 0..many | RESTRICT / SET NULL |

### notification

Stores user notifications and read status.

Module: Lifecycle / Notifications

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| notification_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| user_id | int(11) | FK | NO | NULL (metadata) | — |
| title | varchar(100) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| message | text | — | NO | NULL (metadata) | utf8mb4_general_ci |
| is_read | tinyint(1) | — | YES | 0 | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_notif_user | ordinary | user_id | BTREE |
| PRIMARY | PK | notification_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_notif_user | user_id → user.(user_id) | 1 | 0..many | RESTRICT / RESTRICT |

### office

Defines offices, department associations, and office heads.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| office_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| office_name | varchar(100) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| head_of_office | int(11) | FK | YES | NULL | — |
| department_id | int(11) | FK | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_office_department | ordinary | department_id | BTREE |
| fk_office_head | ordinary | head_of_office | BTREE |
| PRIMARY | PK | office_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_office_department | department_id → department.(department_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_office_head | head_of_office → user.(user_id) | 0..1 | 0..many | RESTRICT / SET NULL |

### replacement_rule_latest

Stores the latest persisted lifecycle scores, indicators, and replacement recommendations per asset.

Module: Lifecycle / Notifications

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| asset_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| property_number | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| asset_name | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| useful_life_years | int(11) | — | NO | NULL (metadata) | — |
| age_years | int(11) | — | NO | NULL (metadata) | — |
| life_percent | int(11) | — | NO | NULL (metadata) | — |
| risk_score | int(11) | — | YES | NULL | — |
| age_score | int(11) | — | YES | NULL | — |
| condition_score | int(11) | — | YES | NULL | — |
| maintenance_score | int(11) | — | YES | NULL | — |
| maintenance_count_12m | int(11) | — | YES | NULL | — |
| repeated_fault_count_12m | int(11) | — | YES | NULL | — |
| repair_cost_12m | decimal(12,2) | — | YES | NULL | — |
| last_physical_count_date | date | — | YES | NULL | — |
| missing_in_physical_count | tinyint(1) | — | NO | 0 | — |
| location_mismatch_flag | tinyint(1) | — | NO | 0 | — |
| condition_mismatch_flag | tinyint(1) | — | NO | 0 | — |
| status_inconsistent_flag | tinyint(1) | — | NO | 0 | — |
| maintenance_overdue_flag | tinyint(1) | — | NO | 0 | — |
| triggered_rules_json | text | — | YES | NULL | utf8mb4_general_ci |
| alert_tags_json | text | — | YES | NULL | utf8mb4_general_ci |
| condition_rate_id | int(11) | FK | YES | NULL | — |
| status_id | int(11) | FK | YES | NULL | — |
| risk_level | varchar(40) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| recommendation | varchar(255) | — | YES | NULL | utf8mb4_general_ci |
| predicted_replacement_year | int(11) | — | YES | NULL | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |
| lifecycle_rule_version | int(11) | — | NO | 0 | — |
| warning_threshold_percent | int(11) | — | NO | 80 | — |
| frequent_repair_threshold | int(11) | — | NO | 3 | — |
| repair_window_months | int(11) | — | NO | 12 | — |
| repair_count_window | int(11) | — | NO | 0 | — |
| repeated_fault_count_window | int(11) | — | NO | 0 | — |
| repair_cost_window | decimal(12,2) | — | NO | 0.00 | — |
| custody_json | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_3dfde4e8f684e97c1b17 | ordinary | condition_rate_id | BTREE |
| fk_final_4e62a88072d71e54a7d5 | ordinary | status_id | BTREE |
| idx_rrl_life_percent | ordinary | life_percent | BTREE |
| idx_rrl_risk | ordinary | risk_level | BTREE |
| PRIMARY | PK | asset_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_3dfde4e8f684e97c1b17 | condition_rate_id → condition_rate.(condition_rate_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_final_4e62a88072d71e54a7d5 | status_id → status.(status_id) | 0..1 | 0..many | CASCADE / RESTRICT |
| fk_rrl_asset | asset_id → asset.(asset_id) | 1 | 0..1 | RESTRICT / CASCADE |

### report_inspection_assignment

Associates unserviceable reports with inspection assignments.

Module: Inspection / Maintenance

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| report_id | bigint(20) unsigned | FK | NO | NULL (metadata) | — |
| inspection_assignment_id | int(11) | FK, UK | NO | NULL (metadata) | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | id | BTREE |
| report_inspection_assignment_inspection_assignment_id_unique | UNIQUE | inspection_assignment_id | BTREE |
| report_inspection_assignment_report_id_index | ordinary | report_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_dbe0d93f63d8c52ab5f8 | inspection_assignment_id → inspection_assignment.(inspection_assignment_id) | 1 | 0..1 | CASCADE / RESTRICT |
| fk_final_ea0c65df0bd1f71570f3 | report_id → shared_unserviceable_reports.(id) | 1 | 0..many | CASCADE / RESTRICT |

### return_receipts

Preserves return receipt identifiers, document fields and payloads linked to a return or maintenance record.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| asset_return_id | int(10) unsigned | FK, UK | NO | NULL (metadata) | — |
| maintenance_log_id | int(11) | FK, UK | NO | NULL (metadata) | — |
| receipt_number | varchar(40) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| ics_number | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| end_user | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| property_number | varchar(255) | — | YES | NULL | utf8mb4_unicode_ci |
| receipt_date | date | — | NO | NULL (metadata) | — |
| payload | longtext | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_at | timestamp | — | NO | current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | id | BTREE |
| return_receipts_asset_return_id_unique | UNIQUE | asset_return_id | BTREE |
| return_receipts_end_user_index | ordinary | end_user | BTREE |
| return_receipts_ics_number_index | ordinary | ics_number | BTREE |
| return_receipts_maintenance_log_id_unique | UNIQUE | maintenance_log_id | BTREE |
| return_receipts_receipt_date_index | ordinary | receipt_date | BTREE |
| return_receipts_receipt_number_unique | UNIQUE | receipt_number | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_7ee501301a30c03ffee4 | maintenance_log_id → asset_maintenance_log.(maintenance_log_id) | 1 | 0..1 | CASCADE / RESTRICT |
| fk_final_8dc78abde09ee8de1f10 | asset_return_id → asset_return.(asset_return_id) | 1 | 0..1 | CASCADE / RESTRICT |

### return_receipt_sequences

Stores the last issued return receipt number per year.

Module: Accountability / Issuance / Transfer / Return

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| year | int(10) unsigned | PK | NO | NULL (metadata) | — |
| last_number | int(10) unsigned | — | NO | 0 | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | year | BTREE |

No declared foreign keys.

### scanner_api_token

Stores hashed scanner authentication tokens and expiration times.

Module: System / Audit

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| token_hash | char(64) | PK | NO | NULL (metadata) | utf8mb4_general_ci |
| user_id | int(11) | FK | NO | NULL (metadata) | — |
| expires_at | datetime | — | YES | NULL | — |
| created_at | datetime | — | YES | current_timestamp() | — |
| updated_at | datetime | — | YES | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_scanner_api_token_expires | ordinary | expires_at | BTREE |
| idx_scanner_api_token_user | ordinary | user_id | BTREE |
| PRIMARY | PK | token_hash | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_5f6d3f175375d1478836 | user_id → user.(user_id) | 1 | 0..many | CASCADE / CASCADE |

### shared_unserviceable_reports

Stores shared unserviceable-property reports and verification workflow state.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| report_number | varchar(255) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_by | int(11) | FK | NO | NULL (metadata) | — |
| status | varchar(255) | — | NO | 'draft' | utf8mb4_unicode_ci |
| version | int(10) unsigned | — | NO | 1 | — |
| snapshot | longtext | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_at | timestamp | — | YES | NULL | — |
| updated_at | timestamp | — | YES | NULL | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_e381b1070affc50428e4 | ordinary | created_by | BTREE |
| PRIMARY | PK | id | BTREE |
| shared_unserviceable_reports_report_number_unique | UNIQUE | report_number | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_e381b1070affc50428e4 | created_by → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### shared_unserviceable_report_versions

Preserves numbered versions and payloads of shared unserviceable reports.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| report_id | bigint(20) unsigned | FK, UK | NO | NULL (metadata) | — |
| version | int(10) unsigned | UK | NO | NULL (metadata) | — |
| actor_id | int(11) | FK | NO | NULL (metadata) | — |
| action | varchar(255) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| snapshot | longtext | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| created_at | timestamp | — | NO | current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_eb90eecf1ee0ccc8fbe2 | ordinary | actor_id | BTREE |
| PRIMARY | PK | id | BTREE |
| shared_unserviceable_report_versions_report_id_version_unique | UNIQUE | report_id, version | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_b508870e10fe373a4637 | report_id → shared_unserviceable_reports.(id) | 1 | 0..many | CASCADE / RESTRICT |
| fk_final_eb90eecf1ee0ccc8fbe2 | actor_id → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

### status

Defines reusable status labels and descriptions.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| status_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| status_label | varchar(50) | — | YES | NULL | utf8mb4_general_ci |
| description | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | status_id | BTREE |

No declared foreign keys.

### supplier

Stores supplier reference and contact information.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| supplier_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| supplier_name | varchar(255) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| address | text | — | YES | NULL | utf8mb4_general_ci |
| contact_number | varchar(50) | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | supplier_id | BTREE |

No declared foreign keys.

### system_settings

Stores application settings as key-value pairs.

Module: System / Audit

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| setting_key | varchar(100) | PK | NO | NULL (metadata) | utf8mb4_general_ci |
| setting_value | text | — | YES | NULL | utf8mb4_general_ci |
| updated_at | timestamp | — | NO | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | setting_key | BTREE |

No declared foreign keys.

### transaction_type

Defines asset transaction types.

Module: System / Audit

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| transaction_type_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| type_name | varchar(50) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| description | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | transaction_type_id | BTREE |

No declared foreign keys.

### unit_of_measure

Defines units used to describe asset quantities.

Module: Asset Master Data

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| unit_of_measure_id | int(10) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| unit_name | varchar(50) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | unit_of_measure_id | BTREE |
| unit_of_measure_unit_name_unique | UNIQUE | unit_name | BTREE |

No declared foreign keys.

### unserviceable_reports

Stores unserviceable-property report references and snapshots.

Module: Disposal / Unserviceable

Engine: InnoDB; table collation: utf8mb4_unicode_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | NO | NULL (metadata); auto_increment | — |
| report_number | varchar(255) | UK | NO | NULL (metadata) | utf8mb4_unicode_ci |
| form_type | varchar(20) | — | NO | NULL (metadata) | utf8mb4_unicode_ci |
| as_at | date | — | NO | NULL (metadata) | — |
| created_by | int(11) | FK | NO | NULL (metadata) | — |
| snapshot | longtext | — | NO | NULL (metadata) | utf8mb4_bin |
| created_at | timestamp | — | NO | current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_final_dfcedde82004649490bb | ordinary | created_by | BTREE |
| PRIMARY | PK | id | BTREE |
| unserviceable_reports_report_number_unique | UNIQUE | report_number | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_dfcedde82004649490bb | created_by → user.(user_id) | 1 | 0..many | CASCADE / RESTRICT |

CHECK snapshot: json_valid(`snapshot`)

### user

Stores user accounts, role and organizational assignments, and profile information.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| user_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| username | varchar(50) | UK | NO | NULL (metadata) | utf8mb4_general_ci |
| password | varchar(255) | — | NO | NULL (metadata) | utf8mb4_general_ci |
| first_name | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| middle_name | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| last_name | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| position | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| technician_specialization | varchar(20) | — | YES | NULL | utf8mb4_general_ci |
| contact_number | varchar(20) | — | YES | NULL | utf8mb4_general_ci |
| email | varchar(100) | — | YES | NULL | utf8mb4_general_ci |
| user_type_id | int(11) | FK | YES | NULL | — |
| status_id | int(11) | FK | YES | 11 | — |
| office_id | int(11) | FK | YES | NULL | — |
| department_id | int(11) | FK | YES | NULL | — |
| profile_image | text | — | YES | NULL | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| fk_user_department | ordinary | department_id | BTREE |
| fk_user_status | ordinary | status_id | BTREE |
| office_id | ordinary | office_id | BTREE |
| PRIMARY | PK | user_id | BTREE |
| username | UNIQUE | username | BTREE |
| user_type_id | ordinary | user_type_id | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_user_department | department_id → department.(department_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| fk_user_status | status_id → status.(status_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| user_ibfk_1 | user_type_id → user_type.(user_type_id) | 0..1 | 0..many | RESTRICT / RESTRICT |
| user_ibfk_2 | office_id → office.(office_id) | 0..1 | 0..many | RESTRICT / RESTRICT |

### user_feature_permission

Stores feature/page permissions for individual users.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| user_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| page | varchar(80) | PK | NO | NULL (metadata) | utf8mb4_general_ci |
| enabled | tinyint(1) | — | NO | 1 | — |
| updated_at | timestamp | — | NO | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_user_feature_permission_user | ordinary | user_id | BTREE |
| PRIMARY | PK | user_id, page | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_f89f52f91fb7f6d93b9f | user_id → user.(user_id) | 1 | 0..many | CASCADE / CASCADE |

### user_type

Defines user roles.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| user_type_id | int(11) | PK | NO | NULL (metadata); auto_increment | — |
| role | varchar(50) | — | NO | NULL (metadata) | utf8mb4_general_ci |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| PRIMARY | PK | user_type_id | BTREE |

No declared foreign keys.

### user_type_feature_permission

Stores feature/page permissions for user roles.

Module: Organization / Users

Engine: InnoDB; table collation: utf8mb4_general_ci

| Column | Exact type | Key membership | Nullable | Default / extra | Collation / expression / comment |
| --- | --- | --- | --- | --- | --- |
| user_type_id | int(11) | PK, FK | NO | NULL (metadata) | — |
| page | varchar(80) | PK | NO | NULL (metadata) | utf8mb4_general_ci |
| enabled | tinyint(1) | — | NO | 1 | — |
| updated_at | timestamp | — | NO | current_timestamp(); on update current_timestamp() | — |

| Index name | Kind | Columns in order | Type |
| --- | --- | --- | --- |
| idx_user_type_feature_permission_role | ordinary | user_type_id | BTREE |
| PRIMARY | PK | user_type_id, page | BTREE |

| FK name | Child columns → parent columns | Parents per child | Children per parent | UPDATE / DELETE |
| --- | --- | --- | --- | --- |
| fk_final_e1e8051b6b8d4b5f6085 | user_type_id → user_type.(user_type_id) | 1 | 0..many | CASCADE / CASCADE |

## Separate technical migration registry

migrations is an operational Laravel registry, not a business entity: id int(10) unsigned PK AUTO_INCREMENT; migration varchar(255) NOT NULL; batch int(11) NOT NULL. One adopted batch-1 marker: 2026_10_01_000000_pcpe_phase1a_v1. InnoDB, utf8mb4_unicode_ci; no FKs or additional indexes. It adds one table, three columns and one PK to server totals. Never replay the 51 archived migrations.
