-- PCPE Inventory Management System - current database structure
-- Prepared from the supplied export on 2026-12-03.
-- Schema only: 59 tables, including an empty migrations registry.
-- Application rows, account records, scanner tokens, and migration history are omitted.
-- This is a structure reference snapshot; use a new empty development database.
-- It does not replace the immutable baseline or the documented migration workflow.
-- The full original export is retained privately under the ignored backups/mysql/ folder.

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET NAMES utf8mb4;
CREATE TABLE `accountability_document` (
  `accountability_document_id` int(11) NOT NULL,
  `reference_type` enum('ICS','PAR') NOT NULL,
  `accountability_reference_number` varchar(100) NOT NULL,
  `issued_to_user_id` int(11) NOT NULL,
  `issued_by_user_id` int(11) DEFAULT NULL,
  `date_issued` datetime NOT NULL DEFAULT current_timestamp(),
  `remarks` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `article` (
  `article_id` int(10) UNSIGNED NOT NULL,
  `classification_id` int(11) DEFAULT NULL,
  `article_name` varchar(255) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `asset` (
  `asset_id` int(11) NOT NULL,
  `property_number` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `date_acquired` date DEFAULT NULL,
  `asset_value` decimal(15,2) DEFAULT NULL,
  `unit_of_measure_id` int(10) UNSIGNED DEFAULT NULL,
  `actual_useful_life` int(11) DEFAULT NULL,
  `residual_value` decimal(15,2) DEFAULT NULL,
  `qr_code_string` varchar(255) DEFAULT NULL,
  `po_number` varchar(100) DEFAULT NULL,
  `invoice_number` varchar(100) DEFAULT NULL,
  `serial_number` varchar(150) DEFAULT NULL,
  `last_verified_date` date DEFAULT NULL,
  `location_id` int(11) DEFAULT NULL,
  `status_id` int(11) DEFAULT NULL,
  `registration_status` varchar(40) DEFAULT NULL,
  `registration_requested_by_user_id` int(11) DEFAULT NULL,
  `registration_submitted_at` datetime DEFAULT NULL,
  `registration_reviewed_at` datetime DEFAULT NULL,
  `registration_remarks` text DEFAULT NULL,
  `registration_correction_note` text DEFAULT NULL,
  `office_id` int(11) DEFAULT NULL,
  `classification_id` int(11) DEFAULT NULL,
  `article_id` int(10) UNSIGNED DEFAULT NULL,
  `fund_source` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `asset_batch_id` int(11) DEFAULT NULL,
  `condition_rate_id` int(11) DEFAULT NULL,
  `asset_image` varchar(255) DEFAULT NULL,
  `location_assignment_type` varchar(20) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `asset_batch` (
  `asset_batch_id` int(11) NOT NULL,
  `delivery_id` int(11) NOT NULL,
  `batch_code` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `classification_id` int(11) DEFAULT NULL,
  `article_id` int(10) UNSIGNED DEFAULT NULL,
  `fund_source` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `has_serial_number` tinyint(1) NOT NULL DEFAULT 0,
  `quantity_received` int(11) NOT NULL,
  `asset_value` decimal(15,2) DEFAULT NULL,
  `unit_of_measure_id` int(10) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `asset_image` varchar(255) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `asset_component` (
  `asset_component_id` bigint(20) UNSIGNED NOT NULL,
  `asset_id` int(11) NOT NULL,
  `component_name` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `serial_number` varchar(150) DEFAULT NULL,
  `component_image` varchar(255) DEFAULT NULL,
  `quantity` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `asset_disposal_plan` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `source_type` varchar(255) NOT NULL,
  `source_id` int(10) UNSIGNED NOT NULL,
  `asset_id` int(11) NOT NULL,
  `method` varchar(255) NOT NULL,
  `details` text DEFAULT NULL,
  `report_reference` varchar(255) NOT NULL,
  `report_snapshot` longtext NOT NULL,
  `recorded_by` int(11) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `asset_lifecycle_assessment` (
  `asset_id` int(11) NOT NULL,
  `useful_life_years` int(11) NOT NULL,
  `age_years` int(11) NOT NULL,
  `life_percent` int(11) NOT NULL,
  `risk_score` int(11) DEFAULT NULL,
  `age_score` int(11) DEFAULT NULL,
  `condition_score` int(11) DEFAULT NULL,
  `maintenance_score` int(11) DEFAULT NULL,
  `maintenance_count_12m` int(11) DEFAULT NULL,
  `repeated_fault_count_12m` int(11) DEFAULT NULL,
  `repair_cost_12m` decimal(12,2) DEFAULT NULL,
  `last_physical_count_date` date DEFAULT NULL,
  `missing_in_physical_count` tinyint(1) NOT NULL DEFAULT 0,
  `location_mismatch_flag` tinyint(1) NOT NULL DEFAULT 0,
  `condition_mismatch_flag` tinyint(1) NOT NULL DEFAULT 0,
  `status_inconsistent_flag` tinyint(1) NOT NULL DEFAULT 0,
  `maintenance_overdue_flag` tinyint(1) NOT NULL DEFAULT 0,
  `triggered_rules_json` text DEFAULT NULL,
  `alert_tags_json` text DEFAULT NULL,
  `condition_rate_id` int(11) DEFAULT NULL,
  `status_id` int(11) DEFAULT NULL,
  `risk_level` varchar(40) NOT NULL,
  `recommendation` varchar(255) DEFAULT NULL,
  `predicted_replacement_year` int(11) DEFAULT NULL,
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `lifecycle_rule_version` int(11) NOT NULL DEFAULT 0,
  `warning_threshold_percent` int(11) NOT NULL DEFAULT 80,
  `frequent_repair_threshold` int(11) NOT NULL DEFAULT 3,
  `repair_window_months` int(11) NOT NULL DEFAULT 12,
  `repair_count_window` int(11) NOT NULL DEFAULT 0,
  `repeated_fault_count_window` int(11) NOT NULL DEFAULT 0,
  `repair_cost_window` decimal(12,2) NOT NULL DEFAULT 0.00,
  `custody_json` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `asset_lifecycle_review` (
  `review_id` bigint(20) UNSIGNED NOT NULL,
  `asset_id` int(11) NOT NULL,
  `reviewed_by` int(11) NOT NULL,
  `reviewer_name` varchar(255) NOT NULL,
  `submission_key` char(36) NOT NULL,
  `outcome` varchar(40) NOT NULL,
  `findings` text NOT NULL,
  `remarks` text NOT NULL,
  `next_review_date` date NOT NULL,
  `risk_level` varchar(40) NOT NULL,
  `assessment_json` longtext NOT NULL,
  `inspection_assignment_id` int(11) DEFAULT NULL,
  `disposal_case_id` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `asset_maintenance_log` (
  `maintenance_log_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `maintenance_date` date NOT NULL,
  `downtime_started_at` datetime DEFAULT NULL,
  `resolved_at` datetime DEFAULT NULL,
  `maintenance_type` varchar(80) DEFAULT NULL,
  `maintenance_status` varchar(30) NOT NULL DEFAULT 'reported',
  `fault_type` varchar(120) DEFAULT NULL,
  `technician_user_id` int(11) DEFAULT NULL,
  `technician_name` varchar(150) DEFAULT NULL,
  `technician_contact` varchar(50) DEFAULT NULL,
  `repair_cost` decimal(12,2) DEFAULT NULL,
  `downtime_hours` decimal(10,2) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `requested_by_user_id` int(11) DEFAULT NULL,
  `work_done` text DEFAULT NULL,
  `follow_up_maintenance_date` date DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `resulting_condition_rate_id` int(11) DEFAULT NULL,
  `completed_by_user_id` int(11) DEFAULT NULL,
  `completed_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `asset_return` (
  `asset_return_id` int(10) UNSIGNED NOT NULL,
  `maintenance_log_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `issuance_id` int(11) NOT NULL,
  `accountability_document_id` int(11) DEFAULT NULL,
  `status` varchar(40) NOT NULL DEFAULT 'approved',
  `approved_by_user_id` int(11) DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `received_by_user_id` int(11) DEFAULT NULL,
  `received_at` datetime DEFAULT NULL,
  `received_location` varchar(255) DEFAULT NULL,
  `receipt_notes` text DEFAULT NULL,
  `inspection_assignment_id` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `asset_transfer_logs` (
  `asset_transfer_logs_id` int(11) NOT NULL,
  `transfer_date` datetime DEFAULT current_timestamp(),
  `remarks` text DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `transfer_from` int(11) DEFAULT NULL,
  `transfer_to` int(11) DEFAULT NULL,
  `approved_by` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `asset_transfer_request` (
  `transfer_request_id` bigint(20) UNSIGNED NOT NULL,
  `asset_id` int(11) NOT NULL,
  `requested_by` int(11) NOT NULL,
  `current_issuance_id` int(11) NOT NULL,
  `proposed_recipient_id` int(11) NOT NULL,
  `reason` text NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `open_asset_id` int(11) DEFAULT NULL,
  `reviewed_by` int(11) DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `review_remarks` text DEFAULT NULL,
  `completed_transfer_id` int(11) DEFAULT NULL,
  `completed_document_id` int(11) DEFAULT NULL,
  `completed_at` timestamp NULL DEFAULT NULL,
  `legacy_maintenance_log_id` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `audit_trail` (
  `audit_trail_id` int(11) NOT NULL,
  `action` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT current_timestamp(),
  `user_id` int(11) DEFAULT NULL,
  `details` longtext DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `classification` (
  `classification_id` int(11) NOT NULL,
  `classification_name` varchar(100) DEFAULT NULL,
  `classification_code` varchar(50) DEFAULT NULL,
  `standard_useful_life_years` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `condition_rate` (
  `condition_rate_id` int(11) NOT NULL,
  `condition_label` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `delivery` (
  `delivery_id` int(11) NOT NULL,
  `delivery_code` varchar(100) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `po_number` varchar(100) DEFAULT NULL,
  `invoice_number` varchar(100) DEFAULT NULL,
  `date_received` date DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `department` (
  `department_id` int(11) NOT NULL,
  `department_name` varchar(100) NOT NULL,
  `department_head` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `disposal` (
  `disposal_id` int(11) NOT NULL,
  `date_disposed` date DEFAULT NULL,
  `iirup_number` varchar(100) DEFAULT NULL,
  `appraised_value` decimal(15,2) DEFAULT NULL,
  `or_number` varchar(100) DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `disposal_type_id` int(11) DEFAULT NULL,
  `inventory_count_id` int(11) DEFAULT NULL,
  `finalized_by_user_id` int(11) DEFAULT NULL,
  `reference_number` varchar(150) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `method_details` text DEFAULT NULL,
  `sale_amount` decimal(15,2) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `disposal_case` (
  `disposal_case_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `source` varchar(60) NOT NULL DEFAULT 'manual',
  `source_reference_id` int(11) DEFAULT NULL,
  `recommended_by_user_id` int(11) DEFAULT NULL,
  `reviewed_by_user_id` int(11) DEFAULT NULL,
  `finalized_by_user_id` int(11) DEFAULT NULL,
  `reason` text DEFAULT NULL,
  `inspector_findings` text DEFAULT NULL,
  `validation_remarks` text DEFAULT NULL,
  `status` varchar(40) NOT NULL DEFAULT 'inspector_reviewed',
  `date_disposed` date DEFAULT NULL,
  `mode_of_disposal` varchar(100) DEFAULT NULL,
  `reference_number` varchar(150) DEFAULT NULL,
  `final_remarks` text DEFAULT NULL,
  `disposal_id` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `disposal_type` (
  `disposal_type_id` int(11) NOT NULL,
  `mode_of_disposal` varchar(100) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `fund_source` (
  `fund_source_id` int(10) UNSIGNED NOT NULL,
  `fund_code` varchar(10) NOT NULL,
  `fund_name` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inspection_assignment` (
  `inspection_assignment_id` int(11) NOT NULL,
  `inventory_count_id` int(11) DEFAULT NULL,
  `delivery_id` int(11) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `po_number` varchar(100) DEFAULT NULL,
  `inspection_scope` varchar(30) NOT NULL DEFAULT 'Asset',
  `asset_id` int(11) NOT NULL,
  `assigned_to_user_id` int(11) NOT NULL,
  `assigned_by_user_id` int(11) DEFAULT NULL,
  `assigned_date` datetime DEFAULT current_timestamp(),
  `reason_for_inspection` varchar(255) DEFAULT NULL,
  `priority` varchar(30) DEFAULT 'Normal',
  `status` varchar(30) DEFAULT 'Assigned',
  `clarification_reason` text DEFAULT NULL,
  `clarification_requested_by_user_id` int(11) DEFAULT NULL,
  `clarification_requested_at` datetime DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `inspection_record` (
  `inspection_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `inspector_user_id` int(11) NOT NULL,
  `inspection_assignment_id` int(11) DEFAULT NULL,
  `inspection_date` date NOT NULL,
  `observed_location` varchar(255) DEFAULT NULL,
  `observed_condition_rate_id` int(11) DEFAULT NULL,
  `identity_verified` tinyint(1) DEFAULT 0,
  `location_verified` tinyint(1) DEFAULT 0,
  `condition_verified` tinyint(1) DEFAULT 0,
  `findings` text NOT NULL,
  `remarks` text DEFAULT NULL,
  `inspection_status` varchar(30) DEFAULT 'Completed',
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `appraised_value` decimal(15,2) DEFAULT NULL,
  `unserviceable_reason` text DEFAULT NULL,
  `observed_location_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `inventory_count` (
  `inventory_count_id` int(11) NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `scanned_location_id` int(11) DEFAULT NULL,
  `observed_condition_rate_id` int(11) DEFAULT NULL,
  `scan_datetime` datetime DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `scanned_by_user_id` int(11) DEFAULT NULL,
  `inventory_session_helper_id` int(11) DEFAULT NULL,
  `qr_code_string` varchar(255) DEFAULT NULL,
  `scanned_at` datetime DEFAULT NULL,
  `is_duplicate` tinyint(1) DEFAULT 0,
  `is_location_match` tinyint(1) DEFAULT 1,
  `is_condition_match` tinyint(1) DEFAULT 1,
  `discrepancy_status` varchar(40) DEFAULT 'pending',
  `condition_verification_status` varchar(40) DEFAULT 'pending',
  `disposal_verification_status` varchar(40) DEFAULT 'pending',
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scanned_location_text` varchar(255) DEFAULT NULL,
  `discrepancy_verified_by_user_id` int(11) DEFAULT NULL,
  `condition_verified_by_user_id` int(11) DEFAULT NULL,
  `discrepancy_remarks` text DEFAULT NULL,
  `condition_verification_remarks` text DEFAULT NULL,
  `disposal_verification_remarks` text DEFAULT NULL,
  `disposal_verified_by_user_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `inventory_count_session` (
  `inventory_count_session_id` int(11) NOT NULL,
  `inventory_year` int(11) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `status_id` int(11) DEFAULT NULL,
  `started_by_user_id` int(11) DEFAULT NULL,
  `session_name` varchar(150) NOT NULL DEFAULT 'Inventory Session',
  `scope_type` varchar(50) DEFAULT 'office',
  `department_id` int(11) DEFAULT NULL,
  `created_by_user_id` int(11) NOT NULL,
  `assigned_clerk_user_id` int(11) DEFAULT NULL,
  `assigned_inspector_user_id` int(11) DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `ended_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scheduled_start_date` date DEFAULT NULL,
  `scheduled_end_date` date DEFAULT NULL,
  `parent_inventory_session_id` int(11) DEFAULT NULL,
  `revision_number` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `reopened_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `inventory_helper_invitation` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `office_id` int(11) NOT NULL,
  `helper_name` varchar(120) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `created_by_user_id` int(11) NOT NULL,
  `inventory_session_helper_id` int(11) DEFAULT NULL,
  `expires_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `revoked_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_helper_scope_member` (
  `inventory_session_helper_id` int(11) NOT NULL,
  `invitation_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_helper_session_scope` (
  `invitation_id` bigint(20) UNSIGNED NOT NULL,
  `scope_session_id` int(11) NOT NULL,
  `encrypted_qr` text NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_physical_verification` (
  `verification_id` bigint(20) UNSIGNED NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `result` varchar(20) NOT NULL,
  `observed_condition_rate_id` int(11) DEFAULT NULL,
  `observed_location` varchar(255) DEFAULT NULL,
  `accountability_findings` text DEFAULT NULL,
  `remarks` text NOT NULL,
  `recorded_by_user_id` int(11) NOT NULL,
  `recorded_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `custody_json` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_report_snapshots` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `revision_number` int(10) UNSIGNED NOT NULL,
  `report_type` varchar(40) NOT NULL,
  `created_by_user_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `payload` longtext NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_rescan` (
  `rescan_id` bigint(20) UNSIGNED NOT NULL,
  `inventory_count_id` int(11) NOT NULL,
  `open_inventory_count_id` int(11) DEFAULT NULL,
  `submitted_by_user_id` int(11) NOT NULL,
  `base_version` varchar(64) NOT NULL,
  `previous_observation` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`previous_observation`)),
  `corrected_observation` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`corrected_observation`)),
  `reason` text NOT NULL,
  `status` varchar(20) NOT NULL,
  `reviewed_by_user_id` int(11) DEFAULT NULL,
  `review_remarks` text DEFAULT NULL,
  `created_at` datetime NOT NULL,
  `reviewed_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_session_helper` (
  `inventory_session_helper_id` int(11) NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `helper_name` varchar(120) NOT NULL,
  `device_id` varchar(191) NOT NULL,
  `token_hash` char(64) NOT NULL,
  `last_seen_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `inventory_session_office` (
  `inventory_count_session_id` int(11) NOT NULL,
  `office_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_user_session_join` (
  `user_id` int(11) NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `inventory_year_count` (
  `inventory_year` int(10) UNSIGNED NOT NULL,
  `inventory_count_session_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `issuance` (
  `issuance_id` int(11) NOT NULL,
  `accountability_document_id` int(11) DEFAULT NULL,
  `date_issued` datetime DEFAULT current_timestamp(),
  `date_returned` date DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `transaction_type_id` int(11) DEFAULT NULL,
  `issued_condition_rate_id` int(11) DEFAULT NULL,
  `returned_condition_rate_id` int(11) DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `status_id` int(11) NOT NULL DEFAULT 4,
  `return_request_status` varchar(20) NOT NULL DEFAULT 'none',
  `return_request_remarks` text DEFAULT NULL,
  `return_requested_by_user_id` int(11) DEFAULT NULL,
  `return_requested_at` datetime DEFAULT NULL,
  `inspected_by_user_id` int(11) DEFAULT NULL,
  `inspected_at` datetime DEFAULT NULL,
  `inspection_remarks` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `issuance_form_snapshots` (
  `accountability_document_id` int(11) NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `lifecycle_notification` (
  `lifecycle_notification_id` bigint(20) UNSIGNED NOT NULL,
  `asset_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `fingerprint` varchar(64) NOT NULL,
  `revision` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `risk_level` varchar(40) NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `rules_json` text NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `lifecycle_rule_version` (
  `version` bigint(20) UNSIGNED NOT NULL,
  `parameters_json` text NOT NULL,
  `created_by` int(11) DEFAULT NULL,
  `reason` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `location` (
  `location_id` int(11) NOT NULL,
  `location_name` varchar(100) DEFAULT NULL,
  `room_name` varchar(100) DEFAULT NULL,
  `building` varchar(100) DEFAULT NULL,
  `office_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `migrations` (
  `id` int(10) UNSIGNED NOT NULL,
  `migration` varchar(255) NOT NULL,
  `batch` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `notification` (
  `notification_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `title` varchar(100) NOT NULL,
  `message` text NOT NULL,
  `is_read` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `office` (
  `office_id` int(11) NOT NULL,
  `office_name` varchar(100) NOT NULL,
  `head_of_office` int(11) DEFAULT NULL,
  `department_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `report_inspection_assignment` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `report_id` bigint(20) UNSIGNED NOT NULL,
  `inspection_assignment_id` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `return_receipts` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `asset_return_id` int(10) UNSIGNED NOT NULL,
  `maintenance_log_id` int(11) NOT NULL,
  `receipt_number` varchar(40) NOT NULL,
  `ics_number` varchar(255) NOT NULL,
  `end_user` varchar(255) NOT NULL,
  `property_number` varchar(255) DEFAULT NULL,
  `receipt_date` date NOT NULL,
  `payload` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `return_receipt_sequences` (
  `year` int(10) UNSIGNED NOT NULL,
  `last_number` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `scanner_api_token` (
  `token_hash` char(64) NOT NULL,
  `user_id` int(11) NOT NULL,
  `expires_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `status` (
  `status_id` int(11) NOT NULL,
  `status_label` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `supplier` (
  `supplier_id` int(11) NOT NULL,
  `supplier_name` varchar(255) NOT NULL,
  `address` text DEFAULT NULL,
  `contact_number` varchar(50) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `system_settings` (
  `setting_key` varchar(100) NOT NULL,
  `setting_value` text DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `transaction_type` (
  `transaction_type_id` int(11) NOT NULL,
  `type_name` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `unit_of_measure` (
  `unit_of_measure_id` int(10) UNSIGNED NOT NULL,
  `unit_name` varchar(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `unserviceable_asset_flag` (
  `flag_id` int(10) UNSIGNED NOT NULL,
  `parent_flag_id` int(10) UNSIGNED DEFAULT NULL,
  `asset_id` int(11) NOT NULL,
  `active_asset_id` int(11) DEFAULT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `flagged_by_user_id` int(11) NOT NULL,
  `source_type` varchar(60) NOT NULL DEFAULT 'clerk_flag',
  `source_id` int(11) DEFAULT NULL,
  `observed_location` varchar(255) NOT NULL,
  `reason` text NOT NULL,
  `status` varchar(40) NOT NULL DEFAULT 'reported',
  `inspection_assignment_id` int(11) DEFAULT NULL,
  `disposal_case_id` int(11) DEFAULT NULL,
  `reviewed_by_user_id` int(11) DEFAULT NULL,
  `outcome` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `unserviceable_reports` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `report_number` varchar(255) NOT NULL,
  `created_by` int(11) NOT NULL,
  `status` varchar(255) NOT NULL DEFAULT 'draft',
  `version` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `unserviceable_report_versions` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `report_id` bigint(20) UNSIGNED NOT NULL,
  `version` int(10) UNSIGNED NOT NULL,
  `actor_id` int(11) NOT NULL,
  `action` varchar(255) NOT NULL,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user` (
  `user_id` int(11) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `middle_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `position` varchar(100) DEFAULT NULL,
  `technician_specialization` varchar(20) DEFAULT NULL,
  `contact_number` varchar(20) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `user_type_id` int(11) DEFAULT NULL,
  `status_id` int(11) DEFAULT 16,
  `office_id` int(11) DEFAULT NULL,
  `department_id` int(11) DEFAULT NULL,
  `profile_image` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `user_feature_permission` (
  `user_id` int(11) NOT NULL,
  `page` varchar(80) NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `user_type` (
  `user_type_id` int(11) NOT NULL,
  `role` varchar(50) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `user_type_feature_permission` (
  `user_type_id` int(11) NOT NULL,
  `page` varchar(80) NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

ALTER TABLE `accountability_document`
  ADD PRIMARY KEY (`accountability_document_id`),
  ADD UNIQUE KEY `uq_acc_doc_type_number` (`reference_type`,`accountability_reference_number`),
  ADD KEY `idx_acc_doc_issued_to_user` (`issued_to_user_id`),
  ADD KEY `idx_acc_doc_issued_by_user` (`issued_by_user_id`);

ALTER TABLE `article`
  ADD PRIMARY KEY (`article_id`),
  ADD KEY `idx_article_classification` (`classification_id`),
  ADD KEY `idx_article_name` (`article_name`);

ALTER TABLE `asset`
  ADD PRIMARY KEY (`asset_id`),
  ADD UNIQUE KEY `property_number` (`property_number`),
  ADD UNIQUE KEY `uq_asset_serial_number` (`serial_number`),
  ADD KEY `location_id` (`location_id`),
  ADD KEY `status_id` (`status_id`),
  ADD KEY `office_id` (`office_id`),
  ADD KEY `supplier_id` (`supplier_id`),
  ADD KEY `condition_rate_id` (`condition_rate_id`),
  ADD KEY `idx_asset_batch_id` (`asset_batch_id`),
  ADD KEY `idx_asset_classification_id` (`classification_id`),
  ADD KEY `idx_asset_article` (`article_id`),
  ADD KEY `idx_asset_fund_source` (`fund_source`),
  ADD KEY `idx_asset_unit_of_measure` (`unit_of_measure_id`),
  ADD KEY `fk_final_875cafd7987d2b2a905a` (`registration_requested_by_user_id`);

ALTER TABLE `asset_batch`
  ADD PRIMARY KEY (`asset_batch_id`),
  ADD UNIQUE KEY `uq_asset_batch_code` (`batch_code`),
  ADD KEY `idx_asset_batch_delivery` (`delivery_id`),
  ADD KEY `idx_asset_batch_classification_id_direct` (`classification_id`),
  ADD KEY `idx_asset_batch_article` (`article_id`),
  ADD KEY `idx_asset_batch_fund_source` (`fund_source`),
  ADD KEY `idx_asset_batch_unit_of_measure` (`unit_of_measure_id`);

ALTER TABLE `asset_component`
  ADD PRIMARY KEY (`asset_component_id`),
  ADD KEY `idx_asset_component_asset` (`asset_id`);

ALTER TABLE `asset_disposal_plan`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `asset_disposal_plan_source_type_source_id_unique` (`source_type`,`source_id`),
  ADD KEY `fk_final_60350e50043090f263da` (`asset_id`),
  ADD KEY `fk_final_a5f2a77d2a917d409d91` (`recorded_by`);

ALTER TABLE `asset_lifecycle_assessment`
  ADD PRIMARY KEY (`asset_id`),
  ADD KEY `idx_rrl_risk` (`risk_level`),
  ADD KEY `idx_rrl_life_percent` (`life_percent`),
  ADD KEY `fk_final_3dfde4e8f684e97c1b17` (`condition_rate_id`),
  ADD KEY `fk_final_4e62a88072d71e54a7d5` (`status_id`);

ALTER TABLE `asset_lifecycle_review`
  ADD PRIMARY KEY (`review_id`),
  ADD UNIQUE KEY `asset_lifecycle_review_submission_key_unique` (`submission_key`),
  ADD KEY `asset_lifecycle_review_asset_id_review_id_index` (`asset_id`,`review_id`),
  ADD KEY `asset_lifecycle_review_reviewed_by_next_review_date_index` (`reviewed_by`,`next_review_date`),
  ADD KEY `fk_final_a16a46d011ffde68d312` (`inspection_assignment_id`),
  ADD KEY `fk_final_d587db41df406e4bbc7f` (`disposal_case_id`);

ALTER TABLE `asset_maintenance_log`
  ADD PRIMARY KEY (`maintenance_log_id`),
  ADD KEY `idx_aml_asset_date` (`asset_id`,`maintenance_date`),
  ADD KEY `idx_aml_asset_fault` (`asset_id`,`fault_type`),
  ADD KEY `idx_aml_technician_user` (`technician_user_id`),
  ADD KEY `idx_aml_requested_by_user` (`requested_by_user_id`),
  ADD KEY `fk_final_1b1a85ae78074fada909` (`resulting_condition_rate_id`),
  ADD KEY `fk_final_878dc413c658d4b39a06` (`completed_by_user_id`);

ALTER TABLE `asset_return`
  ADD PRIMARY KEY (`asset_return_id`),
  ADD UNIQUE KEY `asset_return_maintenance_log_id_unique` (`maintenance_log_id`),
  ADD UNIQUE KEY `asset_return_inspection_assignment_id_unique` (`inspection_assignment_id`),
  ADD KEY `asset_return_asset_id_index` (`asset_id`),
  ADD KEY `asset_return_status_index` (`status`),
  ADD KEY `fk_final_218c56d754b30c2f5e57` (`issuance_id`),
  ADD KEY `fk_final_aef7e65b4e0e81ff5d75` (`accountability_document_id`),
  ADD KEY `fk_final_c5d0e474e35e0a06819a` (`approved_by_user_id`),
  ADD KEY `fk_final_eaf14730dcb8c50c260a` (`received_by_user_id`);

ALTER TABLE `asset_transfer_logs`
  ADD PRIMARY KEY (`asset_transfer_logs_id`),
  ADD KEY `asset_id` (`asset_id`),
  ADD KEY `fk_final_0d85ea9fdb3e21790789` (`transfer_from`),
  ADD KEY `fk_final_5a13f59edc7fff3e77f3` (`transfer_to`),
  ADD KEY `fk_final_5193e42782e4425fe6fc` (`approved_by`);

ALTER TABLE `asset_transfer_request`
  ADD PRIMARY KEY (`transfer_request_id`),
  ADD UNIQUE KEY `asset_transfer_request_open_asset_id_unique` (`open_asset_id`),
  ADD UNIQUE KEY `asset_transfer_request_completed_transfer_id_unique` (`completed_transfer_id`),
  ADD UNIQUE KEY `asset_transfer_request_legacy_maintenance_log_id_unique` (`legacy_maintenance_log_id`),
  ADD KEY `asset_transfer_request_asset_id_index` (`asset_id`),
  ADD KEY `asset_transfer_request_requested_by_index` (`requested_by`),
  ADD KEY `asset_transfer_request_proposed_recipient_id_index` (`proposed_recipient_id`),
  ADD KEY `asset_transfer_request_status_index` (`status`),
  ADD KEY `fk_final_b0a23e0b4ecdb7d85f7b` (`current_issuance_id`),
  ADD KEY `fk_final_7a1b696ee2f7d3f485bb` (`reviewed_by`),
  ADD KEY `fk_final_ccffbcc2601a7e22f5c3` (`completed_document_id`);

ALTER TABLE `audit_trail`
  ADD PRIMARY KEY (`audit_trail_id`),
  ADD KEY `user_id` (`user_id`);

ALTER TABLE `classification`
  ADD PRIMARY KEY (`classification_id`);

ALTER TABLE `condition_rate`
  ADD PRIMARY KEY (`condition_rate_id`);

ALTER TABLE `delivery`
  ADD PRIMARY KEY (`delivery_id`),
  ADD UNIQUE KEY `uq_delivery_code` (`delivery_code`),
  ADD KEY `idx_delivery_supplier` (`supplier_id`);

ALTER TABLE `department`
  ADD PRIMARY KEY (`department_id`),
  ADD KEY `fk_dept_head` (`department_head`);

ALTER TABLE `disposal`
  ADD PRIMARY KEY (`disposal_id`),
  ADD KEY `idx_disposal_asset` (`asset_id`),
  ADD KEY `idx_disposal_inventory_count` (`inventory_count_id`),
  ADD KEY `idx_disposal_type` (`disposal_type_id`),
  ADD KEY `fk_final_eae5070540fee2deee7a` (`finalized_by_user_id`);

ALTER TABLE `disposal_case`
  ADD PRIMARY KEY (`disposal_case_id`),
  ADD KEY `idx_disposal_case_asset` (`asset_id`),
  ADD KEY `idx_disposal_case_status` (`status`),
  ADD KEY `idx_disposal_case_source` (`source`,`source_reference_id`),
  ADD KEY `fk_final_3518bcafa26865080869` (`recommended_by_user_id`),
  ADD KEY `fk_final_cf13d068ba103a45e605` (`reviewed_by_user_id`),
  ADD KEY `fk_final_1d0f2610985e3ad56727` (`finalized_by_user_id`),
  ADD KEY `fk_final_4ee9cfd92487df2c7ae1` (`disposal_id`);

ALTER TABLE `disposal_type`
  ADD PRIMARY KEY (`disposal_type_id`);

ALTER TABLE `fund_source`
  ADD PRIMARY KEY (`fund_source_id`),
  ADD UNIQUE KEY `fund_source_fund_code_unique` (`fund_code`);

ALTER TABLE `inspection_assignment`
  ADD PRIMARY KEY (`inspection_assignment_id`),
  ADD KEY `idx_inspection_assignment_asset` (`asset_id`),
  ADD KEY `idx_inspection_assignment_inspector` (`assigned_to_user_id`),
  ADD KEY `idx_inspection_assignment_status` (`status`),
  ADD KEY `inspection_assignment_inventory_count_id_index` (`inventory_count_id`),
  ADD KEY `inspection_assignment_delivery_id_index` (`delivery_id`),
  ADD KEY `inspection_assignment_supplier_id_index` (`supplier_id`),
  ADD KEY `inspection_assignment_po_number_index` (`po_number`),
  ADD KEY `fk_final_44420747c6eabde528ba` (`assigned_by_user_id`),
  ADD KEY `fk_final_56c7bf1b69ac53a93d85` (`clarification_requested_by_user_id`);

ALTER TABLE `inspection_record`
  ADD PRIMARY KEY (`inspection_id`),
  ADD KEY `idx_inspection_record_asset` (`asset_id`),
  ADD KEY `idx_inspection_record_inspector` (`inspector_user_id`),
  ADD KEY `idx_inspection_record_assignment` (`inspection_assignment_id`),
  ADD KEY `fk_final_fd798de344948f3a2fc0` (`observed_condition_rate_id`),
  ADD KEY `idx_inspection_record_observed_location` (`observed_location_id`);

ALTER TABLE `inventory_count`
  ADD PRIMARY KEY (`inventory_count_id`),
  ADD UNIQUE KEY `unique_session_asset` (`inventory_count_session_id`,`asset_id`),
  ADD KEY `fk_ic_asset` (`asset_id`),
  ADD KEY `fk_ic_location` (`scanned_location_id`),
  ADD KEY `fk_ic_condition` (`observed_condition_rate_id`),
  ADD KEY `fk_ic_user` (`scanned_by_user_id`),
  ADD KEY `fk_final_c42c16d239589d4949f6` (`inventory_session_helper_id`),
  ADD KEY `fk_final_a35eb2f94038eb6f3f3b` (`discrepancy_verified_by_user_id`),
  ADD KEY `fk_final_e9f77980b554700d3b46` (`condition_verified_by_user_id`),
  ADD KEY `fk_final_d47d05b4c2da47fb5317` (`disposal_verified_by_user_id`);

ALTER TABLE `inventory_count_session`
  ADD PRIMARY KEY (`inventory_count_session_id`),
  ADD KEY `idx_ics_status_id` (`status_id`),
  ADD KEY `idx_ics_started_by_user_id` (`started_by_user_id`),
  ADD KEY `inventory_count_session_parent_inventory_session_id_index` (`parent_inventory_session_id`),
  ADD KEY `fk_final_e15ab7b5abcfc239361f` (`created_by_user_id`),
  ADD KEY `fk_final_5e75ef144d53bd7f3d86` (`assigned_clerk_user_id`),
  ADD KEY `fk_final_819b091e87cb7d03fcda` (`assigned_inspector_user_id`),
  ADD KEY `fk_session_scope_department` (`department_id`);

ALTER TABLE `inventory_helper_invitation`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `inventory_helper_invitation_token_hash_unique` (`token_hash`),
  ADD UNIQUE KEY `inventory_helper_invitation_inventory_session_helper_id_unique` (`inventory_session_helper_id`),
  ADD KEY `inventory_helper_invitation_inventory_count_session_id_index` (`inventory_count_session_id`),
  ADD KEY `fk_final_961ed854f5234263afad` (`office_id`),
  ADD KEY `fk_final_4a99c8b6b4b4106d7188` (`created_by_user_id`);

ALTER TABLE `inventory_helper_scope_member`
  ADD PRIMARY KEY (`inventory_session_helper_id`),
  ADD KEY `inventory_helper_scope_member_invitation_id_index` (`invitation_id`);

ALTER TABLE `inventory_helper_session_scope`
  ADD PRIMARY KEY (`invitation_id`),
  ADD KEY `inventory_helper_session_scope_scope_session_id_index` (`scope_session_id`);

ALTER TABLE `inventory_physical_verification`
  ADD PRIMARY KEY (`verification_id`),
  ADD KEY `physical_verification_lookup` (`inventory_count_session_id`,`asset_id`,`verification_id`),
  ADD KEY `fk_final_ed76338fd8a1bfc5c06f` (`asset_id`),
  ADD KEY `fk_final_72317657c7d9b97927fb` (`observed_condition_rate_id`),
  ADD KEY `fk_final_6e3c7269d202176a34bf` (`recorded_by_user_id`);

ALTER TABLE `inventory_report_snapshots`
  ADD PRIMARY KEY (`id`),
  ADD KEY `inventory_report_snapshots_inventory_count_session_id_index` (`inventory_count_session_id`),
  ADD KEY `fk_final_bdc3f47cebed4271efaa` (`created_by_user_id`);

ALTER TABLE `inventory_rescan`
  ADD PRIMARY KEY (`rescan_id`),
  ADD UNIQUE KEY `inventory_rescan_open_inventory_count_id_unique` (`open_inventory_count_id`),
  ADD KEY `inventory_rescan_inventory_count_id_rescan_id_index` (`inventory_count_id`,`rescan_id`),
  ADD KEY `inventory_rescan_status_rescan_id_index` (`status`,`rescan_id`),
  ADD KEY `inventory_rescan_submitted_by_user_id_foreign` (`submitted_by_user_id`),
  ADD KEY `inventory_rescan_reviewed_by_user_id_foreign` (`reviewed_by_user_id`);

ALTER TABLE `inventory_session_helper`
  ADD PRIMARY KEY (`inventory_session_helper_id`),
  ADD UNIQUE KEY `uniq_inventory_helper_device` (`inventory_count_session_id`,`device_id`),
  ADD KEY `idx_inventory_helper_session` (`inventory_count_session_id`),
  ADD KEY `idx_inventory_helper_token` (`token_hash`);

ALTER TABLE `inventory_session_office`
  ADD PRIMARY KEY (`inventory_count_session_id`,`office_id`),
  ADD KEY `fk_session_office_office` (`office_id`);

ALTER TABLE `inventory_user_session_join`
  ADD PRIMARY KEY (`user_id`),
  ADD KEY `idx_inventory_user_session_join_session` (`inventory_count_session_id`);

ALTER TABLE `inventory_year_count`
  ADD PRIMARY KEY (`inventory_year`),
  ADD UNIQUE KEY `inventory_year_count_inventory_count_session_id_unique` (`inventory_count_session_id`);

ALTER TABLE `issuance`
  ADD PRIMARY KEY (`issuance_id`),
  ADD KEY `asset_id` (`asset_id`),
  ADD KEY `fk_trans_type` (`transaction_type_id`),
  ADD KEY `fk_issuance_issued_condition` (`issued_condition_rate_id`),
  ADD KEY `fk_issuance_returned_condition` (`returned_condition_rate_id`),
  ADD KEY `fk_issuance_status` (`status_id`),
  ADD KEY `idx_issuance_acc_doc_id` (`accountability_document_id`),
  ADD KEY `fk_final_175a82f8937bdcad1d33` (`return_requested_by_user_id`),
  ADD KEY `fk_final_2d9c0022d6250b7f5d46` (`inspected_by_user_id`);

ALTER TABLE `issuance_form_snapshots`
  ADD PRIMARY KEY (`accountability_document_id`);

ALTER TABLE `lifecycle_notification`
  ADD PRIMARY KEY (`lifecycle_notification_id`),
  ADD UNIQUE KEY `lifecycle_notification_asset_id_user_id_unique` (`asset_id`,`user_id`),
  ADD KEY `lifecycle_notification_user_id_active_index` (`user_id`,`active`);

ALTER TABLE `lifecycle_rule_version`
  ADD PRIMARY KEY (`version`),
  ADD KEY `fk_final_61feaf19ae51741cf084` (`created_by`);

ALTER TABLE `location`
  ADD PRIMARY KEY (`location_id`),
  ADD KEY `idx_location_office_id` (`office_id`);

ALTER TABLE `migrations`
  ADD PRIMARY KEY (`id`);

ALTER TABLE `notification`
  ADD PRIMARY KEY (`notification_id`),
  ADD KEY `fk_notif_user` (`user_id`);

ALTER TABLE `office`
  ADD PRIMARY KEY (`office_id`),
  ADD KEY `fk_office_department` (`department_id`),
  ADD KEY `fk_office_head` (`head_of_office`);

ALTER TABLE `report_inspection_assignment`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `report_inspection_assignment_inspection_assignment_id_unique` (`inspection_assignment_id`),
  ADD KEY `report_inspection_assignment_report_id_index` (`report_id`);

ALTER TABLE `return_receipts`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `return_receipts_asset_return_id_unique` (`asset_return_id`),
  ADD UNIQUE KEY `return_receipts_maintenance_log_id_unique` (`maintenance_log_id`),
  ADD UNIQUE KEY `return_receipts_receipt_number_unique` (`receipt_number`),
  ADD KEY `return_receipts_ics_number_index` (`ics_number`),
  ADD KEY `return_receipts_end_user_index` (`end_user`),
  ADD KEY `return_receipts_receipt_date_index` (`receipt_date`);

ALTER TABLE `return_receipt_sequences`
  ADD PRIMARY KEY (`year`);

ALTER TABLE `scanner_api_token`
  ADD PRIMARY KEY (`token_hash`),
  ADD KEY `idx_scanner_api_token_user` (`user_id`),
  ADD KEY `idx_scanner_api_token_expires` (`expires_at`);

ALTER TABLE `status`
  ADD PRIMARY KEY (`status_id`);

ALTER TABLE `supplier`
  ADD PRIMARY KEY (`supplier_id`);

ALTER TABLE `system_settings`
  ADD PRIMARY KEY (`setting_key`);

ALTER TABLE `transaction_type`
  ADD PRIMARY KEY (`transaction_type_id`);

ALTER TABLE `unit_of_measure`
  ADD PRIMARY KEY (`unit_of_measure_id`),
  ADD UNIQUE KEY `unit_of_measure_unit_name_unique` (`unit_name`);

ALTER TABLE `unserviceable_asset_flag`
  ADD PRIMARY KEY (`flag_id`),
  ADD UNIQUE KEY `unserviceable_asset_flag_active_asset_id_unique` (`active_asset_id`),
  ADD KEY `unserviceable_flag_inventory_status` (`inventory_count_session_id`,`status`),
  ADD KEY `unserviceable_asset_flag_asset_id_foreign` (`asset_id`),
  ADD KEY `unserviceable_asset_flag_parent_flag_id_foreign` (`parent_flag_id`),
  ADD KEY `unserviceable_asset_flag_flagged_by_user_id_foreign` (`flagged_by_user_id`),
  ADD KEY `unserviceable_asset_flag_inspection_assignment_id_foreign` (`inspection_assignment_id`),
  ADD KEY `unserviceable_asset_flag_disposal_case_id_foreign` (`disposal_case_id`),
  ADD KEY `unserviceable_asset_flag_reviewed_by_user_id_foreign` (`reviewed_by_user_id`);

ALTER TABLE `unserviceable_reports`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unserviceable_reports_report_number_unique` (`report_number`),
  ADD KEY `fk_final_e381b1070affc50428e4` (`created_by`);

ALTER TABLE `unserviceable_report_versions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unserviceable_report_versions_report_id_version_unique` (`report_id`,`version`),
  ADD KEY `fk_final_eb90eecf1ee0ccc8fbe2` (`actor_id`);

ALTER TABLE `user`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD KEY `user_type_id` (`user_type_id`),
  ADD KEY `office_id` (`office_id`),
  ADD KEY `fk_user_department` (`department_id`),
  ADD KEY `fk_user_status` (`status_id`);

ALTER TABLE `user_feature_permission`
  ADD PRIMARY KEY (`user_id`,`page`),
  ADD KEY `idx_user_feature_permission_user` (`user_id`);

ALTER TABLE `user_type`
  ADD PRIMARY KEY (`user_type_id`);

ALTER TABLE `user_type_feature_permission`
  ADD PRIMARY KEY (`user_type_id`,`page`),
  ADD KEY `idx_user_type_feature_permission_role` (`user_type_id`);

ALTER TABLE `accountability_document`
  MODIFY `accountability_document_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=26;

ALTER TABLE `article`
  MODIFY `article_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

ALTER TABLE `asset`
  MODIFY `asset_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=103;

ALTER TABLE `asset_batch`
  MODIFY `asset_batch_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=29;

ALTER TABLE `asset_component`
  MODIFY `asset_component_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

ALTER TABLE `asset_disposal_plan`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

ALTER TABLE `asset_lifecycle_review`
  MODIFY `review_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

ALTER TABLE `asset_maintenance_log`
  MODIFY `maintenance_log_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=16;

ALTER TABLE `asset_return`
  MODIFY `asset_return_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

ALTER TABLE `asset_transfer_logs`
  MODIFY `asset_transfer_logs_id` int(11) NOT NULL AUTO_INCREMENT;

ALTER TABLE `asset_transfer_request`
  MODIFY `transfer_request_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

ALTER TABLE `audit_trail`
  MODIFY `audit_trail_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=74;

ALTER TABLE `classification`
  MODIFY `classification_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=14;

ALTER TABLE `condition_rate`
  MODIFY `condition_rate_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

ALTER TABLE `delivery`
  MODIFY `delivery_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

ALTER TABLE `department`
  MODIFY `department_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

ALTER TABLE `disposal`
  MODIFY `disposal_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

ALTER TABLE `disposal_case`
  MODIFY `disposal_case_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

ALTER TABLE `disposal_type`
  MODIFY `disposal_type_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

ALTER TABLE `fund_source`
  MODIFY `fund_source_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

ALTER TABLE `inspection_assignment`
  MODIFY `inspection_assignment_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=20;

ALTER TABLE `inspection_record`
  MODIFY `inspection_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=17;

ALTER TABLE `inventory_count`
  MODIFY `inventory_count_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=20;

ALTER TABLE `inventory_count_session`
  MODIFY `inventory_count_session_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

ALTER TABLE `inventory_helper_invitation`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

ALTER TABLE `inventory_physical_verification`
  MODIFY `verification_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

ALTER TABLE `inventory_report_snapshots`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

ALTER TABLE `inventory_rescan`
  MODIFY `rescan_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

ALTER TABLE `inventory_session_helper`
  MODIFY `inventory_session_helper_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

ALTER TABLE `issuance`
  MODIFY `issuance_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=30;

ALTER TABLE `lifecycle_notification`
  MODIFY `lifecycle_notification_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=60;

ALTER TABLE `lifecycle_rule_version`
  MODIFY `version` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

ALTER TABLE `location`
  MODIFY `location_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=17;

ALTER TABLE `migrations`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=14;

ALTER TABLE `notification`
  MODIFY `notification_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=121;

ALTER TABLE `office`
  MODIFY `office_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=16;

ALTER TABLE `report_inspection_assignment`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

ALTER TABLE `return_receipts`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

ALTER TABLE `status`
  MODIFY `status_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

ALTER TABLE `supplier`
  MODIFY `supplier_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

ALTER TABLE `transaction_type`
  MODIFY `transaction_type_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

ALTER TABLE `unit_of_measure`
  MODIFY `unit_of_measure_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

ALTER TABLE `unserviceable_asset_flag`
  MODIFY `flag_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

ALTER TABLE `unserviceable_reports`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

ALTER TABLE `unserviceable_report_versions`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

ALTER TABLE `user`
  MODIFY `user_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=34;

ALTER TABLE `user_type`
  MODIFY `user_type_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

ALTER TABLE `accountability_document`
  ADD CONSTRAINT `fk_acc_doc_issued_by_user` FOREIGN KEY (`issued_by_user_id`) REFERENCES `user` (`user_id`),
  ADD CONSTRAINT `fk_acc_doc_issued_to_user` FOREIGN KEY (`issued_to_user_id`) REFERENCES `user` (`user_id`);

ALTER TABLE `article`
  ADD CONSTRAINT `fk_article_classification` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`);

ALTER TABLE `asset`
  ADD CONSTRAINT `asset_ibfk_2` FOREIGN KEY (`location_id`) REFERENCES `location` (`location_id`),
  ADD CONSTRAINT `asset_ibfk_3` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  ADD CONSTRAINT `asset_ibfk_4` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`),
  ADD CONSTRAINT `asset_ibfk_6` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`),
  ADD CONSTRAINT `asset_ibfk_7` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  ADD CONSTRAINT `fk_asset_article` FOREIGN KEY (`article_id`) REFERENCES `article` (`article_id`),
  ADD CONSTRAINT `fk_asset_batch` FOREIGN KEY (`asset_batch_id`) REFERENCES `asset_batch` (`asset_batch_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_asset_classification_direct` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_34290ffef64e3ff3077d` FOREIGN KEY (`unit_of_measure_id`) REFERENCES `unit_of_measure` (`unit_of_measure_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_3eb8366409e3eb107044` FOREIGN KEY (`fund_source`) REFERENCES `fund_source` (`fund_code`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_875cafd7987d2b2a905a` FOREIGN KEY (`registration_requested_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_batch`
  ADD CONSTRAINT `fk_asset_batch_article` FOREIGN KEY (`article_id`) REFERENCES `article` (`article_id`),
  ADD CONSTRAINT `fk_asset_batch_classification_direct` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_asset_batch_delivery` FOREIGN KEY (`delivery_id`) REFERENCES `delivery` (`delivery_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_7953f47cd948ddc05f0b` FOREIGN KEY (`fund_source`) REFERENCES `fund_source` (`fund_code`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_b9aa84aef2258c2c33f9` FOREIGN KEY (`unit_of_measure_id`) REFERENCES `unit_of_measure` (`unit_of_measure_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_component`
  ADD CONSTRAINT `fk_asset_component_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE;

ALTER TABLE `asset_disposal_plan`
  ADD CONSTRAINT `fk_final_60350e50043090f263da` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_a5f2a77d2a917d409d91` FOREIGN KEY (`recorded_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_lifecycle_assessment`
  ADD CONSTRAINT `fk_final_3dfde4e8f684e97c1b17` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_4e62a88072d71e54a7d5` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_rrl_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE;

ALTER TABLE `asset_lifecycle_review`
  ADD CONSTRAINT `fk_final_a16a46d011ffde68d312` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_cf94ed1ac34fa92d84a3` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_d587db41df406e4bbc7f` FOREIGN KEY (`disposal_case_id`) REFERENCES `disposal_case` (`disposal_case_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_d755e44a11675048d85e` FOREIGN KEY (`reviewed_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_maintenance_log`
  ADD CONSTRAINT `fk_aml_requested_by_user` FOREIGN KEY (`requested_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_asset_maintenance_log_technician_user` FOREIGN KEY (`technician_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_1b1a85ae78074fada909` FOREIGN KEY (`resulting_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_3228d51bb9e06c8d4b6a` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_878dc413c658d4b39a06` FOREIGN KEY (`completed_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_return`
  ADD CONSTRAINT `fk_final_218c56d754b30c2f5e57` FOREIGN KEY (`issuance_id`) REFERENCES `issuance` (`issuance_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_aef7e65b4e0e81ff5d75` FOREIGN KEY (`accountability_document_id`) REFERENCES `accountability_document` (`accountability_document_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_c5d0e474e35e0a06819a` FOREIGN KEY (`approved_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_c66ec08a89ed0d31b25c` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_dbb24df4b0679c9735f1` FOREIGN KEY (`maintenance_log_id`) REFERENCES `asset_maintenance_log` (`maintenance_log_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_e5b426ea4ea223eda3ce` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_eaf14730dcb8c50c260a` FOREIGN KEY (`received_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_transfer_logs`
  ADD CONSTRAINT `asset_transfer_logs_ibfk_1` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`),
  ADD CONSTRAINT `fk_final_0d85ea9fdb3e21790789` FOREIGN KEY (`transfer_from`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_5193e42782e4425fe6fc` FOREIGN KEY (`approved_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_5a13f59edc7fff3e77f3` FOREIGN KEY (`transfer_to`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `asset_transfer_request`
  ADD CONSTRAINT `fk_final_6be7ba90536b07f56193` FOREIGN KEY (`proposed_recipient_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_7a1b696ee2f7d3f485bb` FOREIGN KEY (`reviewed_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_7c2c0d7318306bd51127` FOREIGN KEY (`requested_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_b0a23e0b4ecdb7d85f7b` FOREIGN KEY (`current_issuance_id`) REFERENCES `issuance` (`issuance_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_b253421084f0a25660ce` FOREIGN KEY (`completed_transfer_id`) REFERENCES `asset_transfer_logs` (`asset_transfer_logs_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_b292d72bb64460bb3495` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_c687fca27f9c5983b739` FOREIGN KEY (`open_asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_ccffbcc2601a7e22f5c3` FOREIGN KEY (`completed_document_id`) REFERENCES `accountability_document` (`accountability_document_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_ec3f34e5de2ecb9139d3` FOREIGN KEY (`legacy_maintenance_log_id`) REFERENCES `asset_maintenance_log` (`maintenance_log_id`) ON UPDATE CASCADE;

ALTER TABLE `audit_trail`
  ADD CONSTRAINT `audit_trail_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`);

ALTER TABLE `delivery`
  ADD CONSTRAINT `fk_delivery_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `department`
  ADD CONSTRAINT `fk_dept_head` FOREIGN KEY (`department_head`) REFERENCES `user` (`user_id`) ON DELETE SET NULL;

ALTER TABLE `disposal`
  ADD CONSTRAINT `fk_final_371d60cbf8a932c27c37` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_5c88197a25896bc3d973` FOREIGN KEY (`inventory_count_id`) REFERENCES `inventory_count` (`inventory_count_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_6f24934a5978eb611c25` FOREIGN KEY (`disposal_type_id`) REFERENCES `disposal_type` (`disposal_type_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_eae5070540fee2deee7a` FOREIGN KEY (`finalized_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `disposal_case`
  ADD CONSTRAINT `fk_final_1d0f2610985e3ad56727` FOREIGN KEY (`finalized_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_3518bcafa26865080869` FOREIGN KEY (`recommended_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_4ee9cfd92487df2c7ae1` FOREIGN KEY (`disposal_id`) REFERENCES `disposal` (`disposal_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_67a7dd5b86ba502128fb` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_cf13d068ba103a45e605` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `inspection_assignment`
  ADD CONSTRAINT `fk_final_0720cbf89f97ad97d050` FOREIGN KEY (`delivery_id`) REFERENCES `delivery` (`delivery_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_44420747c6eabde528ba` FOREIGN KEY (`assigned_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_5455712d6b02069a1659` FOREIGN KEY (`inventory_count_id`) REFERENCES `inventory_count` (`inventory_count_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_56c7bf1b69ac53a93d85` FOREIGN KEY (`clarification_requested_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_57ef47bd1d766dd36e2b` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_cc245de99144d0f098b1` FOREIGN KEY (`assigned_to_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_f8ebc6c5d70351e66312` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`) ON UPDATE CASCADE;

ALTER TABLE `inspection_record`
  ADD CONSTRAINT `fk_final_14ffc56e245a806adddf` FOREIGN KEY (`inspector_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_6bdd4d3c84466d6789fe` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_c8d7247960f91a5df8d8` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_fd798de344948f3a2fc0` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_inspection_record_observed_location` FOREIGN KEY (`observed_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `inventory_count`
  ADD CONSTRAINT `fk_final_260f425ed10146160484` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_2c960a4bf542f4519947` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_a35eb2f94038eb6f3f3b` FOREIGN KEY (`discrepancy_verified_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_c42c16d239589d4949f6` FOREIGN KEY (`inventory_session_helper_id`) REFERENCES `inventory_session_helper` (`inventory_session_helper_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_d47d05b4c2da47fb5317` FOREIGN KEY (`disposal_verified_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_e9f77980b554700d3b46` FOREIGN KEY (`condition_verified_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_ic_condition` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_ic_location` FOREIGN KEY (`scanned_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_ic_user` FOREIGN KEY (`scanned_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL;

ALTER TABLE `inventory_count_session`
  ADD CONSTRAINT `fk_final_08928bf484935ad99b8e` FOREIGN KEY (`started_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_5e75ef144d53bd7f3d86` FOREIGN KEY (`assigned_clerk_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_819b091e87cb7d03fcda` FOREIGN KEY (`assigned_inspector_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_d671954ef9b9a600788e` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_d89d3071305ecdbb8dec` FOREIGN KEY (`parent_inventory_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_e15ab7b5abcfc239361f` FOREIGN KEY (`created_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_session_scope_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_helper_invitation`
  ADD CONSTRAINT `fk_final_2b953881d3240a90b59a` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_4a99c8b6b4b4106d7188` FOREIGN KEY (`created_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_961ed854f5234263afad` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_c7d50385e716f012000c` FOREIGN KEY (`inventory_session_helper_id`) REFERENCES `inventory_session_helper` (`inventory_session_helper_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_helper_scope_member`
  ADD CONSTRAINT `fk_final_444aacd2fc7e647f6587` FOREIGN KEY (`inventory_session_helper_id`) REFERENCES `inventory_session_helper` (`inventory_session_helper_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_801fefc9aa06d4d0c251` FOREIGN KEY (`invitation_id`) REFERENCES `inventory_helper_invitation` (`id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_helper_session_scope`
  ADD CONSTRAINT `fk_final_334d22c1a21c1df42d33` FOREIGN KEY (`invitation_id`) REFERENCES `inventory_helper_invitation` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_8bac09b9a57b5a1f6ff0` FOREIGN KEY (`scope_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_physical_verification`
  ADD CONSTRAINT `fk_final_6e3c7269d202176a34bf` FOREIGN KEY (`recorded_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_72317657c7d9b97927fb` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_7b2195187c9efb968da3` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_ed76338fd8a1bfc5c06f` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_report_snapshots`
  ADD CONSTRAINT `fk_final_4feab55199e7745ea55b` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_bdc3f47cebed4271efaa` FOREIGN KEY (`created_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_rescan`
  ADD CONSTRAINT `inventory_rescan_inventory_count_id_foreign` FOREIGN KEY (`inventory_count_id`) REFERENCES `inventory_count` (`inventory_count_id`),
  ADD CONSTRAINT `inventory_rescan_open_inventory_count_id_foreign` FOREIGN KEY (`open_inventory_count_id`) REFERENCES `inventory_count` (`inventory_count_id`),
  ADD CONSTRAINT `inventory_rescan_reviewed_by_user_id_foreign` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `user` (`user_id`),
  ADD CONSTRAINT `inventory_rescan_submitted_by_user_id_foreign` FOREIGN KEY (`submitted_by_user_id`) REFERENCES `user` (`user_id`);

ALTER TABLE `inventory_session_helper`
  ADD CONSTRAINT `fk_final_9eaa784b630aad9c4060` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_session_office`
  ADD CONSTRAINT `fk_session_office_office` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_session_office_session` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE;

ALTER TABLE `inventory_user_session_join`
  ADD CONSTRAINT `fk_final_4b051714fc170545303d` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_ab7fbd2138e5912921bf` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `inventory_year_count`
  ADD CONSTRAINT `fk_final_778ef62158af44b1cc0e` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE;

ALTER TABLE `issuance`
  ADD CONSTRAINT `fk_final_175a82f8937bdcad1d33` FOREIGN KEY (`return_requested_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_2d9c0022d6250b7f5d46` FOREIGN KEY (`inspected_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_issuance_acc_doc` FOREIGN KEY (`accountability_document_id`) REFERENCES `accountability_document` (`accountability_document_id`),
  ADD CONSTRAINT `fk_issuance_issued_condition` FOREIGN KEY (`issued_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  ADD CONSTRAINT `fk_issuance_returned_condition` FOREIGN KEY (`returned_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  ADD CONSTRAINT `fk_issuance_status` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  ADD CONSTRAINT `fk_trans_type` FOREIGN KEY (`transaction_type_id`) REFERENCES `transaction_type` (`transaction_type_id`),
  ADD CONSTRAINT `issuance_ibfk_2` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`);

ALTER TABLE `issuance_form_snapshots`
  ADD CONSTRAINT `fk_final_5daa9d9e2e5088c14c06` FOREIGN KEY (`accountability_document_id`) REFERENCES `accountability_document` (`accountability_document_id`) ON UPDATE CASCADE;

ALTER TABLE `lifecycle_notification`
  ADD CONSTRAINT `fk_final_24c3580bf2af2a05da5e` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_cfed99666c8c8a6ed08f` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE;

ALTER TABLE `lifecycle_rule_version`
  ADD CONSTRAINT `fk_final_61feaf19ae51741cf084` FOREIGN KEY (`created_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `location`
  ADD CONSTRAINT `fk_location_office` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`) ON DELETE SET NULL;

ALTER TABLE `notification`
  ADD CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`);

ALTER TABLE `office`
  ADD CONSTRAINT `fk_office_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`),
  ADD CONSTRAINT `fk_office_head` FOREIGN KEY (`head_of_office`) REFERENCES `user` (`user_id`) ON DELETE SET NULL;

ALTER TABLE `report_inspection_assignment`
  ADD CONSTRAINT `fk_final_dbe0d93f63d8c52ab5f8` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_ea0c65df0bd1f71570f3` FOREIGN KEY (`report_id`) REFERENCES `unserviceable_reports` (`id`) ON UPDATE CASCADE;

ALTER TABLE `return_receipts`
  ADD CONSTRAINT `fk_final_7ee501301a30c03ffee4` FOREIGN KEY (`maintenance_log_id`) REFERENCES `asset_maintenance_log` (`maintenance_log_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_8dc78abde09ee8de1f10` FOREIGN KEY (`asset_return_id`) REFERENCES `asset_return` (`asset_return_id`) ON UPDATE CASCADE;

ALTER TABLE `scanner_api_token`
  ADD CONSTRAINT `fk_final_5f6d3f175375d1478836` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `unserviceable_asset_flag`
  ADD CONSTRAINT `unserviceable_asset_flag_asset_id_foreign` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`),
  ADD CONSTRAINT `unserviceable_asset_flag_disposal_case_id_foreign` FOREIGN KEY (`disposal_case_id`) REFERENCES `disposal_case` (`disposal_case_id`),
  ADD CONSTRAINT `unserviceable_asset_flag_flagged_by_user_id_foreign` FOREIGN KEY (`flagged_by_user_id`) REFERENCES `user` (`user_id`),
  ADD CONSTRAINT `unserviceable_asset_flag_inspection_assignment_id_foreign` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`),
  ADD CONSTRAINT `unserviceable_asset_flag_inventory_count_session_id_foreign` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`),
  ADD CONSTRAINT `unserviceable_asset_flag_parent_flag_id_foreign` FOREIGN KEY (`parent_flag_id`) REFERENCES `unserviceable_asset_flag` (`flag_id`),
  ADD CONSTRAINT `unserviceable_asset_flag_reviewed_by_user_id_foreign` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `user` (`user_id`);

ALTER TABLE `unserviceable_reports`
  ADD CONSTRAINT `fk_final_e381b1070affc50428e4` FOREIGN KEY (`created_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `unserviceable_report_versions`
  ADD CONSTRAINT `fk_final_b508870e10fe373a4637` FOREIGN KEY (`report_id`) REFERENCES `unserviceable_reports` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_final_eb90eecf1ee0ccc8fbe2` FOREIGN KEY (`actor_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE;

ALTER TABLE `user`
  ADD CONSTRAINT `fk_user_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`),
  ADD CONSTRAINT `fk_user_status` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  ADD CONSTRAINT `user_ibfk_1` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`),
  ADD CONSTRAINT `user_ibfk_2` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`);

ALTER TABLE `user_feature_permission`
  ADD CONSTRAINT `fk_final_f89f52f91fb7f6d93b9f` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `user_type_feature_permission`
  ADD CONSTRAINT `fk_final_e1e8051b6b8d4b5f6085` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`) ON DELETE CASCADE ON UPDATE CASCADE;
