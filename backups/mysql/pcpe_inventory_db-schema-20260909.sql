-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: pcpe_inventory_db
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
  `registration_requested_by_user_id` int(10) unsigned DEFAULT NULL,
  `registration_inspection_assignment_id` int(10) unsigned DEFAULT NULL,
  `registration_submitted_at` datetime DEFAULT NULL,
  `registration_reviewed_at` datetime DEFAULT NULL,
  `registration_remarks` text DEFAULT NULL,
  `registration_correction_note` text DEFAULT NULL,
  `office_id` int(11) DEFAULT NULL,
  `classification_id` int(11) DEFAULT NULL,
  `article_id` int(10) unsigned DEFAULT NULL,
  `fund_source` varchar(10) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `asset_batch_id` int(11) DEFAULT NULL,
  `condition_rate_id` int(11) DEFAULT NULL,
  `asset_image` varchar(255) DEFAULT NULL,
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
  CONSTRAINT `asset_ibfk_2` FOREIGN KEY (`location_id`) REFERENCES `location` (`location_id`),
  CONSTRAINT `asset_ibfk_3` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  CONSTRAINT `asset_ibfk_4` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`),
  CONSTRAINT `asset_ibfk_6` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`),
  CONSTRAINT `asset_ibfk_7` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  CONSTRAINT `fk_asset_article` FOREIGN KEY (`article_id`) REFERENCES `article` (`article_id`),
  CONSTRAINT `fk_asset_batch` FOREIGN KEY (`asset_batch_id`) REFERENCES `asset_batch` (`asset_batch_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_classification_direct` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=85 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  `fund_source` varchar(10) DEFAULT NULL,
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
  CONSTRAINT `fk_asset_batch_delivery` FOREIGN KEY (`delivery_id`) REFERENCES `delivery` (`delivery_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  PRIMARY KEY (`maintenance_log_id`),
  KEY `idx_aml_asset_date` (`asset_id`,`maintenance_date`),
  KEY `idx_aml_asset_fault` (`asset_id`,`fault_type`),
  KEY `idx_aml_technician_user` (`technician_user_id`),
  KEY `idx_aml_requested_by_user` (`requested_by_user_id`),
  CONSTRAINT `fk_aml_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_aml_requested_by_user` FOREIGN KEY (`requested_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_maintenance_log_technician_user` FOREIGN KEY (`technician_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `asset_return`
--

DROP TABLE IF EXISTS `asset_return`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_return` (
  `asset_return_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `maintenance_log_id` int(10) unsigned NOT NULL,
  `asset_id` int(10) unsigned NOT NULL,
  `issuance_id` int(10) unsigned NOT NULL,
  `accountability_document_id` int(10) unsigned DEFAULT NULL,
  `status` varchar(40) NOT NULL DEFAULT 'approved',
  `approved_by_user_id` int(10) unsigned DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `received_by_user_id` int(10) unsigned DEFAULT NULL,
  `received_at` datetime DEFAULT NULL,
  `received_location` varchar(255) DEFAULT NULL,
  `receipt_notes` text DEFAULT NULL,
  `inspection_assignment_id` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`asset_return_id`),
  UNIQUE KEY `asset_return_maintenance_log_id_unique` (`maintenance_log_id`),
  UNIQUE KEY `asset_return_inspection_assignment_id_unique` (`inspection_assignment_id`),
  KEY `asset_return_asset_id_index` (`asset_id`),
  KEY `asset_return_status_index` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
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
  CONSTRAINT `asset_transfer_logs_ibfk_1` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  PRIMARY KEY (`audit_trail_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `audit_trail_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=25 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  PRIMARY KEY (`disposal_id`),
  KEY `idx_disposal_asset` (`asset_id`),
  KEY `idx_disposal_inventory_count` (`inventory_count_id`),
  KEY `idx_disposal_type` (`disposal_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  KEY `idx_disposal_case_source` (`source`,`source_reference_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  `inventory_count_id` int(10) unsigned DEFAULT NULL,
  `delivery_id` int(10) unsigned DEFAULT NULL,
  `supplier_id` int(10) unsigned DEFAULT NULL,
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
  `clarification_requested_by_user_id` int(10) unsigned DEFAULT NULL,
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
  KEY `inspection_assignment_po_number_index` (`po_number`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  PRIMARY KEY (`inspection_id`),
  KEY `idx_inspection_record_asset` (`asset_id`),
  KEY `idx_inspection_record_inspector` (`inspector_user_id`),
  KEY `idx_inspection_record_assignment` (`inspection_assignment_id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  CONSTRAINT `fk_ic_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ic_condition` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ic_location` FOREIGN KEY (`scanned_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ic_session` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ic_user` FOREIGN KEY (`scanned_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  `created_by_user_id` int(11) NOT NULL DEFAULT 0,
  `assigned_clerk_user_id` int(11) DEFAULT NULL,
  `assigned_inspector_user_id` int(11) DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `ended_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `scope_meta` text DEFAULT NULL,
  `scheduled_start_date` date DEFAULT NULL,
  `scheduled_end_date` date DEFAULT NULL,
  `parent_inventory_session_id` bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY (`inventory_count_session_id`),
  KEY `idx_ics_status_id` (`status_id`),
  KEY `idx_ics_started_by_user_id` (`started_by_user_id`),
  KEY `inventory_count_session_parent_inventory_session_id_index` (`parent_inventory_session_id`)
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
  `inventory_count_session_id` int(10) unsigned NOT NULL,
  `office_id` int(10) unsigned NOT NULL,
  `helper_name` varchar(120) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `created_by_user_id` int(10) unsigned NOT NULL,
  `inventory_session_helper_id` int(10) unsigned DEFAULT NULL,
  `expires_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `revoked_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `inventory_helper_invitation_token_hash_unique` (`token_hash`),
  UNIQUE KEY `inventory_helper_invitation_inventory_session_helper_id_unique` (`inventory_session_helper_id`),
  KEY `inventory_helper_invitation_inventory_count_session_id_index` (`inventory_count_session_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_helper_scope_member`
--

DROP TABLE IF EXISTS `inventory_helper_scope_member`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_helper_scope_member` (
  `inventory_session_helper_id` int(10) unsigned NOT NULL,
  `invitation_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`inventory_session_helper_id`),
  KEY `inventory_helper_scope_member_invitation_id_index` (`invitation_id`)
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
  `scope_session_id` int(10) unsigned NOT NULL,
  `encrypted_qr` text NOT NULL,
  PRIMARY KEY (`invitation_id`),
  KEY `inventory_helper_session_scope_scope_session_id_index` (`scope_session_id`)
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
  KEY `idx_inventory_session_clerk_user` (`user_id`)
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
  KEY `idx_inventory_helper_token` (`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `inventory_user_session_join`
--

DROP TABLE IF EXISTS `inventory_user_session_join`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inventory_user_session_join` (
  `user_id` int(10) unsigned NOT NULL,
  `inventory_count_session_id` int(10) unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  KEY `idx_inventory_user_session_join_session` (`inventory_count_session_id`)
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
  `inventory_count_session_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`inventory_year`),
  UNIQUE KEY `inventory_year_count_inventory_count_session_id_unique` (`inventory_count_session_id`)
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
  `accountability_document_id` bigint(20) unsigned NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`payload`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`accountability_document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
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
) ENGINE=InnoDB AUTO_INCREMENT=75 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  PRIMARY KEY (`asset_id`),
  KEY `idx_rrl_risk` (`risk_level`),
  KEY `idx_rrl_life_percent` (`life_percent`),
  CONSTRAINT `fk_rrl_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  KEY `idx_scanner_api_token_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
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
  KEY `idx_user_feature_permission_user` (`user_id`)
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
  KEY `idx_user_type_feature_permission_role` (`user_type_id`)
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

-- Dump completed on 2026-09-09 19:11:09
