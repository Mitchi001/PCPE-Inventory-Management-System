-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: 127.0.0.1    Database: pcpe_inventory_db
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `accountability_document`
--

DROP TABLE IF EXISTS `accountability_document`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `accountability_document` (
  `accountability_document_id` int(11) NOT NULL AUTO_INCREMENT,
  `reference_type` enum('ICS','PAR') NOT NULL,
  `accountability_reference_number` varchar(100) NOT NULL,
  `issued_to_user_id` int(11) NOT NULL,
  `issued_by_user_id` int(11) DEFAULT NULL,
  `date_issued` datetime NOT NULL DEFAULT current_timestamp(),
  `remarks` text DEFAULT NULL,
  PRIMARY KEY (`accountability_document_id`),
  UNIQUE KEY `uq_acc_doc_type_number` (`reference_type`,`accountability_reference_number`),
  KEY `idx_acc_doc_issued_to_user` (`issued_to_user_id`),
  KEY `idx_acc_doc_issued_by_user` (`issued_by_user_id`),
  CONSTRAINT `fk_acc_doc_issued_by_user` FOREIGN KEY (`issued_by_user_id`) REFERENCES `user` (`user_id`),
  CONSTRAINT `fk_acc_doc_issued_to_user` FOREIGN KEY (`issued_to_user_id`) REFERENCES `user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `article`
--

DROP TABLE IF EXISTS `article`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `article` (
  `article_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `classification_id` int(11) DEFAULT NULL,
  `article_name` varchar(255) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`article_id`),
  KEY `idx_article_classification` (`classification_id`),
  KEY `idx_article_name` (`article_name`),
  CONSTRAINT `fk_article_classification` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset`
--

DROP TABLE IF EXISTS `asset`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset` (
  `asset_id` int(11) NOT NULL AUTO_INCREMENT,
  `property_number` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `date_acquired` date DEFAULT NULL,
  `asset_value` decimal(15,2) DEFAULT NULL,
  `unit_of_measure` varchar(50) NOT NULL DEFAULT 'unit',
  `unit_of_measure_id` int(10) unsigned DEFAULT NULL,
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
  `registration_inspection_assignment_id` int(11) DEFAULT NULL,
  `registration_submitted_at` datetime DEFAULT NULL,
  `registration_reviewed_at` datetime DEFAULT NULL,
  `registration_remarks` text DEFAULT NULL,
  `registration_correction_note` text DEFAULT NULL,
  `office_id` int(11) DEFAULT NULL,
  `classification_id` int(11) DEFAULT NULL,
  `article_id` int(10) unsigned DEFAULT NULL,
  `fund_source` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `asset_batch_id` int(11) DEFAULT NULL,
  `condition_rate_id` int(11) DEFAULT NULL,
  `asset_image` varchar(255) DEFAULT NULL,
  `location_assignment_type` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`asset_id`),
  UNIQUE KEY `property_number` (`property_number`),
  UNIQUE KEY `uq_asset_serial_number` (`serial_number`),
  KEY `location_id` (`location_id`),
  KEY `status_id` (`status_id`),
  KEY `office_id` (`office_id`),
  KEY `supplier_id` (`supplier_id`),
  KEY `condition_rate_id` (`condition_rate_id`),
  KEY `idx_asset_batch_id` (`asset_batch_id`),
  KEY `idx_asset_classification_id` (`classification_id`),
  KEY `idx_asset_article` (`article_id`),
  KEY `idx_asset_fund_source` (`fund_source`),
  KEY `idx_asset_unit_of_measure` (`unit_of_measure_id`),
  KEY `fk_final_875cafd7987d2b2a905a` (`registration_requested_by_user_id`),
  KEY `fk_final_964c209a193b4eda800b` (`registration_inspection_assignment_id`),
  CONSTRAINT `asset_ibfk_2` FOREIGN KEY (`location_id`) REFERENCES `location` (`location_id`),
  CONSTRAINT `asset_ibfk_3` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  CONSTRAINT `asset_ibfk_4` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`),
  CONSTRAINT `asset_ibfk_6` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`),
  CONSTRAINT `asset_ibfk_7` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  CONSTRAINT `fk_asset_article` FOREIGN KEY (`article_id`) REFERENCES `article` (`article_id`),
  CONSTRAINT `fk_asset_batch` FOREIGN KEY (`asset_batch_id`) REFERENCES `asset_batch` (`asset_batch_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_classification_direct` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_final_34290ffef64e3ff3077d` FOREIGN KEY (`unit_of_measure_id`) REFERENCES `unit_of_measure` (`unit_of_measure_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_3eb8366409e3eb107044` FOREIGN KEY (`fund_source`) REFERENCES `fund_source` (`fund_code`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_875cafd7987d2b2a905a` FOREIGN KEY (`registration_requested_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_964c209a193b4eda800b` FOREIGN KEY (`registration_inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_batch`
--

DROP TABLE IF EXISTS `asset_batch`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_batch` (
  `asset_batch_id` int(11) NOT NULL AUTO_INCREMENT,
  `delivery_id` int(11) NOT NULL,
  `batch_code` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `classification_id` int(11) DEFAULT NULL,
  `article_id` int(10) unsigned DEFAULT NULL,
  `fund_source` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `has_serial_number` tinyint(1) NOT NULL DEFAULT 0,
  `quantity_received` int(11) NOT NULL,
  `asset_value` decimal(15,2) DEFAULT NULL,
  `unit_of_measure` varchar(50) NOT NULL DEFAULT 'unit',
  `unit_of_measure_id` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `asset_image` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`asset_batch_id`),
  UNIQUE KEY `uq_asset_batch_code` (`batch_code`),
  KEY `idx_asset_batch_delivery` (`delivery_id`),
  KEY `idx_asset_batch_classification_id_direct` (`classification_id`),
  KEY `idx_asset_batch_article` (`article_id`),
  KEY `idx_asset_batch_fund_source` (`fund_source`),
  KEY `idx_asset_batch_unit_of_measure` (`unit_of_measure_id`),
  CONSTRAINT `fk_asset_batch_article` FOREIGN KEY (`article_id`) REFERENCES `article` (`article_id`),
  CONSTRAINT `fk_asset_batch_classification_direct` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_batch_delivery` FOREIGN KEY (`delivery_id`) REFERENCES `delivery` (`delivery_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_7953f47cd948ddc05f0b` FOREIGN KEY (`fund_source`) REFERENCES `fund_source` (`fund_code`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_b9aa84aef2258c2c33f9` FOREIGN KEY (`unit_of_measure_id`) REFERENCES `unit_of_measure` (`unit_of_measure_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_component`
--

DROP TABLE IF EXISTS `asset_component`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_component` (
  `asset_component_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` int(11) NOT NULL,
  `component_name` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `serial_number` varchar(150) DEFAULT NULL,
  `component_image` varchar(255) DEFAULT NULL,
  `quantity` int(10) unsigned NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`asset_component_id`),
  KEY `idx_asset_component_asset` (`asset_id`),
  CONSTRAINT `fk_asset_component_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_disposal_plan`
--

DROP TABLE IF EXISTS `asset_disposal_plan`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_disposal_plan` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `source_type` varchar(255) NOT NULL,
  `source_id` int(10) unsigned NOT NULL,
  `asset_id` int(11) NOT NULL,
  `method` varchar(255) NOT NULL,
  `details` text DEFAULT NULL,
  `report_reference` varchar(255) NOT NULL,
  `report_snapshot` longtext NOT NULL,
  `recorded_by` int(11) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `asset_disposal_plan_source_type_source_id_unique` (`source_type`,`source_id`),
  KEY `fk_final_60350e50043090f263da` (`asset_id`),
  KEY `fk_final_a5f2a77d2a917d409d91` (`recorded_by`),
  CONSTRAINT `fk_final_60350e50043090f263da` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_a5f2a77d2a917d409d91` FOREIGN KEY (`recorded_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_lifecycle_review`
--

DROP TABLE IF EXISTS `asset_lifecycle_review`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_lifecycle_review` (
  `review_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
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
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`review_id`),
  UNIQUE KEY `asset_lifecycle_review_submission_key_unique` (`submission_key`),
  KEY `asset_lifecycle_review_asset_id_review_id_index` (`asset_id`,`review_id`),
  KEY `asset_lifecycle_review_reviewed_by_next_review_date_index` (`reviewed_by`,`next_review_date`),
  KEY `fk_final_a16a46d011ffde68d312` (`inspection_assignment_id`),
  KEY `fk_final_d587db41df406e4bbc7f` (`disposal_case_id`),
  CONSTRAINT `fk_final_a16a46d011ffde68d312` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_cf94ed1ac34fa92d84a3` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_d587db41df406e4bbc7f` FOREIGN KEY (`disposal_case_id`) REFERENCES `disposal_case` (`disposal_case_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_d755e44a11675048d85e` FOREIGN KEY (`reviewed_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_maintenance_log`
--

DROP TABLE IF EXISTS `asset_maintenance_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_maintenance_log` (
  `maintenance_log_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `completed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`maintenance_log_id`),
  KEY `idx_aml_asset_date` (`asset_id`,`maintenance_date`),
  KEY `idx_aml_asset_fault` (`asset_id`,`fault_type`),
  KEY `idx_aml_technician_user` (`technician_user_id`),
  KEY `idx_aml_requested_by_user` (`requested_by_user_id`),
  KEY `fk_final_1b1a85ae78074fada909` (`resulting_condition_rate_id`),
  KEY `fk_final_878dc413c658d4b39a06` (`completed_by_user_id`),
  CONSTRAINT `fk_aml_requested_by_user` FOREIGN KEY (`requested_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_maintenance_log_technician_user` FOREIGN KEY (`technician_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_final_1b1a85ae78074fada909` FOREIGN KEY (`resulting_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_3228d51bb9e06c8d4b6a` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_878dc413c658d4b39a06` FOREIGN KEY (`completed_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_return`
--

DROP TABLE IF EXISTS `asset_return`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_return` (
  `asset_return_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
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
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`asset_return_id`),
  UNIQUE KEY `asset_return_maintenance_log_id_unique` (`maintenance_log_id`),
  UNIQUE KEY `asset_return_inspection_assignment_id_unique` (`inspection_assignment_id`),
  KEY `asset_return_asset_id_index` (`asset_id`),
  KEY `asset_return_status_index` (`status`),
  KEY `fk_final_218c56d754b30c2f5e57` (`issuance_id`),
  KEY `fk_final_aef7e65b4e0e81ff5d75` (`accountability_document_id`),
  KEY `fk_final_c5d0e474e35e0a06819a` (`approved_by_user_id`),
  KEY `fk_final_eaf14730dcb8c50c260a` (`received_by_user_id`),
  CONSTRAINT `fk_final_218c56d754b30c2f5e57` FOREIGN KEY (`issuance_id`) REFERENCES `issuance` (`issuance_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_aef7e65b4e0e81ff5d75` FOREIGN KEY (`accountability_document_id`) REFERENCES `accountability_document` (`accountability_document_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_c5d0e474e35e0a06819a` FOREIGN KEY (`approved_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_c66ec08a89ed0d31b25c` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_dbb24df4b0679c9735f1` FOREIGN KEY (`maintenance_log_id`) REFERENCES `asset_maintenance_log` (`maintenance_log_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_e5b426ea4ea223eda3ce` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_eaf14730dcb8c50c260a` FOREIGN KEY (`received_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_transfer_logs`
--

DROP TABLE IF EXISTS `asset_transfer_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_transfer_logs` (
  `asset_transfer_logs_id` int(11) NOT NULL AUTO_INCREMENT,
  `transfer_date` datetime DEFAULT current_timestamp(),
  `remarks` text DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `transfer_from` int(11) DEFAULT NULL,
  `transfer_to` int(11) DEFAULT NULL,
  `approved_by` int(11) DEFAULT NULL,
  PRIMARY KEY (`asset_transfer_logs_id`),
  KEY `asset_id` (`asset_id`),
  KEY `fk_final_0d85ea9fdb3e21790789` (`transfer_from`),
  KEY `fk_final_5a13f59edc7fff3e77f3` (`transfer_to`),
  KEY `fk_final_5193e42782e4425fe6fc` (`approved_by`),
  CONSTRAINT `asset_transfer_logs_ibfk_1` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`),
  CONSTRAINT `fk_final_0d85ea9fdb3e21790789` FOREIGN KEY (`transfer_from`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_5193e42782e4425fe6fc` FOREIGN KEY (`approved_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_5a13f59edc7fff3e77f3` FOREIGN KEY (`transfer_to`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_transfer_request`
--

DROP TABLE IF EXISTS `asset_transfer_request`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_transfer_request` (
  `transfer_request_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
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
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`transfer_request_id`),
  UNIQUE KEY `asset_transfer_request_open_asset_id_unique` (`open_asset_id`),
  UNIQUE KEY `asset_transfer_request_completed_transfer_id_unique` (`completed_transfer_id`),
  UNIQUE KEY `asset_transfer_request_legacy_maintenance_log_id_unique` (`legacy_maintenance_log_id`),
  KEY `asset_transfer_request_asset_id_index` (`asset_id`),
  KEY `asset_transfer_request_requested_by_index` (`requested_by`),
  KEY `asset_transfer_request_proposed_recipient_id_index` (`proposed_recipient_id`),
  KEY `asset_transfer_request_status_index` (`status`),
  KEY `fk_final_b0a23e0b4ecdb7d85f7b` (`current_issuance_id`),
  KEY `fk_final_7a1b696ee2f7d3f485bb` (`reviewed_by`),
  KEY `fk_final_ccffbcc2601a7e22f5c3` (`completed_document_id`),
  CONSTRAINT `fk_final_6be7ba90536b07f56193` FOREIGN KEY (`proposed_recipient_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_7a1b696ee2f7d3f485bb` FOREIGN KEY (`reviewed_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_7c2c0d7318306bd51127` FOREIGN KEY (`requested_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_b0a23e0b4ecdb7d85f7b` FOREIGN KEY (`current_issuance_id`) REFERENCES `issuance` (`issuance_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_b253421084f0a25660ce` FOREIGN KEY (`completed_transfer_id`) REFERENCES `asset_transfer_logs` (`asset_transfer_logs_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_b292d72bb64460bb3495` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_c687fca27f9c5983b739` FOREIGN KEY (`open_asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_ccffbcc2601a7e22f5c3` FOREIGN KEY (`completed_document_id`) REFERENCES `accountability_document` (`accountability_document_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_ec3f34e5de2ecb9139d3` FOREIGN KEY (`legacy_maintenance_log_id`) REFERENCES `asset_maintenance_log` (`maintenance_log_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `audit_trail`
--

DROP TABLE IF EXISTS `audit_trail`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `audit_trail` (
  `audit_trail_id` int(11) NOT NULL AUTO_INCREMENT,
  `action` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT current_timestamp(),
  `user_id` int(11) DEFAULT NULL,
  `details` longtext DEFAULT NULL,
  PRIMARY KEY (`audit_trail_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `audit_trail_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=60 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `classification`
--

DROP TABLE IF EXISTS `classification`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `classification` (
  `classification_id` int(11) NOT NULL AUTO_INCREMENT,
  `classification_name` varchar(100) DEFAULT NULL,
  `classification_code` varchar(50) DEFAULT NULL,
  `standard_useful_life_years` int(11) DEFAULT NULL,
  PRIMARY KEY (`classification_id`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `condition_rate`
--

DROP TABLE IF EXISTS `condition_rate`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `condition_rate` (
  `condition_rate_id` int(11) NOT NULL AUTO_INCREMENT,
  `condition_label` varchar(50) NOT NULL,
  `description` text DEFAULT NULL,
  PRIMARY KEY (`condition_rate_id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `delivery`
--

DROP TABLE IF EXISTS `delivery`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `delivery` (
  `delivery_id` int(11) NOT NULL AUTO_INCREMENT,
  `delivery_code` varchar(100) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `po_number` varchar(100) DEFAULT NULL,
  `invoice_number` varchar(100) DEFAULT NULL,
  `date_received` date DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`delivery_id`),
  UNIQUE KEY `uq_delivery_code` (`delivery_code`),
  KEY `idx_delivery_supplier` (`supplier_id`),
  CONSTRAINT `fk_delivery_supplier` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `department`
--

DROP TABLE IF EXISTS `department`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `department` (
  `department_id` int(11) NOT NULL AUTO_INCREMENT,
  `department_name` varchar(100) NOT NULL,
  `department_head` int(11) DEFAULT NULL,
  PRIMARY KEY (`department_id`),
  KEY `fk_dept_head` (`department_head`),
  CONSTRAINT `fk_dept_head` FOREIGN KEY (`department_head`) REFERENCES `user` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `disposal`
--

DROP TABLE IF EXISTS `disposal`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `disposal` (
  `disposal_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `sale_amount` decimal(15,2) DEFAULT NULL,
  PRIMARY KEY (`disposal_id`),
  KEY `idx_disposal_asset` (`asset_id`),
  KEY `idx_disposal_inventory_count` (`inventory_count_id`),
  KEY `idx_disposal_type` (`disposal_type_id`),
  KEY `fk_final_eae5070540fee2deee7a` (`finalized_by_user_id`),
  CONSTRAINT `fk_final_371d60cbf8a932c27c37` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_5c88197a25896bc3d973` FOREIGN KEY (`inventory_count_id`) REFERENCES `inventory_count` (`inventory_count_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_6f24934a5978eb611c25` FOREIGN KEY (`disposal_type_id`) REFERENCES `disposal_type` (`disposal_type_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_eae5070540fee2deee7a` FOREIGN KEY (`finalized_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `disposal_case`
--

DROP TABLE IF EXISTS `disposal_case`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `disposal_case` (
  `disposal_case_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`disposal_case_id`),
  KEY `idx_disposal_case_asset` (`asset_id`),
  KEY `idx_disposal_case_status` (`status`),
  KEY `idx_disposal_case_source` (`source`,`source_reference_id`),
  KEY `fk_final_3518bcafa26865080869` (`recommended_by_user_id`),
  KEY `fk_final_cf13d068ba103a45e605` (`reviewed_by_user_id`),
  KEY `fk_final_1d0f2610985e3ad56727` (`finalized_by_user_id`),
  KEY `fk_final_4ee9cfd92487df2c7ae1` (`disposal_id`),
  CONSTRAINT `fk_final_1d0f2610985e3ad56727` FOREIGN KEY (`finalized_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_3518bcafa26865080869` FOREIGN KEY (`recommended_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_4ee9cfd92487df2c7ae1` FOREIGN KEY (`disposal_id`) REFERENCES `disposal` (`disposal_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_67a7dd5b86ba502128fb` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_cf13d068ba103a45e605` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `disposal_type`
--

DROP TABLE IF EXISTS `disposal_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `disposal_type` (
  `disposal_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `mode_of_disposal` varchar(100) NOT NULL,
  PRIMARY KEY (`disposal_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `fund_source`
--

DROP TABLE IF EXISTS `fund_source`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `fund_source` (
  `fund_source_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `fund_code` varchar(10) NOT NULL,
  `fund_name` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`fund_source_id`),
  UNIQUE KEY `fund_source_fund_code_unique` (`fund_code`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inspection_assignment`
--

DROP TABLE IF EXISTS `inspection_assignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inspection_assignment` (
  `inspection_assignment_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`inspection_assignment_id`),
  KEY `idx_inspection_assignment_asset` (`asset_id`),
  KEY `idx_inspection_assignment_inspector` (`assigned_to_user_id`),
  KEY `idx_inspection_assignment_status` (`status`),
  KEY `inspection_assignment_inventory_count_id_index` (`inventory_count_id`),
  KEY `inspection_assignment_delivery_id_index` (`delivery_id`),
  KEY `inspection_assignment_supplier_id_index` (`supplier_id`),
  KEY `inspection_assignment_po_number_index` (`po_number`),
  KEY `fk_final_44420747c6eabde528ba` (`assigned_by_user_id`),
  KEY `fk_final_56c7bf1b69ac53a93d85` (`clarification_requested_by_user_id`),
  CONSTRAINT `fk_final_0720cbf89f97ad97d050` FOREIGN KEY (`delivery_id`) REFERENCES `delivery` (`delivery_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_44420747c6eabde528ba` FOREIGN KEY (`assigned_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_5455712d6b02069a1659` FOREIGN KEY (`inventory_count_id`) REFERENCES `inventory_count` (`inventory_count_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_56c7bf1b69ac53a93d85` FOREIGN KEY (`clarification_requested_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_57ef47bd1d766dd36e2b` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_cc245de99144d0f098b1` FOREIGN KEY (`assigned_to_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_f8ebc6c5d70351e66312` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inspection_record`
--

DROP TABLE IF EXISTS `inspection_record`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inspection_record` (
  `inspection_id` int(11) NOT NULL AUTO_INCREMENT,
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
  PRIMARY KEY (`inspection_id`),
  KEY `idx_inspection_record_asset` (`asset_id`),
  KEY `idx_inspection_record_inspector` (`inspector_user_id`),
  KEY `idx_inspection_record_assignment` (`inspection_assignment_id`),
  KEY `fk_final_fd798de344948f3a2fc0` (`observed_condition_rate_id`),
  CONSTRAINT `fk_final_14ffc56e245a806adddf` FOREIGN KEY (`inspector_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_6bdd4d3c84466d6789fe` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_c8d7247960f91a5df8d8` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_fd798de344948f3a2fc0` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_count`
--

DROP TABLE IF EXISTS `inventory_count`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_count` (
  `inventory_count_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `disposal_verified_by_user_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`inventory_count_id`),
  UNIQUE KEY `unique_session_asset` (`inventory_count_session_id`,`asset_id`),
  UNIQUE KEY `uq_session_asset` (`inventory_count_session_id`,`asset_id`),
  KEY `fk_ic_asset` (`asset_id`),
  KEY `fk_ic_location` (`scanned_location_id`),
  KEY `fk_ic_condition` (`observed_condition_rate_id`),
  KEY `fk_ic_user` (`scanned_by_user_id`),
  KEY `fk_final_c42c16d239589d4949f6` (`inventory_session_helper_id`),
  KEY `fk_final_a35eb2f94038eb6f3f3b` (`discrepancy_verified_by_user_id`),
  KEY `fk_final_e9f77980b554700d3b46` (`condition_verified_by_user_id`),
  KEY `fk_final_d47d05b4c2da47fb5317` (`disposal_verified_by_user_id`),
  CONSTRAINT `fk_final_260f425ed10146160484` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_2c960a4bf542f4519947` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_a35eb2f94038eb6f3f3b` FOREIGN KEY (`discrepancy_verified_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_c42c16d239589d4949f6` FOREIGN KEY (`inventory_session_helper_id`) REFERENCES `inventory_session_helper` (`inventory_session_helper_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_d47d05b4c2da47fb5317` FOREIGN KEY (`disposal_verified_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_e9f77980b554700d3b46` FOREIGN KEY (`condition_verified_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_ic_condition` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ic_location` FOREIGN KEY (`scanned_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ic_user` FOREIGN KEY (`scanned_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_count_session`
--

DROP TABLE IF EXISTS `inventory_count_session`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_count_session` (
  `inventory_count_session_id` int(11) NOT NULL AUTO_INCREMENT,
  `inventory_year` int(11) DEFAULT NULL,
  `start_date` datetime DEFAULT NULL,
  `end_date` datetime DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `status_id` int(11) DEFAULT NULL,
  `started_by_user_id` int(11) DEFAULT NULL,
  `session_name` varchar(150) NOT NULL DEFAULT 'Inventory Session',
  `scope_type` varchar(50) DEFAULT 'office',
  `scope_id` int(11) DEFAULT NULL,
  `scope_value` varchar(150) DEFAULT '',
  `created_by_user_id` int(11) NOT NULL,
  `assigned_clerk_user_id` int(11) DEFAULT NULL,
  `assigned_inspector_user_id` int(11) DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `ended_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scope_meta` text DEFAULT NULL,
  `scheduled_start_date` date DEFAULT NULL,
  `scheduled_end_date` date DEFAULT NULL,
  `parent_inventory_session_id` int(11) DEFAULT NULL,
  `revision_number` int(10) unsigned NOT NULL DEFAULT 1,
  `reopened_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`inventory_count_session_id`),
  KEY `idx_ics_status_id` (`status_id`),
  KEY `idx_ics_started_by_user_id` (`started_by_user_id`),
  KEY `inventory_count_session_parent_inventory_session_id_index` (`parent_inventory_session_id`),
  KEY `fk_final_e15ab7b5abcfc239361f` (`created_by_user_id`),
  KEY `fk_final_5e75ef144d53bd7f3d86` (`assigned_clerk_user_id`),
  KEY `fk_final_819b091e87cb7d03fcda` (`assigned_inspector_user_id`),
  CONSTRAINT `fk_final_08928bf484935ad99b8e` FOREIGN KEY (`started_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_5e75ef144d53bd7f3d86` FOREIGN KEY (`assigned_clerk_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_819b091e87cb7d03fcda` FOREIGN KEY (`assigned_inspector_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_d671954ef9b9a600788e` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_d89d3071305ecdbb8dec` FOREIGN KEY (`parent_inventory_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_e15ab7b5abcfc239361f` FOREIGN KEY (`created_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_helper_invitation`
--

DROP TABLE IF EXISTS `inventory_helper_invitation`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_helper_invitation` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `inventory_count_session_id` int(11) NOT NULL,
  `office_id` int(11) NOT NULL,
  `helper_name` varchar(120) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `created_by_user_id` int(11) NOT NULL,
  `inventory_session_helper_id` int(11) DEFAULT NULL,
  `expires_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `revoked_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_helper_invitation_token_hash_unique` (`token_hash`),
  UNIQUE KEY `inventory_helper_invitation_inventory_session_helper_id_unique` (`inventory_session_helper_id`),
  KEY `inventory_helper_invitation_inventory_count_session_id_index` (`inventory_count_session_id`),
  KEY `fk_final_961ed854f5234263afad` (`office_id`),
  KEY `fk_final_4a99c8b6b4b4106d7188` (`created_by_user_id`),
  CONSTRAINT `fk_final_2b953881d3240a90b59a` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_4a99c8b6b4b4106d7188` FOREIGN KEY (`created_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_961ed854f5234263afad` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_c7d50385e716f012000c` FOREIGN KEY (`inventory_session_helper_id`) REFERENCES `inventory_session_helper` (`inventory_session_helper_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_helper_scope_member`
--

DROP TABLE IF EXISTS `inventory_helper_scope_member`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_helper_scope_member` (
  `inventory_session_helper_id` int(11) NOT NULL,
  `invitation_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`inventory_session_helper_id`),
  KEY `inventory_helper_scope_member_invitation_id_index` (`invitation_id`),
  CONSTRAINT `fk_final_444aacd2fc7e647f6587` FOREIGN KEY (`inventory_session_helper_id`) REFERENCES `inventory_session_helper` (`inventory_session_helper_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_801fefc9aa06d4d0c251` FOREIGN KEY (`invitation_id`) REFERENCES `inventory_helper_invitation` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_helper_session_scope`
--

DROP TABLE IF EXISTS `inventory_helper_session_scope`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_helper_session_scope` (
  `invitation_id` bigint(20) unsigned NOT NULL,
  `scope_session_id` int(11) NOT NULL,
  `encrypted_qr` text NOT NULL,
  PRIMARY KEY (`invitation_id`),
  KEY `inventory_helper_session_scope_scope_session_id_index` (`scope_session_id`),
  CONSTRAINT `fk_final_334d22c1a21c1df42d33` FOREIGN KEY (`invitation_id`) REFERENCES `inventory_helper_invitation` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_8bac09b9a57b5a1f6ff0` FOREIGN KEY (`scope_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_physical_verification`
--

DROP TABLE IF EXISTS `inventory_physical_verification`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_physical_verification` (
  `verification_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `inventory_count_session_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `result` varchar(20) NOT NULL,
  `observed_condition_rate_id` int(11) DEFAULT NULL,
  `observed_location` varchar(255) DEFAULT NULL,
  `accountability_findings` text DEFAULT NULL,
  `remarks` text NOT NULL,
  `recorded_by_user_id` int(11) NOT NULL,
  `recorded_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `custody_json` text DEFAULT NULL,
  PRIMARY KEY (`verification_id`),
  KEY `physical_verification_lookup` (`inventory_count_session_id`,`asset_id`,`verification_id`),
  KEY `fk_final_ed76338fd8a1bfc5c06f` (`asset_id`),
  KEY `fk_final_72317657c7d9b97927fb` (`observed_condition_rate_id`),
  KEY `fk_final_6e3c7269d202176a34bf` (`recorded_by_user_id`),
  CONSTRAINT `fk_final_6e3c7269d202176a34bf` FOREIGN KEY (`recorded_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_72317657c7d9b97927fb` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_7b2195187c9efb968da3` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_ed76338fd8a1bfc5c06f` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_report_snapshots`
--

DROP TABLE IF EXISTS `inventory_report_snapshots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_report_snapshots` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `inventory_count_session_id` int(11) NOT NULL,
  `revision_number` int(10) unsigned NOT NULL,
  `report_type` varchar(40) NOT NULL,
  `created_by_user_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `payload` longtext NOT NULL,
  PRIMARY KEY (`id`),
  KEY `inventory_report_snapshots_inventory_count_session_id_index` (`inventory_count_session_id`),
  KEY `fk_final_bdc3f47cebed4271efaa` (`created_by_user_id`),
  CONSTRAINT `fk_final_4feab55199e7745ea55b` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_bdc3f47cebed4271efaa` FOREIGN KEY (`created_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_session_clerk`
--

DROP TABLE IF EXISTS `inventory_session_clerk`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_session_clerk` (
  `inventory_count_session_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`inventory_count_session_id`,`user_id`),
  KEY `idx_inventory_session_clerk_user` (`user_id`),
  CONSTRAINT `fk_final_2a3cae88f90c3a6c4ae6` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_53714beb66c93c8ba092` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_session_helper`
--

DROP TABLE IF EXISTS `inventory_session_helper`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_session_helper` (
  `inventory_session_helper_id` int(11) NOT NULL AUTO_INCREMENT,
  `inventory_count_session_id` int(11) NOT NULL,
  `helper_name` varchar(120) NOT NULL,
  `device_id` varchar(191) NOT NULL,
  `token_hash` char(64) NOT NULL,
  `last_seen_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`inventory_session_helper_id`),
  UNIQUE KEY `uniq_inventory_helper_device` (`inventory_count_session_id`,`device_id`),
  KEY `idx_inventory_helper_session` (`inventory_count_session_id`),
  KEY `idx_inventory_helper_token` (`token_hash`),
  CONSTRAINT `fk_final_9eaa784b630aad9c4060` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_user_session_join`
--

DROP TABLE IF EXISTS `inventory_user_session_join`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_user_session_join` (
  `user_id` int(11) NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  KEY `idx_inventory_user_session_join_session` (`inventory_count_session_id`),
  CONSTRAINT `fk_final_4b051714fc170545303d` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_final_ab7fbd2138e5912921bf` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_year_count`
--

DROP TABLE IF EXISTS `inventory_year_count`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_year_count` (
  `inventory_year` int(10) unsigned NOT NULL,
  `inventory_count_session_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`inventory_year`),
  UNIQUE KEY `inventory_year_count_inventory_count_session_id_unique` (`inventory_count_session_id`),
  CONSTRAINT `fk_final_778ef62158af44b1cc0e` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `issuance`
--

DROP TABLE IF EXISTS `issuance`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `issuance` (
  `issuance_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `inspection_remarks` text DEFAULT NULL,
  PRIMARY KEY (`issuance_id`),
  KEY `asset_id` (`asset_id`),
  KEY `fk_trans_type` (`transaction_type_id`),
  KEY `fk_issuance_issued_condition` (`issued_condition_rate_id`),
  KEY `fk_issuance_returned_condition` (`returned_condition_rate_id`),
  KEY `fk_issuance_status` (`status_id`),
  KEY `idx_issuance_acc_doc_id` (`accountability_document_id`),
  KEY `fk_final_175a82f8937bdcad1d33` (`return_requested_by_user_id`),
  KEY `fk_final_2d9c0022d6250b7f5d46` (`inspected_by_user_id`),
  CONSTRAINT `fk_final_175a82f8937bdcad1d33` FOREIGN KEY (`return_requested_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_2d9c0022d6250b7f5d46` FOREIGN KEY (`inspected_by_user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_issuance_acc_doc` FOREIGN KEY (`accountability_document_id`) REFERENCES `accountability_document` (`accountability_document_id`),
  CONSTRAINT `fk_issuance_issued_condition` FOREIGN KEY (`issued_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  CONSTRAINT `fk_issuance_returned_condition` FOREIGN KEY (`returned_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  CONSTRAINT `fk_issuance_status` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  CONSTRAINT `fk_trans_type` FOREIGN KEY (`transaction_type_id`) REFERENCES `transaction_type` (`transaction_type_id`),
  CONSTRAINT `issuance_ibfk_2` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `issuance_form_snapshots`
--

DROP TABLE IF EXISTS `issuance_form_snapshots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `issuance_form_snapshots` (
  `accountability_document_id` int(11) NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`accountability_document_id`),
  CONSTRAINT `fk_final_5daa9d9e2e5088c14c06` FOREIGN KEY (`accountability_document_id`) REFERENCES `accountability_document` (`accountability_document_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `lifecycle_notification`
--

DROP TABLE IF EXISTS `lifecycle_notification`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lifecycle_notification` (
  `lifecycle_notification_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `fingerprint` varchar(64) NOT NULL,
  `revision` int(10) unsigned NOT NULL DEFAULT 1,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `risk_level` varchar(40) NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `rules_json` text NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`lifecycle_notification_id`),
  UNIQUE KEY `lifecycle_notification_asset_id_user_id_unique` (`asset_id`,`user_id`),
  KEY `lifecycle_notification_user_id_active_index` (`user_id`,`active`),
  CONSTRAINT `fk_final_24c3580bf2af2a05da5e` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_cfed99666c8c8a6ed08f` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `lifecycle_rule_version`
--

DROP TABLE IF EXISTS `lifecycle_rule_version`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lifecycle_rule_version` (
  `version` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `parameters_json` text NOT NULL,
  `created_by` int(11) DEFAULT NULL,
  `reason` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`version`),
  KEY `fk_final_61feaf19ae51741cf084` (`created_by`),
  CONSTRAINT `fk_final_61feaf19ae51741cf084` FOREIGN KEY (`created_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `location`
--

DROP TABLE IF EXISTS `location`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `location` (
  `location_id` int(11) NOT NULL AUTO_INCREMENT,
  `location_name` varchar(100) DEFAULT NULL,
  `room_name` varchar(100) DEFAULT NULL,
  `building` varchar(100) DEFAULT NULL,
  `office_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`location_id`),
  KEY `idx_location_office_id` (`office_id`),
  CONSTRAINT `fk_location_office` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification`
--

DROP TABLE IF EXISTS `notification`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notification` (
  `notification_id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `title` varchar(100) NOT NULL,
  `message` text NOT NULL,
  `is_read` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`notification_id`),
  KEY `fk_notif_user` (`user_id`),
  CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=121 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `office`
--

DROP TABLE IF EXISTS `office`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `office` (
  `office_id` int(11) NOT NULL AUTO_INCREMENT,
  `office_name` varchar(100) NOT NULL,
  `head_of_office` int(11) DEFAULT NULL,
  `department_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`office_id`),
  KEY `fk_office_department` (`department_id`),
  KEY `fk_office_head` (`head_of_office`),
  CONSTRAINT `fk_office_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`),
  CONSTRAINT `fk_office_head` FOREIGN KEY (`head_of_office`) REFERENCES `user` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `replacement_rule_latest`
--

DROP TABLE IF EXISTS `replacement_rule_latest`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `replacement_rule_latest` (
  `asset_id` int(11) NOT NULL,
  `property_number` varchar(100) DEFAULT NULL,
  `asset_name` varchar(255) DEFAULT NULL,
  `useful_life_years` int(11) NOT NULL,
  `age_years` int(11) NOT NULL,
  `life_percent` int(11) NOT NULL,
  `risk_score` int(11) DEFAULT NULL,
  `age_score` int(11) DEFAULT NULL,
  `condition_score` int(11) DEFAULT NULL,
  `maintenance_score` int(11) DEFAULT NULL,
  `downtime_score` int(11) DEFAULT NULL,
  `maintenance_count_12m` int(11) DEFAULT NULL,
  `repeated_fault_count_12m` int(11) DEFAULT NULL,
  `repair_cost_12m` decimal(12,2) DEFAULT NULL,
  `downtime_hours_12m` decimal(10,2) DEFAULT NULL,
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
  `custody_json` text DEFAULT NULL,
  PRIMARY KEY (`asset_id`),
  KEY `idx_rrl_risk` (`risk_level`),
  KEY `idx_rrl_life_percent` (`life_percent`),
  KEY `fk_final_3dfde4e8f684e97c1b17` (`condition_rate_id`),
  KEY `fk_final_4e62a88072d71e54a7d5` (`status_id`),
  CONSTRAINT `fk_final_3dfde4e8f684e97c1b17` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_4e62a88072d71e54a7d5` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_rrl_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `report_inspection_assignment`
--

DROP TABLE IF EXISTS `report_inspection_assignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `report_inspection_assignment` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint(20) unsigned NOT NULL,
  `inspection_assignment_id` int(11) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `report_inspection_assignment_inspection_assignment_id_unique` (`inspection_assignment_id`),
  KEY `report_inspection_assignment_report_id_index` (`report_id`),
  CONSTRAINT `fk_final_dbe0d93f63d8c52ab5f8` FOREIGN KEY (`inspection_assignment_id`) REFERENCES `inspection_assignment` (`inspection_assignment_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_ea0c65df0bd1f71570f3` FOREIGN KEY (`report_id`) REFERENCES `shared_unserviceable_reports` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `return_receipt_sequences`
--

DROP TABLE IF EXISTS `return_receipt_sequences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `return_receipt_sequences` (
  `year` int(10) unsigned NOT NULL,
  `last_number` int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `return_receipts`
--

DROP TABLE IF EXISTS `return_receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `return_receipts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_return_id` int(10) unsigned NOT NULL,
  `maintenance_log_id` int(11) NOT NULL,
  `receipt_number` varchar(40) NOT NULL,
  `ics_number` varchar(255) NOT NULL,
  `end_user` varchar(255) NOT NULL,
  `property_number` varchar(255) DEFAULT NULL,
  `receipt_date` date NOT NULL,
  `payload` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `return_receipts_asset_return_id_unique` (`asset_return_id`),
  UNIQUE KEY `return_receipts_maintenance_log_id_unique` (`maintenance_log_id`),
  UNIQUE KEY `return_receipts_receipt_number_unique` (`receipt_number`),
  KEY `return_receipts_ics_number_index` (`ics_number`),
  KEY `return_receipts_end_user_index` (`end_user`),
  KEY `return_receipts_receipt_date_index` (`receipt_date`),
  CONSTRAINT `fk_final_7ee501301a30c03ffee4` FOREIGN KEY (`maintenance_log_id`) REFERENCES `asset_maintenance_log` (`maintenance_log_id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_8dc78abde09ee8de1f10` FOREIGN KEY (`asset_return_id`) REFERENCES `asset_return` (`asset_return_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `scanner_api_token`
--

DROP TABLE IF EXISTS `scanner_api_token`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `scanner_api_token` (
  `token_hash` char(64) NOT NULL,
  `user_id` int(11) NOT NULL,
  `expires_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`token_hash`),
  KEY `idx_scanner_api_token_user` (`user_id`),
  KEY `idx_scanner_api_token_expires` (`expires_at`),
  CONSTRAINT `fk_final_5f6d3f175375d1478836` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `shared_unserviceable_report_versions`
--

DROP TABLE IF EXISTS `shared_unserviceable_report_versions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `shared_unserviceable_report_versions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint(20) unsigned NOT NULL,
  `version` int(10) unsigned NOT NULL,
  `actor_id` int(11) NOT NULL,
  `action` varchar(255) NOT NULL,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `shared_unserviceable_report_versions_report_id_version_unique` (`report_id`,`version`),
  KEY `fk_final_eb90eecf1ee0ccc8fbe2` (`actor_id`),
  CONSTRAINT `fk_final_b508870e10fe373a4637` FOREIGN KEY (`report_id`) REFERENCES `shared_unserviceable_reports` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_final_eb90eecf1ee0ccc8fbe2` FOREIGN KEY (`actor_id`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `shared_unserviceable_reports`
--

DROP TABLE IF EXISTS `shared_unserviceable_reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `shared_unserviceable_reports` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_number` varchar(255) NOT NULL,
  `created_by` int(11) NOT NULL,
  `status` varchar(255) NOT NULL DEFAULT 'draft',
  `version` int(10) unsigned NOT NULL DEFAULT 1,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `shared_unserviceable_reports_report_number_unique` (`report_number`),
  KEY `fk_final_e381b1070affc50428e4` (`created_by`),
  CONSTRAINT `fk_final_e381b1070affc50428e4` FOREIGN KEY (`created_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `status`
--

DROP TABLE IF EXISTS `status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `status` (
  `status_id` int(11) NOT NULL AUTO_INCREMENT,
  `status_label` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL,
  PRIMARY KEY (`status_id`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `supplier`
--

DROP TABLE IF EXISTS `supplier`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `supplier` (
  `supplier_id` int(11) NOT NULL AUTO_INCREMENT,
  `supplier_name` varchar(255) NOT NULL,
  `address` text DEFAULT NULL,
  `contact_number` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`supplier_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `system_settings`
--

DROP TABLE IF EXISTS `system_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `system_settings` (
  `setting_key` varchar(100) NOT NULL,
  `setting_value` text DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `transaction_type`
--

DROP TABLE IF EXISTS `transaction_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `transaction_type` (
  `transaction_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `type_name` varchar(50) NOT NULL,
  `description` text DEFAULT NULL,
  PRIMARY KEY (`transaction_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `unit_of_measure`
--

DROP TABLE IF EXISTS `unit_of_measure`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `unit_of_measure` (
  `unit_of_measure_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `unit_name` varchar(50) NOT NULL,
  PRIMARY KEY (`unit_of_measure_id`),
  UNIQUE KEY `unit_of_measure_unit_name_unique` (`unit_name`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `unserviceable_reports`
--

DROP TABLE IF EXISTS `unserviceable_reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `unserviceable_reports` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_number` varchar(255) NOT NULL,
  `form_type` varchar(20) NOT NULL,
  `as_at` date NOT NULL,
  `created_by` int(11) NOT NULL,
  `snapshot` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`snapshot`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unserviceable_reports_report_number_unique` (`report_number`),
  KEY `fk_final_dfcedde82004649490bb` (`created_by`),
  CONSTRAINT `fk_final_dfcedde82004649490bb` FOREIGN KEY (`created_by`) REFERENCES `user` (`user_id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user`
--

DROP TABLE IF EXISTS `user`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user` (
  `user_id` int(11) NOT NULL AUTO_INCREMENT,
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
  `status_id` int(11) DEFAULT 11,
  `office_id` int(11) DEFAULT NULL,
  `department_id` int(11) DEFAULT NULL,
  `profile_image` text DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `username` (`username`),
  KEY `user_type_id` (`user_type_id`),
  KEY `office_id` (`office_id`),
  KEY `fk_user_department` (`department_id`),
  KEY `fk_user_status` (`status_id`),
  CONSTRAINT `fk_user_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`),
  CONSTRAINT `fk_user_status` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  CONSTRAINT `user_ibfk_1` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`),
  CONSTRAINT `user_ibfk_2` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`)
) ENGINE=InnoDB AUTO_INCREMENT=30 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_feature_permission`
--

DROP TABLE IF EXISTS `user_feature_permission`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_feature_permission` (
  `user_id` int(11) NOT NULL,
  `page` varchar(80) NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`user_id`,`page`),
  KEY `idx_user_feature_permission_user` (`user_id`),
  CONSTRAINT `fk_final_f89f52f91fb7f6d93b9f` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_type`
--

DROP TABLE IF EXISTS `user_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_type` (
  `user_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `role` varchar(50) NOT NULL,
  PRIMARY KEY (`user_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_type_feature_permission`
--

DROP TABLE IF EXISTS `user_type_feature_permission`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_type_feature_permission` (
  `user_type_id` int(11) NOT NULL,
  `page` varchar(80) NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`user_type_id`,`page`),
  KEY `idx_user_type_feature_permission_role` (`user_type_id`),
  CONSTRAINT `fk_final_e1e8051b6b8d4b5f6085` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping events for database 'pcpe_inventory_db'
--

--
-- Dumping routines for database 'pcpe_inventory_db'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-09-29 13:31:47
