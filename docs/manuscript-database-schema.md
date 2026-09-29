# Database Schema and Data Dictionary

Physical Count of Property & Equipment Inventory Management System

Schema verified against the configured local database on September 16, 2026. Database: pcpe_inventory_db. This document describes the implemented physical schema, comprising 47 base tables. Only structural metadata was extracted; no application records are included.

## Manuscript narrative

The system uses a relational database to organize property records and their associated inventory transactions. The asset table serves as the central property register and links to classification, article, location, office, supplier, batch, status, and condition information. Accountability documents and issuance records represent property accountability. Inventory sessions and count records support physical counting, while a separate physical-verification table preserves follow-up decisions and observations. Maintenance, return, inspection, and disposal tables record subsequent property activities. User, role, permission, notification, and audit tables support access control and administrative functions. Lifecycle assessment snapshots retain computed indicators and replacement recommendations.

Primary keys identify individual records. Foreign-key constraints enforce selected relationships. Other workflow references are maintained by application logic and must be distinguished from database-enforced constraints. Composite keys and unique constraints are reported as groups of columns; membership in a composite unique constraint does not make an individual column unique.

## Scope and interpretation

The current schema is the source of truth for table and column names in this document. Earlier SQL backups and migration filenames may describe different database states.

The live lifecycle snapshot table is replacement_rule_latest. Application controllers support this legacy name as well as asset_lifecycle_snapshot; the latter is absent from this captured database.

Retained delivery, supplier, PO/invoice references, and acquisition-related columns describe stored structure. Their presence does not establish an active procurement or delivery-acceptance module.

PK means primary-key column; FK means a database-enforced foreign-key column; UQ means membership in a unique constraint. A dash means none of these constraints applies. Null allowed refers to database nullability, not screen-level validation.

A default shown as NULL / none reflects a null metadata value: either a NULL default or no explicit default. The companion SQL file preserves the server-reported DDL for exact interpretation. Integer display widths such as int(11) are preserved as reported; they are not digit limits.

Field descriptions paraphrase names or use database comments; they do not establish additional validation rules. Physical FK diagrams omit application-only references. Tables without declared FKs may still participate in application workflows.

## Table inventory

| No. | Table | Purpose |
| --- | --- | --- |
| 1 | accountability_document | Stores PAR and ICS document references and the issuing and accountable users. |
| 2 | article | Defines articles under property classifications. |
| 3 | asset | Stores individual property records, identification, value, condition, location, and registration details. |
| 4 | asset_batch | Groups assets with shared descriptive and delivery-reference information. |
| 5 | asset_component | Records components belonging to individual assets. |
| 6 | asset_maintenance_log | Records maintenance requests, repairs, technician details, costs, and downtime. |
| 7 | asset_return | Tracks return approval, inspection linkage, and physical receipt of issued assets. |
| 8 | asset_transfer_logs | Records asset accountability transfers. |
| 9 | audit_trail | Records user actions and their timestamps. |
| 10 | classification | Defines property classifications and standard useful lives. |
| 11 | condition_rate | Defines asset condition ratings. |
| 12 | delivery | Stores retained delivery and supplier references associated with asset batches. |
| 13 | department | Defines organizational departments and their heads. |
| 14 | disposal | Stores finalized asset disposal information. |
| 15 | disposal_case | Tracks disposal recommendations, review, and finalization. |
| 16 | disposal_type | Defines modes of disposal. |
| 17 | fund_source | Defines funding codes and names. |
| 18 | inspection_assignment | Tracks inspection assignment, progress, and clarification details. |
| 19 | inspection_record | Stores inspection observations, verification results, and findings. |
| 20 | inventory_count | Stores scan/count records and discrepancy review information. |
| 21 | inventory_count_session | Defines inventory sessions, schedules, scopes, and responsible personnel. |
| 22 | inventory_helper_invitation | Stores time-limited helper invitations and token hashes. |
| 23 | inventory_helper_scope_member | Associates a helper with an invitation. |
| 24 | inventory_helper_session_scope | Associates an invitation with an inventory scope session and encrypted QR information. |
| 25 | inventory_physical_verification | Preserves physical-verification decisions and observations separately from scan records. |
| 26 | inventory_report_snapshots | Preserves generated physical-count report data, filters, signatories, and count revision for historical retrieval. |
| 27 | inventory_session_clerk | Associates assigned clerks with inventory sessions. |
| 28 | inventory_session_helper | Stores helper devices and participation details for inventory sessions. |
| 29 | inventory_user_session_join | Stores a user-to-session association; the user ID alone is the primary key. |
| 30 | inventory_year_count | Maps an inventory year to its designated count session. |
| 31 | issuance | Records asset issuance, return dates, conditions, and accountability-document linkage. |
| 32 | issuance_form_snapshots | Preserves the stored payload for an accountability document. |
| 33 | location | Defines rooms/buildings and their office associations. |
| 34 | notification | Stores user notifications and read status. |
| 35 | office | Defines offices, department associations, and office heads. |
| 36 | replacement_rule_latest | Stores the latest persisted lifecycle scores, indicators, and replacement recommendations per asset. |
| 37 | scanner_api_token | Stores hashed scanner authentication tokens and expiration times. |
| 38 | status | Defines reusable status labels and descriptions. |
| 39 | supplier | Stores supplier reference and contact information. |
| 40 | system_settings | Stores application settings as key-value pairs. |
| 41 | transaction_type | Defines asset transaction types. |
| 42 | unit_of_measure | Defines units used to describe asset quantities. |
| 43 | unserviceable_reports | Stores unserviceable-property report references and snapshots. |
| 44 | user | Stores user accounts, role and organizational assignments, and profile information. |
| 45 | user_feature_permission | Stores feature/page permissions for individual users. |
| 46 | user_type | Defines user roles. |
| 47 | user_type_feature_permission | Stores feature/page permissions for user roles. |

## Detailed data dictionary

### 1. accountability_document

Stores PAR and ICS document references and the issuing and accountable users.

FK: (issued_by_user_id) references user (user_id).

FK: (issued_to_user_id) references user (user_id).

PRIMARY KEY: (accountability_document_id).

UNIQUE: (reference_type, accountability_reference_number).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| accountability_document_id | int(11) | PK | No | NULL / none; auto_increment | Accountability document id. |
| reference_type | enum('ICS','PAR') | UQ | No | NULL / none | Reference type. |
| accountability_reference_number | varchar(100) | UQ | No | NULL / none | Accountability reference number. |
| issued_to_user_id | int(11) | FK | No | NULL / none | References user.user_id. |
| issued_by_user_id | int(11) | FK | Yes | NULL | References user.user_id. |
| date_issued | datetime | - | No | current_timestamp() | Date issued. |
| remarks | text | - | Yes | NULL | Remarks. |

### 2. article

Defines articles under property classifications.

FK: (classification_id) references classification (classification_id).

PRIMARY KEY: (article_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| article_id | int(10) unsigned | PK | No | NULL / none; auto_increment | Article id. |
| classification_id | int(11) | FK | Yes | NULL | References classification.classification_id. |
| article_name | varchar(255) | - | No | NULL / none | Article name. |
| is_active | tinyint(1) | - | No | 1 | Is active. |
| created_at | datetime | - | No | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 3. asset

Stores individual property records, identification, value, condition, location, and registration details.

FK: (location_id) references location (location_id).

FK: (status_id) references status (status_id).

FK: (office_id) references office (office_id).

FK: (supplier_id) references supplier (supplier_id).

FK: (condition_rate_id) references condition_rate (condition_rate_id).

FK: (article_id) references article (article_id).

FK: (asset_batch_id) references asset_batch (asset_batch_id).

FK: (classification_id) references classification (classification_id).

PRIMARY KEY: (asset_id).

UNIQUE: (property_number).

UNIQUE: (serial_number).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| asset_id | int(11) | PK | No | NULL / none; auto_increment | Asset id. |
| property_number | varchar(100) | UQ | No | NULL / none | Property number. |
| description | text | - | Yes | NULL | Description. |
| date_acquired | date | - | Yes | NULL | Date acquired. |
| asset_value | decimal(15,2) | - | Yes | NULL | Asset value. |
| unit_of_measure | varchar(50) | - | No | 'unit' | Unit of measure. |
| unit_of_measure_id | int(10) unsigned | - | Yes | NULL | Unit of measure id. |
| actual_useful_life | int(11) | - | Yes | NULL | Actual useful life. |
| residual_value | decimal(15,2) | - | Yes | NULL | Residual value. |
| qr_code_string | varchar(255) | - | Yes | NULL | Qr code string. |
| po_number | varchar(100) | - | Yes | NULL | Po number. |
| invoice_number | varchar(100) | - | Yes | NULL | Invoice number. |
| serial_number | varchar(150) | UQ | Yes | NULL | Serial number. |
| last_verified_date | date | - | Yes | NULL | Last verified date. |
| location_id | int(11) | FK | Yes | NULL | References location.location_id. |
| status_id | int(11) | FK | Yes | NULL | References status.status_id. |
| registration_status | varchar(40) | - | Yes | NULL | Registration status. |
| registration_requested_by_user_id | int(10) unsigned | - | Yes | NULL | Registration requested by user id. |
| registration_inspection_assignment_id | int(10) unsigned | - | Yes | NULL | Registration inspection assignment id. |
| registration_submitted_at | datetime | - | Yes | NULL | Registration submitted at. |
| registration_reviewed_at | datetime | - | Yes | NULL | Registration reviewed at. |
| registration_remarks | text | - | Yes | NULL | Registration remarks. |
| registration_correction_note | text | - | Yes | NULL | Registration correction note. |
| office_id | int(11) | FK | Yes | NULL | References office.office_id. |
| classification_id | int(11) | FK | Yes | NULL | References classification.classification_id. |
| article_id | int(10) unsigned | FK | Yes | NULL | References article.article_id. |
| fund_source | varchar(10) | - | Yes | NULL | Fund source. |
| supplier_id | int(11) | FK | Yes | NULL | References supplier.supplier_id. |
| asset_batch_id | int(11) | FK | Yes | NULL | References asset_batch.asset_batch_id. |
| condition_rate_id | int(11) | FK | Yes | NULL | References condition_rate.condition_rate_id. |
| asset_image | varchar(255) | - | Yes | NULL | Asset image. |

### 4. asset_batch

Groups assets with shared descriptive and delivery-reference information.

FK: (article_id) references article (article_id).

FK: (classification_id) references classification (classification_id).

FK: (delivery_id) references delivery (delivery_id).

PRIMARY KEY: (asset_batch_id).

UNIQUE: (batch_code).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| asset_batch_id | int(11) | PK | No | NULL / none; auto_increment | Asset batch id. |
| delivery_id | int(11) | FK | No | NULL / none | References delivery.delivery_id. |
| batch_code | varchar(100) | UQ | Yes | NULL | Batch code. |
| description | text | - | Yes | NULL | Description. |
| classification_id | int(11) | FK | Yes | NULL | References classification.classification_id. |
| article_id | int(10) unsigned | FK | Yes | NULL | References article.article_id. |
| fund_source | varchar(10) | - | Yes | NULL | Fund source. |
| has_serial_number | tinyint(1) | - | No | 0 | Has serial number. |
| quantity_received | int(11) | - | No | NULL / none | Quantity received. |
| asset_value | decimal(15,2) | - | Yes | NULL | Asset value. |
| unit_of_measure | varchar(50) | - | No | 'unit' | Unit of measure. |
| unit_of_measure_id | int(10) unsigned | - | Yes | NULL | Unit of measure id. |
| created_at | datetime | - | No | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |
| asset_image | varchar(255) | - | Yes | NULL | Asset image. |

### 5. asset_component

Records components belonging to individual assets.

FK: (asset_id) references asset (asset_id).

PRIMARY KEY: (asset_component_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| asset_component_id | bigint(20) unsigned | PK | No | NULL / none; auto_increment | Asset component id. |
| asset_id | int(11) | FK | No | NULL / none | References asset.asset_id. |
| component_name | varchar(150) | - | No | NULL / none | Component name. |
| description | text | - | Yes | NULL | Description. |
| serial_number | varchar(150) | - | Yes | NULL | Serial number. |
| component_image | varchar(255) | - | Yes | NULL | Component image. |
| quantity | int(10) unsigned | - | No | 1 | Quantity. |
| created_at | timestamp | - | Yes | NULL | Created at. |
| updated_at | timestamp | - | Yes | NULL | Updated at. |

### 6. asset_maintenance_log

Records maintenance requests, repairs, technician details, costs, and downtime.

FK: (asset_id) references asset (asset_id).

FK: (requested_by_user_id) references user (user_id).

FK: (technician_user_id) references user (user_id).

PRIMARY KEY: (maintenance_log_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| maintenance_log_id | int(11) | PK | No | NULL / none; auto_increment | Maintenance log id. |
| asset_id | int(11) | FK | No | NULL / none | References asset.asset_id. |
| maintenance_date | date | - | No | NULL / none | Maintenance date. |
| downtime_started_at | datetime | - | Yes | NULL | Downtime started at. |
| resolved_at | datetime | - | Yes | NULL | Resolved at. |
| maintenance_type | varchar(80) | - | Yes | NULL | Maintenance type. |
| maintenance_status | varchar(30) | - | No | 'reported' | Maintenance status. |
| fault_type | varchar(120) | - | Yes | NULL | Fault type. |
| technician_user_id | int(11) | FK | Yes | NULL | References user.user_id. |
| technician_name | varchar(150) | - | Yes | NULL | Technician name. |
| technician_contact | varchar(50) | - | Yes | NULL | Technician contact. |
| repair_cost | decimal(12,2) | - | Yes | NULL | Repair cost. |
| downtime_hours | decimal(10,2) | - | Yes | NULL | Downtime hours. |
| remarks | text | - | Yes | NULL | Remarks. |
| requested_by_user_id | int(11) | FK | Yes | NULL | References user.user_id. |
| work_done | text | - | Yes | NULL | Work done. |
| follow_up_maintenance_date | date | - | Yes | NULL | Follow up maintenance date. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |
| resulting_condition_rate_id | int(11) | - | Yes | NULL | Resulting condition rate id. |
| completed_by_user_id | int(11) | - | Yes | NULL | Completed by user id. |
| completed_at | timestamp | - | Yes | NULL | Completed at. |

### 7. asset_return

Tracks return approval, inspection linkage, and physical receipt of issued assets.

UNIQUE: (inspection_assignment_id).

UNIQUE: (maintenance_log_id).

PRIMARY KEY: (asset_return_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| asset_return_id | int(10) unsigned | PK | No | NULL / none; auto_increment | Asset return id. |
| maintenance_log_id | int(10) unsigned | UQ | No | NULL / none | Maintenance log id. |
| asset_id | int(10) unsigned | - | No | NULL / none | Asset id. |
| issuance_id | int(10) unsigned | - | No | NULL / none | Issuance id. |
| accountability_document_id | int(10) unsigned | - | Yes | NULL | Accountability document id. |
| status | varchar(40) | - | No | 'approved' | Status. |
| approved_by_user_id | int(10) unsigned | - | Yes | NULL | Approved by user id. |
| approved_at | datetime | - | Yes | NULL | Approved at. |
| received_by_user_id | int(10) unsigned | - | Yes | NULL | Received by user id. |
| received_at | datetime | - | Yes | NULL | Received at. |
| received_location | varchar(255) | - | Yes | NULL | Received location. |
| receipt_notes | text | - | Yes | NULL | Receipt notes. |
| inspection_assignment_id | int(10) unsigned | UQ | Yes | NULL | Inspection assignment id. |
| created_at | timestamp | - | Yes | NULL | Created at. |
| updated_at | timestamp | - | Yes | NULL | Updated at. |

### 8. asset_transfer_logs

Records asset accountability transfers.

FK: (asset_id) references asset (asset_id).

PRIMARY KEY: (asset_transfer_logs_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| asset_transfer_logs_id | int(11) | PK | No | NULL / none; auto_increment | Asset transfer logs id. |
| transfer_date | datetime | - | Yes | current_timestamp() | Transfer date. |
| remarks | text | - | Yes | NULL | Remarks. |
| asset_id | int(11) | FK | Yes | NULL | References asset.asset_id. |
| transfer_from | int(11) | - | Yes | NULL | Transfer from. |
| transfer_to | int(11) | - | Yes | NULL | Transfer to. |
| approved_by | int(11) | - | Yes | NULL | Approved by. |

### 9. audit_trail

Records user actions and their timestamps.

FK: (user_id) references user (user_id).

PRIMARY KEY: (audit_trail_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| audit_trail_id | int(11) | PK | No | NULL / none; auto_increment | Audit trail id. |
| action | varchar(255) | - | Yes | NULL | Action. |
| timestamp | datetime | - | Yes | current_timestamp() | Timestamp. |
| user_id | int(11) | FK | Yes | NULL | References user.user_id. |
| details | longtext | - | Yes | NULL | Details. |

### 10. classification

Defines property classifications and standard useful lives.

PRIMARY KEY: (classification_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| classification_id | int(11) | PK | No | NULL / none; auto_increment | Classification id. |
| classification_name | varchar(100) | - | Yes | NULL | Classification name. |
| classification_code | varchar(50) | - | Yes | NULL | Classification code. |
| standard_useful_life_years | int(11) | - | Yes | NULL | Standard useful life years. |

### 11. condition_rate

Defines asset condition ratings.

PRIMARY KEY: (condition_rate_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| condition_rate_id | int(11) | PK | No | NULL / none; auto_increment | Condition rate id. |
| condition_label | varchar(50) | - | No | NULL / none | Condition label. |
| description | text | - | Yes | NULL | Description. |

### 12. delivery

Stores retained delivery and supplier references associated with asset batches.

FK: (supplier_id) references supplier (supplier_id).

PRIMARY KEY: (delivery_id).

UNIQUE: (delivery_code).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| delivery_id | int(11) | PK | No | NULL / none; auto_increment | Delivery id. |
| delivery_code | varchar(100) | UQ | Yes | NULL | Delivery code. |
| supplier_id | int(11) | FK | Yes | NULL | References supplier.supplier_id. |
| po_number | varchar(100) | - | Yes | NULL | Po number. |
| invoice_number | varchar(100) | - | Yes | NULL | Invoice number. |
| date_received | date | - | Yes | NULL | Date received. |
| created_at | datetime | - | No | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 13. department

Defines organizational departments and their heads.

FK: (department_head) references user (user_id).

PRIMARY KEY: (department_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| department_id | int(11) | PK | No | NULL / none; auto_increment | Department id. |
| department_name | varchar(100) | - | No | NULL / none | Department name. |
| department_head | int(11) | FK | Yes | NULL | References user.user_id. |

### 14. disposal

Stores finalized asset disposal information.

PRIMARY KEY: (disposal_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| disposal_id | int(11) | PK | No | NULL / none; auto_increment | Disposal id. |
| date_disposed | date | - | Yes | NULL | Date disposed. |
| iirup_number | varchar(100) | - | Yes | NULL | Iirup number. |
| appraised_value | decimal(15,2) | - | Yes | NULL | Appraised value. |
| or_number | varchar(100) | - | Yes | NULL | Or number. |
| asset_id | int(11) | - | Yes | NULL | Asset id. |
| disposal_type_id | int(11) | - | Yes | NULL | Disposal type id. |
| inventory_count_id | int(11) | - | Yes | NULL | Inventory count id. |
| finalized_by_user_id | int(11) | - | Yes | NULL | Finalized by user id. |
| reference_number | varchar(150) | - | Yes | NULL | Reference number. |
| remarks | text | - | Yes | NULL | Remarks. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 15. disposal_case

Tracks disposal recommendations, review, and finalization.

PRIMARY KEY: (disposal_case_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| disposal_case_id | int(11) | PK | No | NULL / none; auto_increment | Disposal case id. |
| asset_id | int(11) | - | No | NULL / none | Asset id. |
| source | varchar(60) | - | No | 'manual' | Source. |
| source_reference_id | int(11) | - | Yes | NULL | Source reference id. |
| recommended_by_user_id | int(11) | - | Yes | NULL | Recommended by user id. |
| reviewed_by_user_id | int(11) | - | Yes | NULL | Reviewed by user id. |
| finalized_by_user_id | int(11) | - | Yes | NULL | Finalized by user id. |
| reason | text | - | Yes | NULL | Reason. |
| inspector_findings | text | - | Yes | NULL | Inspector findings. |
| validation_remarks | text | - | Yes | NULL | Validation remarks. |
| status | varchar(40) | - | No | 'inspector_reviewed' | Status. |
| date_disposed | date | - | Yes | NULL | Date disposed. |
| mode_of_disposal | varchar(100) | - | Yes | NULL | Mode of disposal. |
| reference_number | varchar(150) | - | Yes | NULL | Reference number. |
| final_remarks | text | - | Yes | NULL | Final remarks. |
| disposal_id | int(11) | - | Yes | NULL | Disposal id. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 16. disposal_type

Defines modes of disposal.

PRIMARY KEY: (disposal_type_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| disposal_type_id | int(11) | PK | No | NULL / none; auto_increment | Disposal type id. |
| mode_of_disposal | varchar(100) | - | No | NULL / none | Mode of disposal. |

### 17. fund_source

Defines funding codes and names.

UNIQUE: (fund_code).

PRIMARY KEY: (fund_source_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| fund_source_id | int(10) unsigned | PK | No | NULL / none; auto_increment | Fund source id. |
| fund_code | varchar(10) | UQ | No | NULL / none | Fund code. |
| fund_name | varchar(100) | - | Yes | NULL | Fund name. |
| created_at | timestamp | - | Yes | NULL | Created at. |
| updated_at | timestamp | - | Yes | NULL | Updated at. |

### 18. inspection_assignment

Tracks inspection assignment, progress, and clarification details.

PRIMARY KEY: (inspection_assignment_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inspection_assignment_id | int(11) | PK | No | NULL / none; auto_increment | Inspection assignment id. |
| inventory_count_id | int(10) unsigned | - | Yes | NULL | Inventory count id. |
| delivery_id | int(10) unsigned | - | Yes | NULL | Delivery id. |
| supplier_id | int(10) unsigned | - | Yes | NULL | Supplier id. |
| po_number | varchar(100) | - | Yes | NULL | Po number. |
| inspection_scope | varchar(30) | - | No | 'Asset' | Inspection scope. |
| asset_id | int(11) | - | No | NULL / none | Asset id. |
| assigned_to_user_id | int(11) | - | No | NULL / none | Assigned to user id. |
| assigned_by_user_id | int(11) | - | Yes | NULL | Assigned by user id. |
| assigned_date | datetime | - | Yes | current_timestamp() | Assigned date. |
| reason_for_inspection | varchar(255) | - | Yes | NULL | Reason for inspection. |
| priority | varchar(30) | - | Yes | 'Normal' | Priority. |
| status | varchar(30) | - | Yes | 'Assigned' | Status. |
| clarification_reason | text | - | Yes | NULL | Clarification reason. |
| clarification_requested_by_user_id | int(10) unsigned | - | Yes | NULL | Clarification requested by user id. |
| clarification_requested_at | datetime | - | Yes | NULL | Clarification requested at. |
| started_at | datetime | - | Yes | NULL | Started at. |
| completed_at | datetime | - | Yes | NULL | Completed at. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 19. inspection_record

Stores inspection observations, verification results, and findings.

PRIMARY KEY: (inspection_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inspection_id | int(11) | PK | No | NULL / none; auto_increment | Inspection id. |
| asset_id | int(11) | - | No | NULL / none | Asset id. |
| inspector_user_id | int(11) | - | No | NULL / none | Inspector user id. |
| inspection_assignment_id | int(11) | - | Yes | NULL | Inspection assignment id. |
| inspection_date | date | - | No | NULL / none | Inspection date. |
| observed_location | varchar(255) | - | Yes | NULL | Observed location. |
| observed_condition_rate_id | int(11) | - | Yes | NULL | Observed condition rate id. |
| identity_verified | tinyint(1) | - | Yes | 0 | Identity verified. |
| location_verified | tinyint(1) | - | Yes | 0 | Location verified. |
| condition_verified | tinyint(1) | - | Yes | 0 | Condition verified. |
| findings | text | - | No | NULL / none | Findings. |
| remarks | text | - | Yes | NULL | Remarks. |
| inspection_status | varchar(30) | - | Yes | 'Completed' | Inspection status. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 20. inventory_count

Stores scan/count records and discrepancy review information.

FK: (asset_id) references asset (asset_id).

FK: (observed_condition_rate_id) references condition_rate (condition_rate_id).

FK: (scanned_location_id) references location (location_id).

FK: (inventory_count_session_id) references inventory_count_session (inventory_count_session_id).

FK: (scanned_by_user_id) references user (user_id).

PRIMARY KEY: (inventory_count_id).

UNIQUE: (inventory_count_session_id, asset_id).

UNIQUE: (inventory_count_session_id, asset_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inventory_count_id | int(11) | PK | No | NULL / none; auto_increment | Inventory count id. |
| inventory_count_session_id | int(11) | FK, UQ | No | NULL / none | References inventory_count_session.inventory_count_session_id. |
| asset_id | int(11) | FK, UQ | Yes | NULL | References asset.asset_id. |
| scanned_location_id | int(11) | FK | Yes | NULL | References location.location_id. |
| observed_condition_rate_id | int(11) | FK | Yes | NULL | References condition_rate.condition_rate_id. |
| scan_datetime | datetime | - | Yes | NULL | Scan datetime. |
| remarks | text | - | Yes | NULL | Remarks. |
| scanned_by_user_id | int(11) | FK | Yes | NULL | References user.user_id. |
| inventory_session_helper_id | int(11) | - | Yes | NULL | Inventory session helper id. |
| qr_code_string | varchar(255) | - | Yes | NULL | Qr code string. |
| scanned_at | datetime | - | Yes | NULL | Scanned at. |
| is_duplicate | tinyint(1) | - | Yes | 0 | Is duplicate. |
| is_location_match | tinyint(1) | - | Yes | 1 | Is location match. |
| is_condition_match | tinyint(1) | - | Yes | 1 | Is condition match. |
| discrepancy_status | varchar(40) | - | Yes | 'pending' | Discrepancy status. |
| condition_verification_status | varchar(40) | - | Yes | 'pending' | Condition verification status. |
| disposal_verification_status | varchar(40) | - | Yes | 'pending' | Disposal verification status. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |
| scanned_location_text | varchar(255) | - | Yes | NULL | Scanned location text. |
| discrepancy_verified_by_user_id | int(11) | - | Yes | NULL | Discrepancy verified by user id. |
| condition_verified_by_user_id | int(11) | - | Yes | NULL | Condition verified by user id. |
| discrepancy_remarks | text | - | Yes | NULL | Discrepancy remarks. |
| condition_verification_remarks | text | - | Yes | NULL | Condition verification remarks. |
| disposal_verification_remarks | text | - | Yes | NULL | Disposal verification remarks. |
| disposal_verified_by_user_id | int(11) | - | Yes | NULL | Disposal verified by user id. |

### 21. inventory_count_session

Defines inventory sessions, schedules, scopes, and responsible personnel.

PRIMARY KEY: (inventory_count_session_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inventory_count_session_id | int(11) | PK | No | NULL / none; auto_increment | Inventory count session id. |
| inventory_year | int(11) | - | Yes | NULL | Inventory year. |
| start_date | datetime | - | Yes | NULL | Start date. |
| end_date | datetime | - | Yes | NULL | End date. |
| remarks | text | - | Yes | NULL | Remarks. |
| status_id | int(11) | - | Yes | NULL | Status id. |
| started_by_user_id | int(11) | - | Yes | NULL | Started by user id. |
| session_name | varchar(150) | - | No | 'Inventory Session' | Session name. |
| scope_type | varchar(50) | - | Yes | 'office' | Scope type. |
| scope_id | int(11) | - | Yes | NULL | Scope id. |
| scope_value | varchar(150) | - | Yes | '' | Scope value. |
| created_by_user_id | int(11) | - | No | 0 | Created by user id. |
| assigned_clerk_user_id | int(11) | - | Yes | NULL | Assigned clerk user id. |
| assigned_inspector_user_id | int(11) | - | Yes | NULL | Assigned inspector user id. |
| started_at | datetime | - | Yes | NULL | Started at. |
| ended_at | datetime | - | Yes | NULL | Ended at. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |
| scope_meta | text | - | Yes | NULL | Scope meta. |
| scheduled_start_date | date | - | Yes | NULL | Scheduled start date. |
| scheduled_end_date | date | - | Yes | NULL | Scheduled end date. |
| parent_inventory_session_id | bigint(20) unsigned | - | Yes | NULL | Parent inventory session id. |
| revision_number | int(10) unsigned | - | No | 1 | Revision number. |
| reopened_at | timestamp | - | Yes | NULL | Reopened at. |

### 22. inventory_helper_invitation

Stores time-limited helper invitations and token hashes.

UNIQUE: (inventory_session_helper_id).

UNIQUE: (token_hash).

PRIMARY KEY: (id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | No | NULL / none; auto_increment | Id. |
| inventory_count_session_id | int(10) unsigned | - | No | NULL / none | Inventory count session id. |
| office_id | int(10) unsigned | - | No | NULL / none | Office id. |
| helper_name | varchar(120) | - | No | NULL / none | Helper name. |
| token_hash | varchar(64) | UQ | No | NULL / none | Token hash. |
| created_by_user_id | int(10) unsigned | - | No | NULL / none | Created by user id. |
| inventory_session_helper_id | int(10) unsigned | UQ | Yes | NULL | Inventory session helper id. |
| expires_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Expires at. |
| revoked_at | timestamp | - | Yes | NULL | Revoked at. |
| created_at | timestamp | - | Yes | NULL | Created at. |
| updated_at | timestamp | - | Yes | NULL | Updated at. |

### 23. inventory_helper_scope_member

Associates a helper with an invitation.

PRIMARY KEY: (inventory_session_helper_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inventory_session_helper_id | int(10) unsigned | PK | No | NULL / none | Inventory session helper id. |
| invitation_id | bigint(20) unsigned | - | No | NULL / none | Invitation id. |

### 24. inventory_helper_session_scope

Associates an invitation with an inventory scope session and encrypted QR information.

PRIMARY KEY: (invitation_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| invitation_id | bigint(20) unsigned | PK | No | NULL / none | Invitation id. |
| scope_session_id | int(10) unsigned | - | No | NULL / none | Scope session id. |
| encrypted_qr | text | - | No | NULL / none | Encrypted qr. |

### 25. inventory_physical_verification

Preserves physical-verification decisions and observations separately from scan records.

PRIMARY KEY: (verification_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| verification_id | bigint(20) unsigned | PK | No | NULL / none; auto_increment | Verification id. |
| inventory_count_session_id | int(11) | - | No | NULL / none | Inventory count session id. |
| asset_id | int(11) | - | No | NULL / none | Asset id. |
| result | varchar(20) | - | No | NULL / none | Result. |
| observed_condition_rate_id | int(11) | - | Yes | NULL | Observed condition rate id. |
| observed_location | varchar(255) | - | Yes | NULL | Observed location. |
| accountability_findings | text | - | Yes | NULL | Accountability findings. |
| remarks | text | - | No | NULL / none | Remarks. |
| recorded_by_user_id | int(11) | - | No | NULL / none | Recorded by user id. |
| recorded_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Recorded at. |

### 26. inventory_report_snapshots

Preserves generated physical-count report data, filters, signatories, and count revision for historical retrieval.

PRIMARY KEY: (id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | No | NULL / none; auto_increment | Id. |
| inventory_count_session_id | int(11) | - | No | NULL / none | Inventory count session id. |
| revision_number | int(10) unsigned | - | No | NULL / none | Revision number. |
| report_type | varchar(40) | - | No | NULL / none | Report type. |
| created_by_user_id | int(11) | - | No | NULL / none | Created by user id. |
| created_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Created at. |
| payload | longtext | - | No | NULL / none | Payload. |

### 27. inventory_session_clerk

Associates assigned clerks with inventory sessions.

PRIMARY KEY: (inventory_count_session_id, user_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inventory_count_session_id | int(11) | PK | No | NULL / none | Inventory count session id. |
| user_id | int(11) | PK | No | NULL / none | User id. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 28. inventory_session_helper

Stores helper devices and participation details for inventory sessions.

PRIMARY KEY: (inventory_session_helper_id).

UNIQUE: (inventory_count_session_id, device_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inventory_session_helper_id | int(11) | PK | No | NULL / none; auto_increment | Inventory session helper id. |
| inventory_count_session_id | int(11) | UQ | No | NULL / none | Inventory count session id. |
| helper_name | varchar(120) | - | No | NULL / none | Helper name. |
| device_id | varchar(191) | UQ | No | NULL / none | Device id. |
| token_hash | char(64) | - | No | NULL / none | Token hash. |
| last_seen_at | datetime | - | Yes | NULL | Last seen at. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 29. inventory_user_session_join

Stores a user-to-session association; the user ID alone is the primary key.

PRIMARY KEY: (user_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| user_id | int(10) unsigned | PK | No | NULL / none | User id. |
| inventory_count_session_id | int(10) unsigned | - | No | NULL / none | Inventory count session id. |
| created_at | timestamp | - | Yes | NULL | Created at. |
| updated_at | timestamp | - | Yes | NULL | Updated at. |

### 30. inventory_year_count

Maps an inventory year to its designated count session.

UNIQUE: (inventory_count_session_id).

PRIMARY KEY: (inventory_year).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| inventory_year | int(10) unsigned | PK | No | NULL / none | Inventory year. |
| inventory_count_session_id | int(10) unsigned | UQ | Yes | NULL | Inventory count session id. |

### 31. issuance

Records asset issuance, return dates, conditions, and accountability-document linkage.

FK: (accountability_document_id) references accountability_document (accountability_document_id).

FK: (issued_condition_rate_id) references condition_rate (condition_rate_id).

FK: (returned_condition_rate_id) references condition_rate (condition_rate_id).

FK: (status_id) references status (status_id).

FK: (transaction_type_id) references transaction_type (transaction_type_id).

FK: (asset_id) references asset (asset_id).

PRIMARY KEY: (issuance_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| issuance_id | int(11) | PK | No | NULL / none; auto_increment | Issuance id. |
| accountability_document_id | int(11) | FK | Yes | NULL | References accountability_document.accountability_document_id. |
| date_issued | datetime | - | Yes | current_timestamp() | Date issued. |
| date_returned | date | - | Yes | NULL | Date returned. |
| remarks | text | - | Yes | NULL | Remarks. |
| transaction_type_id | int(11) | FK | Yes | NULL | References transaction_type.transaction_type_id. |
| issued_condition_rate_id | int(11) | FK | Yes | NULL | References condition_rate.condition_rate_id. |
| returned_condition_rate_id | int(11) | FK | Yes | NULL | References condition_rate.condition_rate_id. |
| asset_id | int(11) | FK | Yes | NULL | References asset.asset_id. |
| status_id | int(11) | FK | No | 4 | References status.status_id. |
| return_request_status | varchar(20) | - | No | 'none' | Return request status. |
| return_request_remarks | text | - | Yes | NULL | Return request remarks. |
| return_requested_by_user_id | int(11) | - | Yes | NULL | Return requested by user id. |
| return_requested_at | datetime | - | Yes | NULL | Return requested at. |
| inspected_by_user_id | int(11) | - | Yes | NULL | Inspected by user id. |
| inspected_at | datetime | - | Yes | NULL | Inspected at. |
| inspection_remarks | text | - | Yes | NULL | Inspection remarks. |

### 32. issuance_form_snapshots

Preserves the stored payload for an accountability document.

PRIMARY KEY: (accountability_document_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| accountability_document_id | bigint(20) unsigned | PK | No | NULL / none | Accountability document id. |
| payload | longtext | - | No | NULL / none | Payload. |
| created_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Created at. |

### 33. location

Defines rooms/buildings and their office associations.

FK: (office_id) references office (office_id).

PRIMARY KEY: (location_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| location_id | int(11) | PK | No | NULL / none; auto_increment | Location id. |
| location_name | varchar(100) | - | Yes | NULL | Location name. |
| room_name | varchar(100) | - | Yes | NULL | Room name. |
| building | varchar(100) | - | Yes | NULL | Building. |
| office_id | int(11) | FK | Yes | NULL | References office.office_id. |

### 34. notification

Stores user notifications and read status.

FK: (user_id) references user (user_id).

PRIMARY KEY: (notification_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| notification_id | int(11) | PK | No | NULL / none; auto_increment | Notification id. |
| user_id | int(11) | FK | No | NULL / none | References user.user_id. |
| title | varchar(100) | - | No | NULL / none | Title. |
| message | text | - | No | NULL / none | Message. |
| is_read | tinyint(1) | - | Yes | 0 | Is read. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 35. office

Defines offices, department associations, and office heads.

FK: (department_id) references department (department_id).

FK: (head_of_office) references user (user_id).

PRIMARY KEY: (office_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| office_id | int(11) | PK | No | NULL / none; auto_increment | Office id. |
| office_name | varchar(100) | - | No | NULL / none | Office name. |
| head_of_office | int(11) | FK | Yes | NULL | References user.user_id. |
| department_id | int(11) | FK | Yes | NULL | References department.department_id. |

### 36. replacement_rule_latest

Stores the latest persisted lifecycle scores, indicators, and replacement recommendations per asset.

FK: (asset_id) references asset (asset_id).

PRIMARY KEY: (asset_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| asset_id | int(11) | PK, FK | No | NULL / none | References asset.asset_id. |
| property_number | varchar(100) | - | Yes | NULL | Property number. |
| asset_name | varchar(255) | - | Yes | NULL | Asset name. |
| useful_life_years | int(11) | - | No | NULL / none | Useful life years. |
| age_years | int(11) | - | No | NULL / none | Age years. |
| life_percent | int(11) | - | No | NULL / none | Life percent. |
| risk_score | int(11) | - | Yes | NULL | Risk score. |
| age_score | int(11) | - | Yes | NULL | Age score. |
| condition_score | int(11) | - | Yes | NULL | Condition score. |
| maintenance_score | int(11) | - | Yes | NULL | Maintenance score. |
| downtime_score | int(11) | - | Yes | NULL | Downtime score. |
| maintenance_count_12m | int(11) | - | Yes | NULL | Maintenance count 12m. |
| repeated_fault_count_12m | int(11) | - | Yes | NULL | Repeated fault count 12m. |
| repair_cost_12m | decimal(12,2) | - | Yes | NULL | Repair cost 12m. |
| downtime_hours_12m | decimal(10,2) | - | Yes | NULL | Downtime hours 12m. |
| last_physical_count_date | date | - | Yes | NULL | Last physical count date. |
| missing_in_physical_count | tinyint(1) | - | No | 0 | Missing in physical count. |
| location_mismatch_flag | tinyint(1) | - | No | 0 | Location mismatch flag. |
| condition_mismatch_flag | tinyint(1) | - | No | 0 | Condition mismatch flag. |
| status_inconsistent_flag | tinyint(1) | - | No | 0 | Status inconsistent flag. |
| maintenance_overdue_flag | tinyint(1) | - | No | 0 | Maintenance overdue flag. |
| triggered_rules_json | text | - | Yes | NULL | Triggered rules json. |
| alert_tags_json | text | - | Yes | NULL | Alert tags json. |
| condition_rate_id | int(11) | - | Yes | NULL | Condition rate id. |
| status_id | int(11) | - | Yes | NULL | Status id. |
| risk_level | varchar(40) | - | No | NULL / none | Risk level. |
| recommendation | varchar(255) | - | Yes | NULL | Recommendation. |
| predicted_replacement_year | int(11) | - | Yes | NULL | Predicted replacement year. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 37. scanner_api_token

Stores hashed scanner authentication tokens and expiration times.

PRIMARY KEY: (token_hash).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| token_hash | char(64) | PK | No | NULL / none | Token hash. |
| user_id | int(11) | - | No | NULL / none | User id. |
| expires_at | datetime | - | Yes | NULL | Expires at. |
| created_at | datetime | - | Yes | current_timestamp() | Created at. |
| updated_at | datetime | - | Yes | current_timestamp(); on update current_timestamp() | Updated at. |

### 38. status

Defines reusable status labels and descriptions.

PRIMARY KEY: (status_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| status_id | int(11) | PK | No | NULL / none; auto_increment | Status id. |
| status_label | varchar(50) | - | Yes | NULL | Status label. |
| description | text | - | Yes | NULL | Description. |

### 39. supplier

Stores supplier reference and contact information.

PRIMARY KEY: (supplier_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| supplier_id | int(11) | PK | No | NULL / none; auto_increment | Supplier id. |
| supplier_name | varchar(255) | - | No | NULL / none | Supplier name. |
| address | text | - | Yes | NULL | Address. |
| contact_number | varchar(50) | - | Yes | NULL | Contact number. |

### 40. system_settings

Stores application settings as key-value pairs.

PRIMARY KEY: (setting_key).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| setting_key | varchar(100) | PK | No | NULL / none | Setting key. |
| setting_value | text | - | Yes | NULL | Setting value. |
| updated_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Updated at. |

### 41. transaction_type

Defines asset transaction types.

PRIMARY KEY: (transaction_type_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| transaction_type_id | int(11) | PK | No | NULL / none; auto_increment | Transaction type id. |
| type_name | varchar(50) | - | No | NULL / none | Type name. |
| description | text | - | Yes | NULL | Description. |

### 42. unit_of_measure

Defines units used to describe asset quantities.

PRIMARY KEY: (unit_of_measure_id).

UNIQUE: (unit_name).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| unit_of_measure_id | int(10) unsigned | PK | No | NULL / none; auto_increment | Unit of measure id. |
| unit_name | varchar(50) | UQ | No | NULL / none | Unit name. |

### 43. unserviceable_reports

Stores unserviceable-property report references and snapshots.

PRIMARY KEY: (id).

UNIQUE: (report_number).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| id | bigint(20) unsigned | PK | No | NULL / none; auto_increment | Id. |
| report_number | varchar(255) | UQ | No | NULL / none | Report number. |
| form_type | varchar(20) | - | No | NULL / none | Form type. |
| as_at | date | - | No | NULL / none | As at. |
| created_by | bigint(20) unsigned | - | No | NULL / none | Created by. |
| snapshot | longtext | - | No | NULL / none | Snapshot. |
| created_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Created at. |

### 44. user

Stores user accounts, role and organizational assignments, and profile information.

FK: (department_id) references department (department_id).

FK: (status_id) references status (status_id).

PRIMARY KEY: (user_id).

UNIQUE: (username).

FK: (user_type_id) references user_type (user_type_id).

FK: (office_id) references office (office_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| user_id | int(11) | PK | No | NULL / none; auto_increment | User id. |
| username | varchar(50) | UQ | No | NULL / none | Username. |
| password | varchar(255) | - | No | NULL / none | Password. |
| first_name | varchar(100) | - | Yes | NULL | First name. |
| middle_name | varchar(100) | - | Yes | NULL | Middle name. |
| last_name | varchar(100) | - | Yes | NULL | Last name. |
| position | varchar(100) | - | Yes | NULL | Position. |
| technician_specialization | varchar(20) | - | Yes | NULL | Technician specialization. |
| contact_number | varchar(20) | - | Yes | NULL | Contact number. |
| email | varchar(100) | - | Yes | NULL | Email. |
| user_type_id | int(11) | FK | Yes | NULL | References user_type.user_type_id. |
| status_id | int(11) | FK | Yes | 11 | References status.status_id. |
| office_id | int(11) | FK | Yes | NULL | References office.office_id. |
| department_id | int(11) | FK | Yes | NULL | References department.department_id. |
| profile_image | text | - | Yes | NULL | Profile image. |

### 45. user_feature_permission

Stores feature/page permissions for individual users.

PRIMARY KEY: (user_id, page).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| user_id | int(11) | PK | No | NULL / none | User id. |
| page | varchar(80) | PK | No | NULL / none | Page. |
| enabled | tinyint(1) | - | No | 1 | Enabled. |
| updated_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Updated at. |

### 46. user_type

Defines user roles.

PRIMARY KEY: (user_type_id).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| user_type_id | int(11) | PK | No | NULL / none; auto_increment | User type id. |
| role | varchar(50) | - | No | NULL / none | Role. |

### 47. user_type_feature_permission

Stores feature/page permissions for user roles.

PRIMARY KEY: (user_type_id, page).

| Field | Data type | Key | Null allowed | Default / extra | Description |
| --- | --- | --- | --- | --- | --- |
| user_type_id | int(11) | PK | No | NULL / none | User type id. |
| page | varchar(80) | PK | No | NULL / none | Page. |
| enabled | tinyint(1) | - | No | 1 | Enabled. |
| updated_at | timestamp | - | No | current_timestamp(); on update current_timestamp() | Updated at. |

## Database-enforced relationships

Each row below is a declared foreign-key relationship. A non-nullable foreign key requires one referenced parent; a nullable foreign key permits zero or one. A parent can have zero or many children unless the child reference is individually unique or is its entire primary key, in which case it can have at most one. Composite constraints must be interpreted as complete column groups.

| Child table | Child column(s) | Parent table | Parent column(s) |
| --- | --- | --- | --- |
| accountability_document | issued_by_user_id | user | user_id |
| accountability_document | issued_to_user_id | user | user_id |
| article | classification_id | classification | classification_id |
| asset | location_id | location | location_id |
| asset | status_id | status | status_id |
| asset | office_id | office | office_id |
| asset | supplier_id | supplier | supplier_id |
| asset | condition_rate_id | condition_rate | condition_rate_id |
| asset | article_id | article | article_id |
| asset | asset_batch_id | asset_batch | asset_batch_id |
| asset | classification_id | classification | classification_id |
| asset_batch | article_id | article | article_id |
| asset_batch | classification_id | classification | classification_id |
| asset_batch | delivery_id | delivery | delivery_id |
| asset_component | asset_id | asset | asset_id |
| asset_maintenance_log | asset_id | asset | asset_id |
| asset_maintenance_log | requested_by_user_id | user | user_id |
| asset_maintenance_log | technician_user_id | user | user_id |
| asset_transfer_logs | asset_id | asset | asset_id |
| audit_trail | user_id | user | user_id |
| delivery | supplier_id | supplier | supplier_id |
| department | department_head | user | user_id |
| inventory_count | asset_id | asset | asset_id |
| inventory_count | observed_condition_rate_id | condition_rate | condition_rate_id |
| inventory_count | scanned_location_id | location | location_id |
| inventory_count | inventory_count_session_id | inventory_count_session | inventory_count_session_id |
| inventory_count | scanned_by_user_id | user | user_id |
| issuance | accountability_document_id | accountability_document | accountability_document_id |
| issuance | issued_condition_rate_id | condition_rate | condition_rate_id |
| issuance | returned_condition_rate_id | condition_rate | condition_rate_id |
| issuance | status_id | status | status_id |
| issuance | transaction_type_id | transaction_type | transaction_type_id |
| issuance | asset_id | asset | asset_id |
| location | office_id | office | office_id |
| notification | user_id | user | user_id |
| office | department_id | department | department_id |
| office | head_of_office | user | user_id |
| replacement_rule_latest | asset_id | asset | asset_id |
| user | department_id | department | department_id |
| user | status_id | status | status_id |
| user | user_type_id | user_type | user_type_id |
| user | office_id | office | office_id |

## Selected application references without FK constraints

These examples clarify important workflow links omitted from the physical FK diagram. They do not represent an exhaustive logical relationship catalog and are not database-enforced foreign keys.

| Reference | Target | Application source |
| --- | --- | --- |
| asset.unit_of_measure_id; asset_batch.unit_of_measure_id | unit_of_measure.unit_of_measure_id | AssetsController.php; DataManagementController.php |
| asset_transfer_logs.transfer_from; transfer_to | user.user_id | IssuanceController.php; ReportsController.php |
| inventory_helper_session_scope.invitation_id | inventory_helper_invitation.id | InventorySessionsController.php |
| inventory_helper_session_scope.scope_session_id | inventory_count_session.inventory_count_session_id | InventorySessionsController.php |
| inventory_helper_scope_member.invitation_id | inventory_helper_invitation.id | InventorySessionsController.php |
| inventory_helper_scope_member.inventory_session_helper_id | inventory_session_helper.inventory_session_helper_id | InventorySessionsController.php |

## Diagram and source files

manuscript-database-erd.md contains a core property/accountability diagram and the complete declared-FK diagram, written in Mermaid. Every table is included in the complete diagram, including isolated tables with no declared FK. The diagrams display key columns for readability; the dictionary above contains every column.

manuscript-schema-metadata.json preserves the captured columns, key constraints, and table definitions. manuscript-database-schema.sql contains CREATE TABLE definitions only, with no data or DROP statements. These are documentation artifacts. They reflect the final-workflow migration applied before this metadata capture; generating these files does not modify the database.
