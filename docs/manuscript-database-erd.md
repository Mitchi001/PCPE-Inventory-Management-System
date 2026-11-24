# Current database ERD — Phase 1B-7

Baseline **pcpe-phase1a-v1**, baseline plus downtime cleanup, unit normalization, transfer log timestamps, disposal type descriptions, normalized inventory sessions, single-clerk assignments, the corrected account status default, duplicate inventory index cleanup, removal of the legacy asset registration-inspection link, the unified unserviceable-report workflow, registered inspection observation locations and lifecycle assessment simplification, live-verified October 18, 2026. **57 business tables / 526 columns / 148 FKs**. The migration registry is separate.

[Verification and architecture](database-current.md) · [Concise dictionary](database-data-dictionary.md) · [Detailed dictionary](manuscript-database-schema.md) · [FK catalog](database-relationships-current.md) · [Old ERD differences](erd-comparison-2026-10-08.md)

Only declared physical FKs are drawn. Parent is left; referencing child is right.
`||` at the parent means one required parent; `|o` means zero or one. `o{` at the child means zero or many children; `o|` means zero or one (a complete PK/unique key limits the FK).
Solid connectors identify FKs contained in the child PK. Dotted connectors are non-identifying, not speculative links.
Every parent may have zero children: an FK does not require a parent to be referenced. Nullability controls optional association; no mandatory workflow relationships are invented.
UK means membership in an additional unique index, including composite indexes; it does not imply individual uniqueness. See grouped indexes and exact FK endpoints/actions in the dictionary/catalog.
Diagram types are compact base types; the dictionary preserves exact MariaDB types, defaults, nullability, collations and generated expressions.

## Logical overview

Selected current entities and physical links only; intentionally omits other tables/links.

```mermaid
erDiagram
    accountability_document {
        int accountability_document_id PK "NOT NULL"
        enum reference_type UK "NOT NULL; unique-key member, see catalog"
        varchar accountability_reference_number UK "NOT NULL; unique-key member, see catalog"
        int issued_to_user_id FK "NOT NULL"
        int issued_by_user_id FK "NULL allowed"
    }
    article {
        int article_id PK "NOT NULL"
        int classification_id FK "NULL allowed"
    }
    asset {
        int asset_id PK "NOT NULL"
        varchar property_number UK "NOT NULL; unique-key member, see catalog"
        int unit_of_measure_id FK "NULL allowed"
        varchar serial_number UK "NULL allowed; unique-key member, see catalog"
        int location_id FK "NULL allowed"
        int status_id FK "NULL allowed"
        int registration_requested_by_user_id FK "NULL allowed"
        int office_id FK "NULL allowed"
        int classification_id FK "NULL allowed"
        int article_id FK "NULL allowed"
        varchar fund_source FK "NULL allowed"
        int supplier_id FK "NULL allowed"
        int asset_batch_id FK "NULL allowed"
        int condition_rate_id FK "NULL allowed"
    }
    asset_batch {
        int asset_batch_id PK "NOT NULL"
        int delivery_id FK "NOT NULL"
        varchar batch_code UK "NULL allowed; unique-key member, see catalog"
        int classification_id FK "NULL allowed"
        int article_id FK "NULL allowed"
        varchar fund_source FK "NULL allowed"
        int unit_of_measure_id FK "NULL allowed"
    }
    asset_lifecycle_assessment {
        int asset_id PK,FK "NOT NULL"
        int condition_rate_id FK "NULL allowed"
        int status_id FK "NULL allowed"
    }
    classification {
        int classification_id PK "NOT NULL"
    }
    department {
        int department_id PK "NOT NULL"
        int department_head FK "NULL allowed"
    }
    inventory_count {
        int inventory_count_id PK "NOT NULL"
        int inventory_count_session_id FK,UK "NOT NULL; unique-key member, see catalog"
        int asset_id FK,UK "NULL allowed; unique-key member, see catalog"
        int scanned_location_id FK "NULL allowed"
        int observed_condition_rate_id FK "NULL allowed"
        int scanned_by_user_id FK "NULL allowed"
        int inventory_session_helper_id FK "NULL allowed"
        int discrepancy_verified_by_user_id FK "NULL allowed"
        int condition_verified_by_user_id FK "NULL allowed"
        int disposal_verified_by_user_id FK "NULL allowed"
    }
    inventory_count_session {
        int inventory_count_session_id PK "NOT NULL"
        int status_id FK "NULL allowed"
        int started_by_user_id FK "NULL allowed"
        int department_id FK "NULL allowed"
        int created_by_user_id FK "NOT NULL"
        int assigned_clerk_user_id FK "NULL allowed"
        int assigned_inspector_user_id FK "NULL allowed"
        int parent_inventory_session_id FK "NULL allowed"
    }
    inventory_rescan {
        bigint rescan_id PK "NOT NULL"
        int inventory_count_id FK "NOT NULL"
        int open_inventory_count_id FK,UK "NULL allowed; unique-key member, see catalog"
        int submitted_by_user_id FK "NOT NULL"
        int reviewed_by_user_id FK "NULL allowed"
    }
    issuance {
        int issuance_id PK "NOT NULL"
        int accountability_document_id FK "NULL allowed"
        int transaction_type_id FK "NULL allowed"
        int issued_condition_rate_id FK "NULL allowed"
        int returned_condition_rate_id FK "NULL allowed"
        int asset_id FK "NULL allowed"
        int status_id FK "NOT NULL"
        int return_requested_by_user_id FK "NULL allowed"
        int inspected_by_user_id FK "NULL allowed"
    }
    issuance_form_snapshots {
        int accountability_document_id PK,FK "NOT NULL"
    }
    location {
        int location_id PK "NOT NULL"
        int office_id FK "NULL allowed"
    }
    office {
        int office_id PK "NOT NULL"
        int head_of_office FK "NULL allowed"
        int department_id FK "NULL allowed"
    }
    user {
        int user_id PK "NOT NULL"
        varchar username UK "NOT NULL; unique-key member, see catalog"
        int user_type_id FK "NULL allowed"
        int status_id FK "NULL allowed"
        int office_id FK "NULL allowed"
        int department_id FK "NULL allowed"
    }
    user |o..o{ accountability_document : "fk_acc_doc_issued_by_user"
    user ||..o{ accountability_document : "fk_acc_doc_issued_to_user"
    classification |o..o{ article : "fk_article_classification"
    location |o..o{ asset : "asset_ibfk_2"
    office |o..o{ asset : "asset_ibfk_4"
    article |o..o{ asset : "fk_asset_article"
    asset_batch |o..o{ asset : "fk_asset_batch"
    classification |o..o{ asset : "fk_asset_classification_direct"
    user |o..o{ asset : "fk_final_875cafd7987d2b2a905a"
    article |o..o{ asset_batch : "fk_asset_batch_article"
    classification |o..o{ asset_batch : "fk_asset_batch_classification_direct"
    asset ||--o| asset_lifecycle_assessment : "fk_rrl_asset"
    user |o..o{ department : "fk_dept_head"
    asset |o..o{ inventory_count : "fk_final_260f425ed10146160484"
    inventory_count_session ||..o{ inventory_count : "fk_final_2c960a4bf542f4519947"
    user |o..o{ inventory_count : "fk_final_a35eb2f94038eb6f3f3b"
    user |o..o{ inventory_count : "fk_final_d47d05b4c2da47fb5317"
    user |o..o{ inventory_count : "fk_final_e9f77980b554700d3b46"
    location |o..o{ inventory_count : "fk_ic_location"
    user |o..o{ inventory_count : "fk_ic_user"
    user |o..o{ inventory_count_session : "fk_final_08928bf484935ad99b8e"
    user |o..o{ inventory_count_session : "fk_final_5e75ef144d53bd7f3d86"
    user |o..o{ inventory_count_session : "fk_final_819b091e87cb7d03fcda"
    inventory_count_session |o..o{ inventory_count_session : "fk_final_d89d3071305ecdbb8dec"
    user ||..o{ inventory_count_session : "fk_final_e15ab7b5abcfc239361f"
    department |o..o{ inventory_count_session : "fk_session_scope_department"
    inventory_count ||..o{ inventory_rescan : "inventory_rescan_inventory_count_id_foreign"
    inventory_count |o..o| inventory_rescan : "inventory_rescan_open_inventory_count_id_foreign"
    user |o..o{ inventory_rescan : "inventory_rescan_reviewed_by_user_id_foreign"
    user ||..o{ inventory_rescan : "inventory_rescan_submitted_by_user_id_foreign"
    user |o..o{ issuance : "fk_final_175a82f8937bdcad1d33"
    user |o..o{ issuance : "fk_final_2d9c0022d6250b7f5d46"
    accountability_document |o..o{ issuance : "fk_issuance_acc_doc"
    asset |o..o{ issuance : "issuance_ibfk_2"
    accountability_document ||--o| issuance_form_snapshots : "fk_final_5daa9d9e2e5088c14c06"
    office |o..o{ location : "fk_location_office"
    department |o..o{ office : "fk_office_department"
    user |o..o{ office : "fk_office_head"
    department |o..o{ user : "fk_user_department"
    office |o..o{ user : "user_ibfk_2"
```

## Module diagrams

Each edge belongs to its child table module. External parents repeat as context with referenced key fields only; they are not additional entities. These eight modules cover every business table and all 148 FKs.

### Organization / Users

Owned tables (7): `user`, `user_type`, `department`, `office`, `location`, `user_feature_permission`, `user_type_feature_permission`.

[Mermaid source](erd/a-organization.mmd) · [Zoomable SVG](erd/rendered/a-organization.svg)

```mermaid
erDiagram
    department {
        int department_id PK "NOT NULL"
        int department_head FK "NULL allowed"
    }
    location {
        int location_id PK "NOT NULL"
        int office_id FK "NULL allowed"
    }
    office {
        int office_id PK "NOT NULL"
        int head_of_office FK "NULL allowed"
        int department_id FK "NULL allowed"
    }
    status {
        int status_id PK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
        varchar username UK "NOT NULL; unique-key member, see catalog"
        int user_type_id FK "NULL allowed"
        int status_id FK "NULL allowed"
        int office_id FK "NULL allowed"
        int department_id FK "NULL allowed"
    }
    user_feature_permission {
        int user_id PK,FK "NOT NULL"
        varchar page PK "NOT NULL"
    }
    user_type {
        int user_type_id PK "NOT NULL"
    }
    user_type_feature_permission {
        int user_type_id PK,FK "NOT NULL"
        varchar page PK "NOT NULL"
    }
    user |o..o{ department : "fk_dept_head"
    office |o..o{ location : "fk_location_office"
    department |o..o{ office : "fk_office_department"
    user |o..o{ office : "fk_office_head"
    department |o..o{ user : "fk_user_department"
    status |o..o{ user : "fk_user_status"
    user_type |o..o{ user : "user_ibfk_1"
    office |o..o{ user : "user_ibfk_2"
    user ||--o{ user_feature_permission : "fk_final_f89f52f91fb7f6d93b9f"
    user_type ||--o{ user_type_feature_permission : "fk_final_e1e8051b6b8d4b5f6085"
```

### Asset Master Data

Owned tables (11): `asset`, `asset_batch`, `asset_component`, `classification`, `article`, `unit_of_measure`, `condition_rate`, `fund_source`, `supplier`, `status`, `delivery`.

[Mermaid source](erd/b-assets.mmd) · [Zoomable SVG](erd/rendered/b-assets.svg)

```mermaid
erDiagram
    article {
        int article_id PK "NOT NULL"
        int classification_id FK "NULL allowed"
    }
    asset {
        int asset_id PK "NOT NULL"
        varchar property_number UK "NOT NULL; unique-key member, see catalog"
        int unit_of_measure_id FK "NULL allowed"
        varchar serial_number UK "NULL allowed; unique-key member, see catalog"
        int location_id FK "NULL allowed"
        int status_id FK "NULL allowed"
        int registration_requested_by_user_id FK "NULL allowed"
        int office_id FK "NULL allowed"
        int classification_id FK "NULL allowed"
        int article_id FK "NULL allowed"
        varchar fund_source FK "NULL allowed"
        int supplier_id FK "NULL allowed"
        int asset_batch_id FK "NULL allowed"
        int condition_rate_id FK "NULL allowed"
    }
    asset_batch {
        int asset_batch_id PK "NOT NULL"
        int delivery_id FK "NOT NULL"
        varchar batch_code UK "NULL allowed; unique-key member, see catalog"
        int classification_id FK "NULL allowed"
        int article_id FK "NULL allowed"
        varchar fund_source FK "NULL allowed"
        int unit_of_measure_id FK "NULL allowed"
    }
    asset_component {
        bigint asset_component_id PK "NOT NULL"
        int asset_id FK "NOT NULL"
    }
    classification {
        int classification_id PK "NOT NULL"
    }
    condition_rate {
        int condition_rate_id PK "NOT NULL"
    }
    delivery {
        int delivery_id PK "NOT NULL"
        varchar delivery_code UK "NULL allowed; unique-key member, see catalog"
        int supplier_id FK "NULL allowed"
    }
    fund_source {
        int fund_source_id PK "NOT NULL"
        varchar fund_code UK "NOT NULL; unique-key member, see catalog"
    }
    location {
        int location_id PK "NOT NULL"
    }
    office {
        int office_id PK "NOT NULL"
    }
    status {
        int status_id PK "NOT NULL"
    }
    supplier {
        int supplier_id PK "NOT NULL"
    }
    unit_of_measure {
        int unit_of_measure_id PK "NOT NULL"
        varchar unit_name UK "NOT NULL; unique-key member, see catalog"
    }
    user {
        int user_id PK "NOT NULL"
    }
    classification |o..o{ article : "fk_article_classification"
    location |o..o{ asset : "asset_ibfk_2"
    status |o..o{ asset : "asset_ibfk_3"
    office |o..o{ asset : "asset_ibfk_4"
    supplier |o..o{ asset : "asset_ibfk_6"
    condition_rate |o..o{ asset : "asset_ibfk_7"
    article |o..o{ asset : "fk_asset_article"
    asset_batch |o..o{ asset : "fk_asset_batch"
    classification |o..o{ asset : "fk_asset_classification_direct"
    unit_of_measure |o..o{ asset : "fk_final_34290ffef64e3ff3077d"
    fund_source |o..o{ asset : "fk_final_3eb8366409e3eb107044"
    user |o..o{ asset : "fk_final_875cafd7987d2b2a905a"
    article |o..o{ asset_batch : "fk_asset_batch_article"
    classification |o..o{ asset_batch : "fk_asset_batch_classification_direct"
    delivery ||..o{ asset_batch : "fk_asset_batch_delivery"
    fund_source |o..o{ asset_batch : "fk_final_7953f47cd948ddc05f0b"
    unit_of_measure |o..o{ asset_batch : "fk_final_b9aa84aef2258c2c33f9"
    asset ||..o{ asset_component : "fk_asset_component_asset"
    supplier |o..o{ delivery : "fk_delivery_supplier"
```

### Accountability / Issuance / Transfer / Return

Owned tables (8): `accountability_document`, `issuance`, `issuance_form_snapshots`, `asset_transfer_request`, `asset_transfer_logs`, `asset_return`, `return_receipts`, `return_receipt_sequences`.

[Mermaid source](erd/c-accountability.mmd) · [Zoomable SVG](erd/rendered/c-accountability.svg)

```mermaid
erDiagram
    accountability_document {
        int accountability_document_id PK "NOT NULL"
        enum reference_type UK "NOT NULL; unique-key member, see catalog"
        varchar accountability_reference_number UK "NOT NULL; unique-key member, see catalog"
        int issued_to_user_id FK "NOT NULL"
        int issued_by_user_id FK "NULL allowed"
    }
    asset {
        int asset_id PK "NOT NULL"
    }
    asset_maintenance_log {
        int maintenance_log_id PK "NOT NULL"
    }
    asset_return {
        int asset_return_id PK "NOT NULL"
        int maintenance_log_id FK,UK "NOT NULL; unique-key member, see catalog"
        int asset_id FK "NOT NULL"
        int issuance_id FK "NOT NULL"
        int accountability_document_id FK "NULL allowed"
        int approved_by_user_id FK "NULL allowed"
        int received_by_user_id FK "NULL allowed"
        int inspection_assignment_id FK,UK "NULL allowed; unique-key member, see catalog"
    }
    asset_transfer_logs {
        int asset_transfer_logs_id PK "NOT NULL"
        int asset_id FK "NULL allowed"
        int transfer_from FK "NULL allowed"
        int transfer_to FK "NULL allowed"
        int approved_by FK "NULL allowed"
    }
    asset_transfer_request {
        bigint transfer_request_id PK "NOT NULL"
        int asset_id FK "NOT NULL"
        int requested_by FK "NOT NULL"
        int current_issuance_id FK "NOT NULL"
        int proposed_recipient_id FK "NOT NULL"
        int open_asset_id FK,UK "NULL allowed; unique-key member, see catalog"
        int reviewed_by FK "NULL allowed"
        int completed_transfer_id FK,UK "NULL allowed; unique-key member, see catalog"
        int completed_document_id FK "NULL allowed"
        int legacy_maintenance_log_id FK,UK "NULL allowed; unique-key member, see catalog"
    }
    condition_rate {
        int condition_rate_id PK "NOT NULL"
    }
    inspection_assignment {
        int inspection_assignment_id PK "NOT NULL"
    }
    issuance {
        int issuance_id PK "NOT NULL"
        int accountability_document_id FK "NULL allowed"
        int transaction_type_id FK "NULL allowed"
        int issued_condition_rate_id FK "NULL allowed"
        int returned_condition_rate_id FK "NULL allowed"
        int asset_id FK "NULL allowed"
        int status_id FK "NOT NULL"
        int return_requested_by_user_id FK "NULL allowed"
        int inspected_by_user_id FK "NULL allowed"
    }
    issuance_form_snapshots {
        int accountability_document_id PK,FK "NOT NULL"
    }
    return_receipt_sequences {
        int year PK "NOT NULL"
    }
    return_receipts {
        bigint id PK "NOT NULL"
        int asset_return_id FK,UK "NOT NULL; unique-key member, see catalog"
        int maintenance_log_id FK,UK "NOT NULL; unique-key member, see catalog"
        varchar receipt_number UK "NOT NULL; unique-key member, see catalog"
    }
    status {
        int status_id PK "NOT NULL"
    }
    transaction_type {
        int transaction_type_id PK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
    }
    user |o..o{ accountability_document : "fk_acc_doc_issued_by_user"
    user ||..o{ accountability_document : "fk_acc_doc_issued_to_user"
    issuance ||..o{ asset_return : "fk_final_218c56d754b30c2f5e57"
    accountability_document |o..o{ asset_return : "fk_final_aef7e65b4e0e81ff5d75"
    user |o..o{ asset_return : "fk_final_c5d0e474e35e0a06819a"
    asset ||..o{ asset_return : "fk_final_c66ec08a89ed0d31b25c"
    asset_maintenance_log ||..o| asset_return : "fk_final_dbb24df4b0679c9735f1"
    inspection_assignment |o..o| asset_return : "fk_final_e5b426ea4ea223eda3ce"
    user |o..o{ asset_return : "fk_final_eaf14730dcb8c50c260a"
    asset |o..o{ asset_transfer_logs : "asset_transfer_logs_ibfk_1"
    user |o..o{ asset_transfer_logs : "fk_final_0d85ea9fdb3e21790789"
    user |o..o{ asset_transfer_logs : "fk_final_5193e42782e4425fe6fc"
    user |o..o{ asset_transfer_logs : "fk_final_5a13f59edc7fff3e77f3"
    user ||..o{ asset_transfer_request : "fk_final_6be7ba90536b07f56193"
    user |o..o{ asset_transfer_request : "fk_final_7a1b696ee2f7d3f485bb"
    user ||..o{ asset_transfer_request : "fk_final_7c2c0d7318306bd51127"
    issuance ||..o{ asset_transfer_request : "fk_final_b0a23e0b4ecdb7d85f7b"
    asset_transfer_logs |o..o| asset_transfer_request : "fk_final_b253421084f0a25660ce"
    asset ||..o{ asset_transfer_request : "fk_final_b292d72bb64460bb3495"
    asset |o..o| asset_transfer_request : "fk_final_c687fca27f9c5983b739"
    accountability_document |o..o{ asset_transfer_request : "fk_final_ccffbcc2601a7e22f5c3"
    asset_maintenance_log |o..o| asset_transfer_request : "fk_final_ec3f34e5de2ecb9139d3"
    user |o..o{ issuance : "fk_final_175a82f8937bdcad1d33"
    user |o..o{ issuance : "fk_final_2d9c0022d6250b7f5d46"
    accountability_document |o..o{ issuance : "fk_issuance_acc_doc"
    condition_rate |o..o{ issuance : "fk_issuance_issued_condition"
    condition_rate |o..o{ issuance : "fk_issuance_returned_condition"
    status ||..o{ issuance : "fk_issuance_status"
    transaction_type |o..o{ issuance : "fk_trans_type"
    asset |o..o{ issuance : "issuance_ibfk_2"
    accountability_document ||--o| issuance_form_snapshots : "fk_final_5daa9d9e2e5088c14c06"
    asset_maintenance_log ||..o| return_receipts : "fk_final_7ee501301a30c03ffee4"
    asset_return ||..o| return_receipts : "fk_final_8dc78abde09ee8de1f10"
```

### Inventory

Owned tables (12): `inventory_count_session`, `inventory_count`, `inventory_rescan`, `inventory_session_office`, `inventory_session_helper`, `inventory_user_session_join`, `inventory_helper_invitation`, `inventory_helper_scope_member`, `inventory_helper_session_scope`, `inventory_physical_verification`, `inventory_report_snapshots`, `inventory_year_count`.

[Mermaid source](erd/d-inventory.mmd) · [Zoomable SVG](erd/rendered/d-inventory.svg)

```mermaid
erDiagram
    asset {
        int asset_id PK "NOT NULL"
    }
    condition_rate {
        int condition_rate_id PK "NOT NULL"
    }
    department {
        int department_id PK "NOT NULL"
    }
    inventory_count {
        int inventory_count_id PK "NOT NULL"
        int inventory_count_session_id FK,UK "NOT NULL; unique-key member, see catalog"
        int asset_id FK,UK "NULL allowed; unique-key member, see catalog"
        int scanned_location_id FK "NULL allowed"
        int observed_condition_rate_id FK "NULL allowed"
        int scanned_by_user_id FK "NULL allowed"
        int inventory_session_helper_id FK "NULL allowed"
        int discrepancy_verified_by_user_id FK "NULL allowed"
        int condition_verified_by_user_id FK "NULL allowed"
        int disposal_verified_by_user_id FK "NULL allowed"
    }
    inventory_count_session {
        int inventory_count_session_id PK "NOT NULL"
        int status_id FK "NULL allowed"
        int started_by_user_id FK "NULL allowed"
        int department_id FK "NULL allowed"
        int created_by_user_id FK "NOT NULL"
        int assigned_clerk_user_id FK "NULL allowed"
        int assigned_inspector_user_id FK "NULL allowed"
        int parent_inventory_session_id FK "NULL allowed"
    }
    inventory_helper_invitation {
        bigint id PK "NOT NULL"
        int inventory_count_session_id FK "NOT NULL"
        int office_id FK "NOT NULL"
        varchar token_hash UK "NOT NULL; unique-key member, see catalog"
        int created_by_user_id FK "NOT NULL"
        int inventory_session_helper_id FK,UK "NULL allowed; unique-key member, see catalog"
    }
    inventory_helper_scope_member {
        int inventory_session_helper_id PK,FK "NOT NULL"
        bigint invitation_id FK "NOT NULL"
    }
    inventory_helper_session_scope {
        bigint invitation_id PK,FK "NOT NULL"
        int scope_session_id FK "NOT NULL"
    }
    inventory_physical_verification {
        bigint verification_id PK "NOT NULL"
        int inventory_count_session_id FK "NOT NULL"
        int asset_id FK "NOT NULL"
        int observed_condition_rate_id FK "NULL allowed"
        int recorded_by_user_id FK "NOT NULL"
    }
    inventory_report_snapshots {
        bigint id PK "NOT NULL"
        int inventory_count_session_id FK "NOT NULL"
        int created_by_user_id FK "NOT NULL"
    }
    inventory_rescan {
        bigint rescan_id PK "NOT NULL"
        int inventory_count_id FK "NOT NULL"
        int open_inventory_count_id FK,UK "NULL allowed; unique-key member, see catalog"
        int submitted_by_user_id FK "NOT NULL"
        int reviewed_by_user_id FK "NULL allowed"
    }
    inventory_session_helper {
        int inventory_session_helper_id PK "NOT NULL"
        int inventory_count_session_id FK,UK "NOT NULL; unique-key member, see catalog"
        varchar device_id UK "NOT NULL; unique-key member, see catalog"
    }
    inventory_session_office {
        int inventory_count_session_id PK,FK "NOT NULL"
        int office_id PK,FK "NOT NULL"
    }
    inventory_user_session_join {
        int user_id PK,FK "NOT NULL"
        int inventory_count_session_id FK "NOT NULL"
    }
    inventory_year_count {
        int inventory_year PK "NOT NULL"
        int inventory_count_session_id FK,UK "NULL allowed; unique-key member, see catalog"
    }
    location {
        int location_id PK "NOT NULL"
    }
    office {
        int office_id PK "NOT NULL"
    }
    status {
        int status_id PK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
    }
    asset |o..o{ inventory_count : "fk_final_260f425ed10146160484"
    inventory_count_session ||..o{ inventory_count : "fk_final_2c960a4bf542f4519947"
    user |o..o{ inventory_count : "fk_final_a35eb2f94038eb6f3f3b"
    inventory_session_helper |o..o{ inventory_count : "fk_final_c42c16d239589d4949f6"
    user |o..o{ inventory_count : "fk_final_d47d05b4c2da47fb5317"
    user |o..o{ inventory_count : "fk_final_e9f77980b554700d3b46"
    condition_rate |o..o{ inventory_count : "fk_ic_condition"
    location |o..o{ inventory_count : "fk_ic_location"
    user |o..o{ inventory_count : "fk_ic_user"
    user |o..o{ inventory_count_session : "fk_final_08928bf484935ad99b8e"
    user |o..o{ inventory_count_session : "fk_final_5e75ef144d53bd7f3d86"
    user |o..o{ inventory_count_session : "fk_final_819b091e87cb7d03fcda"
    status |o..o{ inventory_count_session : "fk_final_d671954ef9b9a600788e"
    inventory_count_session |o..o{ inventory_count_session : "fk_final_d89d3071305ecdbb8dec"
    user ||..o{ inventory_count_session : "fk_final_e15ab7b5abcfc239361f"
    department |o..o{ inventory_count_session : "fk_session_scope_department"
    inventory_count_session ||..o{ inventory_helper_invitation : "fk_final_2b953881d3240a90b59a"
    user ||..o{ inventory_helper_invitation : "fk_final_4a99c8b6b4b4106d7188"
    office ||..o{ inventory_helper_invitation : "fk_final_961ed854f5234263afad"
    inventory_session_helper |o..o| inventory_helper_invitation : "fk_final_c7d50385e716f012000c"
    inventory_session_helper ||--o| inventory_helper_scope_member : "fk_final_444aacd2fc7e647f6587"
    inventory_helper_invitation ||..o{ inventory_helper_scope_member : "fk_final_801fefc9aa06d4d0c251"
    inventory_helper_invitation ||--o| inventory_helper_session_scope : "fk_final_334d22c1a21c1df42d33"
    inventory_count_session ||..o{ inventory_helper_session_scope : "fk_final_8bac09b9a57b5a1f6ff0"
    user ||..o{ inventory_physical_verification : "fk_final_6e3c7269d202176a34bf"
    condition_rate |o..o{ inventory_physical_verification : "fk_final_72317657c7d9b97927fb"
    inventory_count_session ||..o{ inventory_physical_verification : "fk_final_7b2195187c9efb968da3"
    asset ||..o{ inventory_physical_verification : "fk_final_ed76338fd8a1bfc5c06f"
    inventory_count_session ||..o{ inventory_report_snapshots : "fk_final_4feab55199e7745ea55b"
    user ||..o{ inventory_report_snapshots : "fk_final_bdc3f47cebed4271efaa"
    inventory_count ||..o{ inventory_rescan : "inventory_rescan_inventory_count_id_foreign"
    inventory_count |o..o| inventory_rescan : "inventory_rescan_open_inventory_count_id_foreign"
    user |o..o{ inventory_rescan : "inventory_rescan_reviewed_by_user_id_foreign"
    user ||..o{ inventory_rescan : "inventory_rescan_submitted_by_user_id_foreign"
    inventory_count_session ||..o{ inventory_session_helper : "fk_final_9eaa784b630aad9c4060"
    office ||--o{ inventory_session_office : "fk_session_office_office"
    inventory_count_session ||--o{ inventory_session_office : "fk_session_office_session"
    user ||--o| inventory_user_session_join : "fk_final_4b051714fc170545303d"
    inventory_count_session ||..o{ inventory_user_session_join : "fk_final_ab7fbd2138e5912921bf"
    inventory_count_session |o..o| inventory_year_count : "fk_final_778ef62158af44b1cc0e"
```

### Inspection / Maintenance

Owned tables (4): `inspection_assignment`, `inspection_record`, `report_inspection_assignment`, `asset_maintenance_log`.

[Mermaid source](erd/e-inspection.mmd) · [Zoomable SVG](erd/rendered/e-inspection.svg)

```mermaid
erDiagram
    asset {
        int asset_id PK "NOT NULL"
    }
    asset_maintenance_log {
        int maintenance_log_id PK "NOT NULL"
        int asset_id FK "NOT NULL"
        int technician_user_id FK "NULL allowed"
        int requested_by_user_id FK "NULL allowed"
        int resulting_condition_rate_id FK "NULL allowed"
        int completed_by_user_id FK "NULL allowed"
    }
    condition_rate {
        int condition_rate_id PK "NOT NULL"
    }
    delivery {
        int delivery_id PK "NOT NULL"
    }
    inspection_assignment {
        int inspection_assignment_id PK "NOT NULL"
        int inventory_count_id FK "NULL allowed"
        int delivery_id FK "NULL allowed"
        int supplier_id FK "NULL allowed"
        int asset_id FK "NOT NULL"
        int assigned_to_user_id FK "NOT NULL"
        int assigned_by_user_id FK "NULL allowed"
        int clarification_requested_by_user_id FK "NULL allowed"
    }
    inspection_record {
        int inspection_id PK "NOT NULL"
        int asset_id FK "NOT NULL"
        int inspector_user_id FK "NOT NULL"
        int inspection_assignment_id FK "NULL allowed"
        int observed_condition_rate_id FK "NULL allowed"
        int observed_location_id FK "NULL allowed"
    }
    inventory_count {
        int inventory_count_id PK "NOT NULL"
    }
    location {
        int location_id PK "NOT NULL"
    }
    report_inspection_assignment {
        bigint id PK "NOT NULL"
        bigint report_id FK "NOT NULL"
        int inspection_assignment_id FK,UK "NOT NULL; unique-key member, see catalog"
    }
    supplier {
        int supplier_id PK "NOT NULL"
    }
    unserviceable_reports {
        bigint id PK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
    }
    user |o..o{ asset_maintenance_log : "fk_aml_requested_by_user"
    user |o..o{ asset_maintenance_log : "fk_asset_maintenance_log_technician_user"
    condition_rate |o..o{ asset_maintenance_log : "fk_final_1b1a85ae78074fada909"
    asset ||..o{ asset_maintenance_log : "fk_final_3228d51bb9e06c8d4b6a"
    user |o..o{ asset_maintenance_log : "fk_final_878dc413c658d4b39a06"
    delivery |o..o{ inspection_assignment : "fk_final_0720cbf89f97ad97d050"
    user |o..o{ inspection_assignment : "fk_final_44420747c6eabde528ba"
    inventory_count |o..o{ inspection_assignment : "fk_final_5455712d6b02069a1659"
    user |o..o{ inspection_assignment : "fk_final_56c7bf1b69ac53a93d85"
    asset ||..o{ inspection_assignment : "fk_final_57ef47bd1d766dd36e2b"
    user ||..o{ inspection_assignment : "fk_final_cc245de99144d0f098b1"
    supplier |o..o{ inspection_assignment : "fk_final_f8ebc6c5d70351e66312"
    user ||..o{ inspection_record : "fk_final_14ffc56e245a806adddf"
    asset ||..o{ inspection_record : "fk_final_6bdd4d3c84466d6789fe"
    inspection_assignment |o..o{ inspection_record : "fk_final_c8d7247960f91a5df8d8"
    condition_rate |o..o{ inspection_record : "fk_final_fd798de344948f3a2fc0"
    location |o..o{ inspection_record : "fk_inspection_record_observed_location"
    inspection_assignment ||..o| report_inspection_assignment : "fk_final_dbe0d93f63d8c52ab5f8"
    unserviceable_reports ||..o{ report_inspection_assignment : "fk_final_ea0c65df0bd1f71570f3"
```

### Disposal / Unserviceable

Owned tables (6): `disposal`, `disposal_case`, `disposal_type`, `asset_disposal_plan`, `unserviceable_reports`, `unserviceable_report_versions`.

[Mermaid source](erd/f-disposal.mmd) · [Zoomable SVG](erd/rendered/f-disposal.svg)

```mermaid
erDiagram
    asset {
        int asset_id PK "NOT NULL"
    }
    asset_disposal_plan {
        bigint id PK "NOT NULL"
        varchar source_type UK "NOT NULL; unique-key member, see catalog"
        int source_id UK "NOT NULL; unique-key member, see catalog"
        int asset_id FK "NOT NULL"
        int recorded_by FK "NOT NULL"
    }
    disposal {
        int disposal_id PK "NOT NULL"
        int asset_id FK "NULL allowed"
        int disposal_type_id FK "NULL allowed"
        int inventory_count_id FK "NULL allowed"
        int finalized_by_user_id FK "NULL allowed"
    }
    disposal_case {
        int disposal_case_id PK "NOT NULL"
        int asset_id FK "NOT NULL"
        int recommended_by_user_id FK "NULL allowed"
        int reviewed_by_user_id FK "NULL allowed"
        int finalized_by_user_id FK "NULL allowed"
        int disposal_id FK "NULL allowed"
    }
    disposal_type {
        int disposal_type_id PK "NOT NULL"
    }
    inventory_count {
        int inventory_count_id PK "NOT NULL"
    }
    unserviceable_report_versions {
        bigint id PK "NOT NULL"
        bigint report_id FK,UK "NOT NULL; unique-key member, see catalog"
        int version UK "NOT NULL; unique-key member, see catalog"
        int actor_id FK "NOT NULL"
    }
    unserviceable_reports {
        bigint id PK "NOT NULL"
        varchar report_number UK "NOT NULL; unique-key member, see catalog"
        int created_by FK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
    }
    asset ||..o{ asset_disposal_plan : "fk_final_60350e50043090f263da"
    user ||..o{ asset_disposal_plan : "fk_final_a5f2a77d2a917d409d91"
    asset |o..o{ disposal : "fk_final_371d60cbf8a932c27c37"
    inventory_count |o..o{ disposal : "fk_final_5c88197a25896bc3d973"
    disposal_type |o..o{ disposal : "fk_final_6f24934a5978eb611c25"
    user |o..o{ disposal : "fk_final_eae5070540fee2deee7a"
    user |o..o{ disposal_case : "fk_final_1d0f2610985e3ad56727"
    user |o..o{ disposal_case : "fk_final_3518bcafa26865080869"
    disposal |o..o{ disposal_case : "fk_final_4ee9cfd92487df2c7ae1"
    asset ||..o{ disposal_case : "fk_final_67a7dd5b86ba502128fb"
    user |o..o{ disposal_case : "fk_final_cf13d068ba103a45e605"
    user ||..o{ unserviceable_reports : "fk_final_e381b1070affc50428e4"
    unserviceable_reports ||..o{ unserviceable_report_versions : "fk_final_b508870e10fe373a4637"
    user ||..o{ unserviceable_report_versions : "fk_final_eb90eecf1ee0ccc8fbe2"
```

### Lifecycle / Notifications

Owned tables (5): `lifecycle_rule_version`, `asset_lifecycle_assessment`, `asset_lifecycle_review`, `lifecycle_notification`, `notification`.

[Mermaid source](erd/g-lifecycle.mmd) · [Zoomable SVG](erd/rendered/g-lifecycle.svg)

```mermaid
erDiagram
    asset {
        int asset_id PK "NOT NULL"
    }
    asset_lifecycle_assessment {
        int asset_id PK,FK "NOT NULL"
        int condition_rate_id FK "NULL allowed"
        int status_id FK "NULL allowed"
    }
    asset_lifecycle_review {
        bigint review_id PK "NOT NULL"
        int asset_id FK "NOT NULL"
        int reviewed_by FK "NOT NULL"
        char submission_key UK "NOT NULL; unique-key member, see catalog"
        int inspection_assignment_id FK "NULL allowed"
        int disposal_case_id FK "NULL allowed"
    }
    condition_rate {
        int condition_rate_id PK "NOT NULL"
    }
    disposal_case {
        int disposal_case_id PK "NOT NULL"
    }
    inspection_assignment {
        int inspection_assignment_id PK "NOT NULL"
    }
    lifecycle_notification {
        bigint lifecycle_notification_id PK "NOT NULL"
        int asset_id FK,UK "NOT NULL; unique-key member, see catalog"
        int user_id FK,UK "NOT NULL; unique-key member, see catalog"
    }
    lifecycle_rule_version {
        bigint version PK "NOT NULL"
        int created_by FK "NULL allowed"
    }
    notification {
        int notification_id PK "NOT NULL"
        int user_id FK "NOT NULL"
    }
    status {
        int status_id PK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
    }
    condition_rate |o..o{ asset_lifecycle_assessment : "fk_final_3dfde4e8f684e97c1b17"
    status |o..o{ asset_lifecycle_assessment : "fk_final_4e62a88072d71e54a7d5"
    asset ||--o| asset_lifecycle_assessment : "fk_rrl_asset"
    inspection_assignment |o..o{ asset_lifecycle_review : "fk_final_a16a46d011ffde68d312"
    asset ||..o{ asset_lifecycle_review : "fk_final_cf94ed1ac34fa92d84a3"
    disposal_case |o..o{ asset_lifecycle_review : "fk_final_d587db41df406e4bbc7f"
    user ||..o{ asset_lifecycle_review : "fk_final_d755e44a11675048d85e"
    user ||..o{ lifecycle_notification : "fk_final_24c3580bf2af2a05da5e"
    asset ||..o{ lifecycle_notification : "fk_final_cfed99666c8c8a6ed08f"
    user |o..o{ lifecycle_rule_version : "fk_final_61feaf19ae51741cf084"
    user ||..o{ notification : "fk_notif_user"
```

### System / Audit

Owned tables (4): `audit_trail`, `scanner_api_token`, `system_settings`, `transaction_type`.

[Mermaid source](erd/h-system.mmd) · [Zoomable SVG](erd/rendered/h-system.svg)

```mermaid
erDiagram
    audit_trail {
        int audit_trail_id PK "NOT NULL"
        int user_id FK "NULL allowed"
    }
    scanner_api_token {
        char token_hash PK "NOT NULL"
        int user_id FK "NOT NULL"
    }
    system_settings {
        varchar setting_key PK "NOT NULL"
    }
    transaction_type {
        int transaction_type_id PK "NOT NULL"
    }
    user {
        int user_id PK "NOT NULL"
    }
    user |o..o{ audit_trail : "audit_trail_ibfk_1"
    user ||..o{ scanner_api_token : "fk_final_5f6d3f175375d1478836"
```

## Complete physical ERD

[All 57 entities and 148 exact FK labels](manuscript-database-erd.mmd). Use module diagrams for reading/printing; the full source supports import/cross-checking. The migrations registry is not mixed into business diagrams.
