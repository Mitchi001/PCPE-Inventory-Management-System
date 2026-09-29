# Database Entity–Relationship Diagrams

Verified September 16, 2026. These diagrams show declared database foreign keys only. Dashed connectors denote non-identifying relationships in Mermaid; they do not denote inferred links. Crow’s-foot means many, circle means optional, and bar means one. Key attributes are shown; consult the data dictionary for all fields.

## Core property, accountability, and counting

This figure selects central entities. Relationships to entities outside this selection appear in the complete diagram.

```mermaid
erDiagram
    asset {
        int asset_id PK
        int location_id FK
        int status_id FK
        int office_id FK
        int classification_id FK
        int article_id FK
        int supplier_id FK
        int asset_batch_id FK
        int condition_rate_id FK
    }
    classification {
        int classification_id PK
    }
    article {
        int article_id PK
        int classification_id FK
    }
    asset_batch {
        int asset_batch_id PK
        int delivery_id FK
        int classification_id FK
        int article_id FK
    }
    location {
        int location_id PK
        int office_id FK
    }
    office {
        int office_id PK
        int head_of_office FK
        int department_id FK
    }
    supplier {
        int supplier_id PK
    }
    condition_rate {
        int condition_rate_id PK
    }
    status {
        int status_id PK
    }
    accountability_document {
        int accountability_document_id PK
        int issued_to_user_id FK
        int issued_by_user_id FK
    }
    issuance {
        int issuance_id PK
        int accountability_document_id FK
        int transaction_type_id FK
        int issued_condition_rate_id FK
        int returned_condition_rate_id FK
        int asset_id FK
        int status_id FK
    }
    user {
        int user_id PK
        int user_type_id FK
        int status_id FK
        int office_id FK
        int department_id FK
    }
    inventory_count {
        int inventory_count_id PK
        int inventory_count_session_id FK
        int asset_id FK
        int scanned_location_id FK
        int observed_condition_rate_id FK
        int scanned_by_user_id FK
    }
    inventory_count_session {
        int inventory_count_session_id PK
    }
    location |o..o{ asset : "location_id"
    status |o..o{ asset : "status_id"
    office |o..o{ asset : "office_id"
    supplier |o..o{ asset : "supplier_id"
    condition_rate |o..o{ asset : "condition_rate_id"
    article |o..o{ asset : "article_id"
    asset_batch |o..o{ asset : "asset_batch_id"
    classification |o..o{ asset : "classification_id"
    classification |o..o{ article : "classification_id"
    article |o..o{ asset_batch : "article_id"
    classification |o..o{ asset_batch : "classification_id"
    office |o..o{ location : "office_id"
    user |o..o{ office : "head_of_office"
    user |o..o{ accountability_document : "issued_by_user_id"
    user ||..o{ accountability_document : "issued_to_user_id"
    accountability_document |o..o{ issuance : "accountability_document_id"
    condition_rate |o..o{ issuance : "issued_condition_rate_id"
    condition_rate |o..o{ issuance : "returned_condition_rate_id"
    status ||..o{ issuance : "status_id"
    asset |o..o{ issuance : "asset_id"
    status |o..o{ user : "status_id"
    office |o..o{ user : "office_id"
    asset |o..o{ inventory_count : "asset_id"
    condition_rate |o..o{ inventory_count : "observed_condition_rate_id"
    location |o..o{ inventory_count : "scanned_location_id"
    inventory_count_session ||..o{ inventory_count : "inventory_count_session_id"
    user |o..o{ inventory_count : "scanned_by_user_id"
```

## Complete physical FK diagram

All 47 tables are included. Isolated tables have no declared FK connection in this schema; this does not mean the application does not use them.

```mermaid
erDiagram
    accountability_document {
        int accountability_document_id PK
        int issued_to_user_id FK
        int issued_by_user_id FK
    }
    article {
        int article_id PK
        int classification_id FK
    }
    asset {
        int asset_id PK
        int location_id FK
        int status_id FK
        int office_id FK
        int classification_id FK
        int article_id FK
        int supplier_id FK
        int asset_batch_id FK
        int condition_rate_id FK
    }
    asset_batch {
        int asset_batch_id PK
        int delivery_id FK
        int classification_id FK
        int article_id FK
    }
    asset_component {
        bigint asset_component_id PK
        int asset_id FK
    }
    asset_maintenance_log {
        int maintenance_log_id PK
        int asset_id FK
        int technician_user_id FK
        int requested_by_user_id FK
    }
    asset_return {
        int asset_return_id PK
    }
    asset_transfer_logs {
        int asset_transfer_logs_id PK
        int asset_id FK
    }
    audit_trail {
        int audit_trail_id PK
        int user_id FK
    }
    classification {
        int classification_id PK
    }
    condition_rate {
        int condition_rate_id PK
    }
    delivery {
        int delivery_id PK
        int supplier_id FK
    }
    department {
        int department_id PK
        int department_head FK
    }
    disposal {
        int disposal_id PK
    }
    disposal_case {
        int disposal_case_id PK
    }
    disposal_type {
        int disposal_type_id PK
    }
    fund_source {
        int fund_source_id PK
    }
    inspection_assignment {
        int inspection_assignment_id PK
    }
    inspection_record {
        int inspection_id PK
    }
    inventory_count {
        int inventory_count_id PK
        int inventory_count_session_id FK
        int asset_id FK
        int scanned_location_id FK
        int observed_condition_rate_id FK
        int scanned_by_user_id FK
    }
    inventory_count_session {
        int inventory_count_session_id PK
    }
    inventory_helper_invitation {
        bigint id PK
    }
    inventory_helper_scope_member {
        int inventory_session_helper_id PK
    }
    inventory_helper_session_scope {
        bigint invitation_id PK
    }
    inventory_physical_verification {
        bigint verification_id PK
    }
    inventory_report_snapshots {
        bigint id PK
    }
    inventory_session_clerk {
        int inventory_count_session_id PK
        int user_id PK
    }
    inventory_session_helper {
        int inventory_session_helper_id PK
    }
    inventory_user_session_join {
        int user_id PK
    }
    inventory_year_count {
        int inventory_year PK
    }
    issuance {
        int issuance_id PK
        int accountability_document_id FK
        int transaction_type_id FK
        int issued_condition_rate_id FK
        int returned_condition_rate_id FK
        int asset_id FK
        int status_id FK
    }
    issuance_form_snapshots {
        bigint accountability_document_id PK
    }
    location {
        int location_id PK
        int office_id FK
    }
    notification {
        int notification_id PK
        int user_id FK
    }
    office {
        int office_id PK
        int head_of_office FK
        int department_id FK
    }
    replacement_rule_latest {
        int asset_id PK,FK
    }
    scanner_api_token {
        char token_hash PK
    }
    status {
        int status_id PK
    }
    supplier {
        int supplier_id PK
    }
    system_settings {
        varchar setting_key PK
    }
    transaction_type {
        int transaction_type_id PK
    }
    unit_of_measure {
        int unit_of_measure_id PK
    }
    unserviceable_reports {
        bigint id PK
    }
    user {
        int user_id PK
        int user_type_id FK
        int status_id FK
        int office_id FK
        int department_id FK
    }
    user_feature_permission {
        int user_id PK
        varchar page PK
    }
    user_type {
        int user_type_id PK
    }
    user_type_feature_permission {
        int user_type_id PK
        varchar page PK
    }
    user |o..o{ accountability_document : "issued_by_user_id"
    user ||..o{ accountability_document : "issued_to_user_id"
    classification |o..o{ article : "classification_id"
    location |o..o{ asset : "location_id"
    status |o..o{ asset : "status_id"
    office |o..o{ asset : "office_id"
    supplier |o..o{ asset : "supplier_id"
    condition_rate |o..o{ asset : "condition_rate_id"
    article |o..o{ asset : "article_id"
    asset_batch |o..o{ asset : "asset_batch_id"
    classification |o..o{ asset : "classification_id"
    article |o..o{ asset_batch : "article_id"
    classification |o..o{ asset_batch : "classification_id"
    delivery ||..o{ asset_batch : "delivery_id"
    asset ||..o{ asset_component : "asset_id"
    asset ||..o{ asset_maintenance_log : "asset_id"
    user |o..o{ asset_maintenance_log : "requested_by_user_id"
    user |o..o{ asset_maintenance_log : "technician_user_id"
    asset |o..o{ asset_transfer_logs : "asset_id"
    user |o..o{ audit_trail : "user_id"
    supplier |o..o{ delivery : "supplier_id"
    user |o..o{ department : "department_head"
    asset |o..o{ inventory_count : "asset_id"
    condition_rate |o..o{ inventory_count : "observed_condition_rate_id"
    location |o..o{ inventory_count : "scanned_location_id"
    inventory_count_session ||..o{ inventory_count : "inventory_count_session_id"
    user |o..o{ inventory_count : "scanned_by_user_id"
    accountability_document |o..o{ issuance : "accountability_document_id"
    condition_rate |o..o{ issuance : "issued_condition_rate_id"
    condition_rate |o..o{ issuance : "returned_condition_rate_id"
    status ||..o{ issuance : "status_id"
    transaction_type |o..o{ issuance : "transaction_type_id"
    asset |o..o{ issuance : "asset_id"
    office |o..o{ location : "office_id"
    user ||..o{ notification : "user_id"
    department |o..o{ office : "department_id"
    user |o..o{ office : "head_of_office"
    asset ||..o| replacement_rule_latest : "asset_id"
    department |o..o{ user : "department_id"
    status |o..o{ user : "status_id"
    user_type |o..o{ user : "user_type_id"
    office |o..o{ user : "office_id"
```
