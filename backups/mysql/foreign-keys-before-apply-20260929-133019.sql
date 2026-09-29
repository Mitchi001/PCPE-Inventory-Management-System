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
-- Dumping data for table `accountability_document`
--

LOCK TABLES `accountability_document` WRITE;
/*!40000 ALTER TABLE `accountability_document` DISABLE KEYS */;
INSERT INTO `accountability_document` VALUES (1,'PAR','123456789',2,NULL,'2026-02-25 00:50:48','dasdwads'),(2,'PAR','PAR-CLARA-M-2026-02',2,1,'2026-03-08 10:33:04','school service'),(3,'ICS','SMP-ICS-EU-01',10,4,'2026-03-23 06:08:25','Restored accountability document for repaired sample issuance.'),(4,'ICS','SMP-ICS-EU-02',11,4,'2026-03-24 06:08:25','Restored accountability document for repaired sample issuance.'),(5,'ICS','SMP-ICS-EU-03',12,4,'2026-03-25 06:08:25','Restored accountability document for repaired sample issuance.'),(6,'ICS','SMP-ICS-EU-04',13,4,'2026-03-26 06:08:25','Restored accountability document for repaired sample issuance.'),(7,'ICS','SMP-ICS-EU-05',14,4,'2026-03-27 06:08:25','Restored accountability document for repaired sample issuance.'),(8,'ICS','SMP-ICS-EU-06',15,4,'2026-03-28 06:08:25','Restored accountability document for repaired sample issuance.'),(9,'ICS','SMP-ICS-EU-07',16,4,'2026-03-29 06:08:25','Restored accountability document for repaired sample issuance.'),(10,'ICS','SMP-ICS-EU-08',17,4,'2026-03-30 06:08:25','Restored accountability document for repaired sample issuance.'),(11,'ICS','SMP-ICS-EU-09',18,4,'2026-03-31 06:08:25','Restored accountability document for repaired sample issuance.'),(12,'ICS','SMP-ICS-EU-10',19,4,'2026-04-01 06:08:25','Restored accountability document for repaired sample issuance.'),(13,'ICS','SMP-ICS-EU-11',20,4,'2026-04-02 06:08:25','Restored accountability document for repaired sample issuance.'),(14,'ICS','SMP-ICS-EU-12',21,4,'2026-04-03 06:08:25','Restored accountability document for repaired sample issuance.'),(15,'ICS','SMP-ICS-EU-13',22,4,'2026-04-04 06:08:25','Restored accountability document for repaired sample issuance.'),(16,'ICS','SMP-ICS-EU-14',23,4,'2026-04-05 06:08:25','Restored accountability document for repaired sample issuance.'),(17,'ICS','SMP-ICS-EU-15',24,4,'2026-04-06 06:08:25','Restored accountability document for repaired sample issuance.'),(18,'ICS','ICS-CASTRO-O-2026-02',24,1,'2026-08-10 09:06:21','wrewrwqrwq'),(19,'ICS','ICS-AMOLATO-A-2026-01',5,1,'2026-09-02 08:30:58','ok'),(20,'ICS','ICS-AMOLATO-A-2026-02',5,1,'2026-09-05 23:47:41','sadwdasdaw'),(21,'ICS','ICS-CASTRO-O-2026-03',24,1,'2026-09-05 23:50:27','sadawdaw'),(22,'PAR','PAR-CLARA-M-2026-03',2,1,'2026-09-09 03:23:48','dwadsdsafk'),(23,'ICS','ICS-CLARA-M-2026-04',2,1,'2026-09-09 03:24:57','sdawdsafsa');
/*!40000 ALTER TABLE `accountability_document` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `article`
--

LOCK TABLES `article` WRITE;
/*!40000 ALTER TABLE `article` DISABLE KEYS */;
INSERT INTO `article` VALUES (1,8,'Desktop',1,'2026-03-19 14:14:24','2026-05-23 10:56:05'),(2,10,'Water Dispenser',1,'2026-03-19 14:14:24','2026-05-23 10:56:05'),(3,8,'Laptop',1,'2026-03-19 14:14:24','2026-05-23 10:56:05'),(4,11,'van',1,'2026-03-19 14:14:24','2026-05-23 10:56:05'),(5,10,'Mini Aircon',1,'2026-03-19 14:14:24','2026-05-23 10:56:05'),(6,10,'aircon',1,'2026-03-19 14:14:24','2026-05-23 10:56:05'),(7,9,'Chair',1,'2026-04-06 13:23:49','2026-05-23 10:56:05'),(8,9,'Table',1,'2026-04-06 13:23:49','2026-05-23 10:56:05'),(9,9,'Filing Cabinet',1,'2026-04-06 13:23:49','2026-05-23 10:56:05'),(10,9,'Bookshelf',1,'2026-04-06 13:23:49','2026-05-23 10:56:05'),(11,8,'Printer',1,'2026-04-06 13:23:49','2026-05-23 10:56:05'),(12,8,'Projector',1,'2026-04-06 13:23:49','2026-05-23 10:56:05');
/*!40000 ALTER TABLE `article` ENABLE KEYS */;
UNLOCK TABLES;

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
  CONSTRAINT `asset_ibfk_2` FOREIGN KEY (`location_id`) REFERENCES `location` (`location_id`),
  CONSTRAINT `asset_ibfk_3` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  CONSTRAINT `asset_ibfk_4` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`),
  CONSTRAINT `asset_ibfk_6` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`),
  CONSTRAINT `asset_ibfk_7` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  CONSTRAINT `fk_asset_article` FOREIGN KEY (`article_id`) REFERENCES `article` (`article_id`),
  CONSTRAINT `fk_asset_batch` FOREIGN KEY (`asset_batch_id`) REFERENCES `asset_batch` (`asset_batch_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_classification_direct` FOREIGN KEY (`classification_id`) REFERENCES `classification` (`classification_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=98 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset`
--

LOCK TABLES `asset` WRITE;
/*!40000 ALTER TABLE `asset` DISABLE KEYS */;
INSERT INTO `asset` VALUES (1,'BISU-2026-1','Laptop computer, black finish, with 16 GB RAM and 2 TB SSD, for office productivity and records management.','2026-02-10',89000.00,'unit',1,5,NULL,'BISU-BISU-2026-1',NULL,NULL,NULL,NULL,4,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,8,1,'GF',1,NULL,2,NULL,NULL),(3,'BISU-2026-2','Water dispenser unit for potable drinking water service in the office reception and client service area.','2026-02-22',25000.00,'unit',1,5,NULL,'BISU-BISU-2026-2',NULL,NULL,NULL,NULL,3,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,10,2,'GF',1,NULL,NULL,NULL,NULL),(7,'BISU-2026-3','Desktop computer set with standard peripherals for records processing, data encoding, and administrative office operations.','2026-02-24',500000.00,'unit',1,5,NULL,'BISU-2026-3','05151215','1111111',NULL,NULL,4,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,8,3,'GF',1,3,NULL,NULL,NULL),(8,'BISU-2026-4','Desktop computer set with standard peripherals for records processing, data encoding, and administrative office operations.','2026-02-24',500000.00,'unit',1,5,NULL,'BISU-2026-4','05151215','1111111',NULL,NULL,4,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,8,3,'GF',1,3,1,NULL,NULL),(9,'BISU-2026-5','Desktop computer set with standard peripherals for records processing, data encoding, and administrative office operations.','2026-02-24',500000.00,'unit',1,5,NULL,'BISU-2026-5','05151215','1111111',NULL,NULL,4,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,8,3,'GF',1,3,2,NULL,NULL),(10,'BISU-2026-6','Desktop computer set with standard peripherals for records processing, data encoding, and administrative office operations.','2026-02-24',500000.00,'unit',1,5,NULL,'BISU-2026-6','05151215','1111111',NULL,NULL,4,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,8,3,'GF',1,3,NULL,NULL,NULL),(13,'BISU-2026-7','Service vehicle for authorized campus transportation, official travel, and delivery of documents and supplies.','2026-02-24',500000.00,'unit',1,7,NULL,'BISU-2026-7','12345','6789',NULL,NULL,5,7,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,11,4,'GF',1,6,5,NULL,NULL),(14,'BISU-2026-8','Service vehicle for authorized campus transportation, official travel, and delivery of documents and supplies.','2026-02-24',500000.00,'unit',1,7,NULL,'BISU-2026-8','12345','6789',NULL,NULL,5,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,11,4,'GF',1,6,NULL,NULL,NULL),(16,'BISU-2026-9','Air-conditioning unit installed for office cooling, ventilation, and temperature control.','2026-02-24',24000.00,'unit',1,10,NULL,'BISU-2026-9','12345','6789',NULL,NULL,3,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,10,5,'GF',1,8,NULL,NULL,NULL),(19,'BISU-2026-10','Air-conditioning unit installed for office cooling, ventilation, and temperature control.','2026-03-12',20000.00,'unit',1,10,NULL,'BISU-2026-10','sffeef','02165swds',NULL,NULL,3,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,10,6,'GF',NULL,10,1,NULL,NULL),(20,'BISU-2026-11','Air-conditioning unit installed for office cooling, ventilation, and temperature control.','2026-03-12',20000.00,'unit',1,10,NULL,'BISU-2026-11','sffeef','02165swds',NULL,NULL,3,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,10,6,'GF',1,10,1,NULL,NULL),(21,'SMP-ASSET-O05-1','Guest seating chair for office transactions and meetings. Assigned to BAC.','2026-02-15',3500.00,'unit',1,5,0.00,'SMP-ASSET-O05-1','SMP-PO-05-01','SMP-INV-05-01',NULL,NULL,6,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,9,7,'GF',1,NULL,2,NULL,NULL),(22,'SMP-ASSET-O05-2','Office work table for documents, records, and office tasks. Assigned to BAC.','2026-02-14',8200.00,'unit',1,5,0.00,'SMP-ASSET-O05-2','SMP-PO-05-02','SMP-INV-05-02',NULL,NULL,6,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,9,8,'STF',1,NULL,1,NULL,NULL),(23,'SMP-ASSET-O05-3','Filing cabinet for forms, folders, and archived records. Assigned to BAC.','2026-02-13',9800.00,'unit',1,5,0.00,'SMP-ASSET-O05-3','SMP-PO-05-03','SMP-INV-05-03',NULL,NULL,6,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,9,9,'GF',1,NULL,1,NULL,NULL),(24,'SMP-ASSET-O05-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to BAC.','2026-02-12',48500.00,'unit',1,5,0.00,'SMP-ASSET-O05-4','SMP-PO-05-04','SMP-INV-05-04','SMP-DTP-O05-04',NULL,6,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,9,10,'STF',1,NULL,2,NULL,NULL),(25,'SMP-ASSET-O05-5','Shared office printer for forms, reports, and official communications. Assigned to BAC.','2026-02-11',18500.00,'unit',1,5,0.00,'SMP-ASSET-O05-5','SMP-PO-05-05','SMP-INV-05-05','SMP-PRN-O05-05',NULL,6,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,8,11,'GF',1,NULL,2,NULL,NULL),(26,'SMP-ASSET-O10-1','Guest seating chair for office transactions and meetings. Assigned to CBM Office.','2025-12-27',3500.00,'unit',1,5,0.00,'SMP-ASSET-O10-1','SMP-PO-10-01','SMP-INV-10-01',NULL,NULL,7,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,10,9,7,'GF',1,NULL,2,NULL,NULL),(27,'SMP-ASSET-O10-2','Office work table for documents, records, and office tasks. Assigned to CBM Office.','2025-12-26',8200.00,'unit',1,5,0.00,'SMP-ASSET-O10-2','SMP-PO-10-02','SMP-INV-10-02',NULL,NULL,7,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,10,9,8,'STF',1,NULL,1,NULL,NULL),(28,'SMP-ASSET-O10-3','Filing cabinet for forms, folders, and archived records. Assigned to CBM Office.','2025-12-25',9800.00,'unit',1,5,0.00,'SMP-ASSET-O10-3','SMP-PO-10-03','SMP-INV-10-03',NULL,NULL,7,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,10,9,9,'GF',1,NULL,1,NULL,NULL),(29,'SMP-ASSET-O10-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to CBM Office.','2025-12-24',48500.00,'unit',1,5,0.00,'SMP-ASSET-O10-4','SMP-PO-10-04','SMP-INV-10-04','SMP-DTP-O10-04',NULL,7,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,10,9,10,'STF',1,NULL,2,NULL,NULL),(30,'SMP-ASSET-O10-5','Shared office printer for forms, reports, and official communications. Assigned to CBM Office.','2025-12-23',18500.00,'unit',1,5,0.00,'SMP-ASSET-O10-5','SMP-PO-10-05','SMP-INV-10-05','SMP-PRN-O10-05',NULL,7,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,10,8,11,'GF',1,NULL,2,NULL,NULL),(31,'SMP-ASSET-O11-1','Guest seating chair for office transactions and meetings. Assigned to CFMS Office.','2025-12-17',3500.00,'unit',1,5,0.00,'SMP-ASSET-O11-1','SMP-PO-11-01','SMP-INV-11-01',NULL,NULL,8,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,11,9,7,'GF',1,NULL,2,NULL,NULL),(32,'SMP-ASSET-O11-2','Office work table for documents, records, and office tasks. Assigned to CFMS Office.','2025-12-16',8200.00,'unit',1,5,0.00,'SMP-ASSET-O11-2','SMP-PO-11-02','SMP-INV-11-02',NULL,NULL,8,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,11,9,8,'STF',1,NULL,1,NULL,NULL),(33,'SMP-ASSET-O11-3','Filing cabinet for forms, folders, and archived records. Assigned to CFMS Office.','2025-12-15',9800.00,'unit',1,5,0.00,'SMP-ASSET-O11-3','SMP-PO-11-03','SMP-INV-11-03',NULL,NULL,8,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,11,9,9,'GF',1,NULL,1,NULL,NULL),(34,'SMP-ASSET-O11-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to CFMS Office.','2025-12-14',48500.00,'unit',1,5,0.00,'SMP-ASSET-O11-4','SMP-PO-11-04','SMP-INV-11-04','SMP-DTP-O11-04',NULL,8,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,11,9,10,'STF',1,NULL,1,NULL,NULL),(35,'SMP-ASSET-O11-5','Shared office printer for forms, reports, and official communications. Assigned to CFMS Office.','2025-12-13',18500.00,'unit',1,5,0.00,'SMP-ASSET-O11-5','SMP-PO-11-05','SMP-INV-11-05','SMP-PRN-O11-05',NULL,8,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,11,8,11,'GF',1,NULL,2,NULL,NULL),(36,'SMP-ASSET-O09-1','Guest seating chair for office transactions and meetings. Assigned to COS Office.','2026-01-06',3500.00,'unit',1,5,0.00,'SMP-ASSET-O09-1','SMP-PO-09-01','SMP-INV-09-01',NULL,NULL,1,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,9,9,7,'GF',1,NULL,2,NULL,NULL),(37,'SMP-ASSET-O09-2','Office work table for documents, records, and office tasks. Assigned to COS Office.','2026-01-05',8200.00,'unit',1,5,0.00,'SMP-ASSET-O09-2','SMP-PO-09-02','SMP-INV-09-02',NULL,NULL,1,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,9,9,8,'STF',1,NULL,1,NULL,NULL),(38,'SMP-ASSET-O09-3','Filing cabinet for forms, folders, and archived records. Assigned to COS Office.','2026-01-04',9800.00,'unit',1,5,0.00,'SMP-ASSET-O09-3','SMP-PO-09-03','SMP-INV-09-03',NULL,NULL,1,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,9,9,9,'GF',1,NULL,1,NULL,NULL),(39,'SMP-ASSET-O09-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to COS Office.','2026-01-03',48500.00,'unit',1,5,0.00,'SMP-ASSET-O09-4','SMP-PO-09-04','SMP-INV-09-04','SMP-DTP-O09-04',NULL,1,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,9,9,10,'STF',1,NULL,1,NULL,NULL),(40,'SMP-ASSET-O09-5','Shared office printer for forms, reports, and official communications. Assigned to COS Office.','2026-01-02',18500.00,'unit',1,5,0.00,'SMP-ASSET-O09-5','SMP-PO-09-05','SMP-INV-09-05','SMP-PRN-O09-05',NULL,1,4,NULL,NULL,NULL,NULL,NULL,NULL,NULL,9,8,11,'GF',1,NULL,5,NULL,NULL),(41,'SMP-ASSET-O12-1','Guest seating chair for office transactions and meetings. Assigned to CTE Office.','2025-12-07',3500.00,'unit',1,5,0.00,'SMP-ASSET-O12-1','SMP-PO-12-01','SMP-INV-12-01',NULL,NULL,9,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,12,9,7,'GF',1,NULL,2,NULL,NULL),(42,'SMP-ASSET-O12-2','Office work table for documents, records, and office tasks. Assigned to CTE Office.','2025-12-06',8200.00,'unit',1,5,0.00,'SMP-ASSET-O12-2','SMP-PO-12-02','SMP-INV-12-02',NULL,NULL,9,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,12,9,8,'STF',1,NULL,1,NULL,NULL),(43,'SMP-ASSET-O12-3','Filing cabinet for forms, folders, and archived records. Assigned to CTE Office.','2025-12-05',9800.00,'unit',1,5,0.00,'SMP-ASSET-O12-3','SMP-PO-12-03','SMP-INV-12-03',NULL,NULL,9,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,12,9,9,'GF',1,NULL,1,NULL,NULL),(44,'SMP-ASSET-O12-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to CTE Office.','2025-12-04',48500.00,'unit',1,5,0.00,'SMP-ASSET-O12-4','SMP-PO-12-04','SMP-INV-12-04','SMP-DTP-O12-04',NULL,9,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,12,9,10,'STF',1,NULL,1,NULL,NULL),(45,'SMP-ASSET-O12-5','Shared office printer for forms, reports, and official communications. Assigned to CTE Office.','2025-12-03',18500.00,'unit',1,5,0.00,'SMP-ASSET-O12-5','SMP-PO-12-05','SMP-INV-12-05','SMP-PRN-O12-05',NULL,9,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,12,8,11,'GF',1,NULL,2,NULL,NULL),(46,'SMP-ASSET-O07-1','Guest seating chair for office transactions and meetings. Assigned to Culture and Arts.','2026-01-26',3500.00,'unit',1,5,0.00,'SMP-ASSET-O07-1','SMP-PO-07-01','SMP-INV-07-01',NULL,NULL,10,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,7,9,7,'GF',1,NULL,2,NULL,NULL),(47,'SMP-ASSET-O07-2','Office work table for documents, records, and office tasks. Assigned to Culture and Arts.','2026-01-25',8200.00,'unit',1,5,0.00,'SMP-ASSET-O07-2','SMP-PO-07-02','SMP-INV-07-02',NULL,NULL,10,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,7,9,8,'STF',1,NULL,1,NULL,NULL),(48,'SMP-ASSET-O07-3','Filing cabinet for forms, folders, and archived records. Assigned to Culture and Arts.','2026-01-24',9800.00,'unit',1,5,0.00,'SMP-ASSET-O07-3','SMP-PO-07-03','SMP-INV-07-03',NULL,NULL,10,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,7,9,9,'GF',1,NULL,1,NULL,NULL),(49,'SMP-ASSET-O07-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Culture and Arts.','2026-01-23',48500.00,'unit',1,5,0.00,'SMP-ASSET-O07-4','SMP-PO-07-04','SMP-INV-07-04','SMP-DTP-O07-04',NULL,10,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,7,9,10,'STF',1,NULL,1,NULL,NULL),(50,'SMP-ASSET-O07-5','Shared office printer for forms, reports, and official communications. Assigned to Culture and Arts.','2026-01-22',18500.00,'unit',1,5,0.00,'SMP-ASSET-O07-5','SMP-PO-07-05','SMP-INV-07-05','SMP-PRN-O07-05',NULL,10,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,7,8,11,'GF',1,NULL,2,NULL,NULL),(51,'SMP-ASSET-O02-1','Guest seating chair for office transactions and meetings. Assigned to Guidance.','2026-03-17',3500.00,'unit',1,5,0.00,'SMP-ASSET-O02-1','SMP-PO-02-01','SMP-INV-02-01',NULL,NULL,11,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,2,9,7,'GF',1,NULL,2,NULL,NULL),(52,'SMP-ASSET-O02-2','Office work table for documents, records, and office tasks. Assigned to Guidance.','2026-03-16',8200.00,'unit',1,5,0.00,'SMP-ASSET-O02-2','SMP-PO-02-02','SMP-INV-02-02',NULL,NULL,11,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,2,9,8,'STF',1,NULL,1,NULL,NULL),(53,'SMP-ASSET-O02-3','Filing cabinet for forms, folders, and archived records. Assigned to Guidance.','2026-03-15',9800.00,'unit',1,5,0.00,'SMP-ASSET-O02-3','SMP-PO-02-03','SMP-INV-02-03',NULL,NULL,11,4,NULL,NULL,NULL,NULL,NULL,NULL,NULL,2,9,9,'GF',1,NULL,5,NULL,NULL),(54,'SMP-ASSET-O02-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Guidance.','2026-03-14',48500.00,'unit',1,5,0.00,'SMP-ASSET-O02-4','SMP-PO-02-04','SMP-INV-02-04','SMP-DTP-O02-04',NULL,11,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,2,9,10,'STF',1,NULL,1,NULL,NULL),(55,'SMP-ASSET-O02-5','Shared office printer for forms, reports, and official communications. Assigned to Guidance.','2026-03-13',18500.00,'unit',1,5,0.00,'SMP-ASSET-O02-5','SMP-PO-02-05','SMP-INV-02-05','SMP-PRN-O02-05',NULL,11,4,NULL,NULL,NULL,NULL,NULL,NULL,NULL,2,8,11,'GF',1,NULL,5,NULL,NULL),(56,'SMP-ASSET-O04-1','Guest seating chair for office transactions and meetings. Assigned to Harpooner.','2026-02-25',3500.00,'unit',1,5,0.00,'SMP-ASSET-O04-1','SMP-PO-04-01','SMP-INV-04-01',NULL,NULL,12,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,9,7,'GF',1,NULL,2,NULL,NULL),(57,'SMP-ASSET-O04-2','Office work table for documents, records, and office tasks. Assigned to Harpooner.','2026-02-24',8200.00,'unit',1,5,0.00,'SMP-ASSET-O04-2','SMP-PO-04-02','SMP-INV-04-02',NULL,NULL,12,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,9,8,'STF',1,NULL,1,NULL,NULL),(58,'SMP-ASSET-O04-3','Filing cabinet for forms, folders, and archived records. Assigned to Harpooner.','2026-02-23',9800.00,'unit',1,5,0.00,'SMP-ASSET-O04-3','SMP-PO-04-03','SMP-INV-04-03',NULL,NULL,12,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,9,9,'GF',1,NULL,1,NULL,NULL),(59,'SMP-ASSET-O04-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Harpooner.','2026-02-22',48500.00,'unit',1,5,0.00,'SMP-ASSET-O04-4','SMP-PO-04-04','SMP-INV-04-04','SMP-DTP-O04-04',NULL,12,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,9,10,'STF',1,NULL,1,NULL,NULL),(60,'SMP-ASSET-O04-5','Shared office printer for forms, reports, and official communications. Assigned to Harpooner.','2026-02-21',18500.00,'unit',1,5,0.00,'SMP-ASSET-O04-5','SMP-PO-04-05','SMP-INV-04-05','SMP-PRN-O04-05',NULL,12,4,NULL,NULL,NULL,NULL,NULL,NULL,NULL,4,8,11,'GF',1,NULL,5,NULL,NULL),(61,'SMP-ASSET-O06-1','Guest seating chair for office transactions and meetings. Assigned to Quality Assurance.','2026-02-05',3500.00,'unit',1,5,0.00,'SMP-ASSET-O06-1','SMP-PO-06-01','SMP-INV-06-01',NULL,NULL,13,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,6,9,7,'GF',1,NULL,2,NULL,NULL),(62,'SMP-ASSET-O06-2','Office work table for documents, records, and office tasks. Assigned to Quality Assurance.','2026-02-04',8200.00,'unit',1,5,0.00,'SMP-ASSET-O06-2','SMP-PO-06-02','SMP-INV-06-02',NULL,NULL,13,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,6,9,8,'STF',1,NULL,1,NULL,NULL),(63,'SMP-ASSET-O06-3','Filing cabinet for forms, folders, and archived records. Assigned to Quality Assurance.','2026-02-03',9800.00,'unit',1,5,0.00,'SMP-ASSET-O06-3','SMP-PO-06-03','SMP-INV-06-03',NULL,NULL,13,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,6,9,9,'GF',1,NULL,1,NULL,NULL),(64,'SMP-ASSET-O06-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Quality Assurance.','2026-02-02',48500.00,'unit',1,5,0.00,'SMP-ASSET-O06-4','SMP-PO-06-04','SMP-INV-06-04','SMP-DTP-O06-04',NULL,13,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,6,9,10,'STF',1,NULL,1,NULL,NULL),(65,'SMP-ASSET-O06-5','Shared office printer for forms, reports, and official communications. Assigned to Quality Assurance.','2026-02-01',18500.00,'unit',1,5,0.00,'SMP-ASSET-O06-5','SMP-PO-06-05','SMP-INV-06-05','SMP-PRN-O06-05',NULL,13,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,6,8,11,'GF',1,NULL,2,NULL,NULL),(66,'SMP-ASSET-O01-1','Guest seating chair for office transactions and meetings. Assigned to Registrar Office.','2026-03-27',3500.00,'unit',1,5,0.00,'SMP-ASSET-O01-1','SMP-PO-01-01','SMP-INV-01-01',NULL,NULL,3,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,9,7,'GF',1,NULL,2,NULL,NULL),(67,'SMP-ASSET-O01-2','Office work table for documents, records, and office tasks. Assigned to Registrar Office.','2026-03-26',8200.00,'unit',1,5,0.00,'SMP-ASSET-O01-2','SMP-PO-01-02','SMP-INV-01-02',NULL,NULL,3,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,9,8,'STF',1,NULL,1,NULL,NULL),(68,'SMP-ASSET-O01-3','Filing cabinet for forms, folders, and archived records. Assigned to Registrar Office.','2026-03-25',9800.00,'unit',1,5,0.00,'SMP-ASSET-O01-3','SMP-PO-01-03','SMP-INV-01-03',NULL,NULL,3,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,9,9,'GF',1,NULL,1,NULL,NULL),(69,'SMP-ASSET-O01-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Registrar Office.','2026-03-24',48500.00,'unit',1,5,0.00,'SMP-ASSET-O01-4','SMP-PO-01-04','SMP-INV-01-04','SMP-DTP-O01-04',NULL,3,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,9,10,'STF',1,NULL,1,NULL,NULL),(70,'SMP-ASSET-O01-5','Shared office printer for forms, reports, and official communications. Assigned to Registrar Office.','2026-03-23',18500.00,'unit',1,5,0.00,'SMP-ASSET-O01-5','SMP-PO-01-05','SMP-INV-01-05','SMP-PRN-O01-05',NULL,3,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,1,8,11,'GF',1,NULL,2,NULL,NULL),(71,'SMP-ASSET-O08-1','Guest seating chair for office transactions and meetings. Assigned to Students Affairs.','2026-01-16',3500.00,'unit',1,5,0.00,'SMP-ASSET-O08-1','SMP-PO-08-01','SMP-INV-08-01',NULL,NULL,14,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,8,9,7,'GF',1,NULL,2,NULL,NULL),(72,'SMP-ASSET-O08-2','Office work table for documents, records, and office tasks. Assigned to Students Affairs.','2026-01-15',8200.00,'unit',1,5,0.00,'SMP-ASSET-O08-2','SMP-PO-08-02','SMP-INV-08-02',NULL,NULL,14,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,8,9,8,'STF',1,NULL,1,NULL,NULL),(73,'SMP-ASSET-O08-3','Filing cabinet for forms, folders, and archived records. Assigned to Students Affairs.','2026-01-14',9800.00,'unit',1,5,0.00,'SMP-ASSET-O08-3','SMP-PO-08-03','SMP-INV-08-03',NULL,NULL,14,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,8,9,9,'GF',1,NULL,1,NULL,NULL),(74,'SMP-ASSET-O08-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Students Affairs.','2026-01-13',48500.00,'unit',1,5,0.00,'SMP-ASSET-O08-4','SMP-PO-08-04','SMP-INV-08-04','SMP-DTP-O08-04',NULL,14,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,8,9,10,'STF',1,NULL,1,NULL,NULL),(75,'SMP-ASSET-O08-5','Shared office printer for forms, reports, and official communications. Assigned to Students Affairs.','2026-01-12',18500.00,'unit',1,5,0.00,'SMP-ASSET-O08-5','SMP-PO-08-05','SMP-INV-08-05','SMP-PRN-O08-05',NULL,14,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,8,8,11,'GF',1,NULL,2,NULL,NULL),(76,'SMP-ASSET-O03-1','Guest seating chair for office transactions and meetings. Assigned to Supreme Student Government.','2026-03-07',3500.00,'unit',1,5,0.00,'SMP-ASSET-O03-1','SMP-PO-03-01','SMP-INV-03-01',NULL,NULL,15,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,3,9,7,'GF',1,NULL,2,NULL,NULL),(77,'SMP-ASSET-O03-2','Office work table for documents, records, and office tasks. Assigned to Supreme Student Government.','2026-03-06',8200.00,'unit',1,5,0.00,'SMP-ASSET-O03-2','SMP-PO-03-02','SMP-INV-03-02',NULL,NULL,15,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,3,9,8,'STF',1,NULL,1,NULL,NULL),(78,'SMP-ASSET-O03-3','Filing cabinet for forms, folders, and archived records. Assigned to Supreme Student Government.','2026-03-05',9800.00,'unit',1,5,0.00,'SMP-ASSET-O03-3','SMP-PO-03-03','SMP-INV-03-03',NULL,NULL,15,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,3,9,9,'GF',1,NULL,1,NULL,NULL),(79,'SMP-ASSET-O03-4','Desktop workstation for daily encoding, printing, and reporting. Assigned to Supreme Student Government.','2026-03-04',48500.00,'unit',1,5,0.00,'SMP-ASSET-O03-4','SMP-PO-03-04','SMP-INV-03-04','SMP-DTP-O03-04',NULL,15,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,3,9,10,'STF',1,NULL,1,NULL,NULL),(80,'SMP-ASSET-O03-5','Shared office printer for forms, reports, and official communications. Assigned to Supreme Student Government.','2026-03-03',18500.00,'unit',1,5,0.00,'SMP-ASSET-O03-5','SMP-PO-03-05','SMP-INV-03-05','SMP-PRN-O03-05',NULL,15,1,NULL,NULL,NULL,NULL,NULL,NULL,NULL,3,8,11,'GF',1,NULL,2,NULL,NULL),(81,'sky-1','sky','2026-08-10',34000.00,'unit',1,5,NULL,'sky-1','dfs','sdf',NULL,NULL,5,2,NULL,NULL,NULL,NULL,NULL,NULL,NULL,5,8,1,'GF',1,11,1,NULL,NULL),(82,'BISU-2026-12','afvsdkvnkjsn','2026-08-19',65000.00,'unit',1,5,NULL,'BISU-2026-12','65465151','6523135884','2658521351',NULL,1,1,'Registered',1,1,'2026-08-19 12:21:08','2026-09-02 05:56:40','Property tag QR verified and attached.',NULL,9,8,3,'GF',2,12,1,'1787142068_g0l1mdkm_laptop-with-blue-green-background-with-blue-green-image-cloud-662214-558168.jpg',NULL),(83,'BISU-2024-1','Laptop for LMS','2024-10-23',48000.00,'unit',1,5,NULL,'BISU-2024-1','RO-GER1234','1234','SB 54232',NULL,16,2,'Registered',1,2,'2026-09-02 07:55:52','2026-09-02 08:11:14','ok',NULL,13,8,3,'GF',4,13,2,NULL,NULL),(84,'BISU-2027-1','sky new laptop','2027-10-02',50000.00,'unit',1,5,NULL,'BISU-2027-1','skyger','1234','sky234',NULL,16,1,'Registered',1,3,'2026-09-02 09:03:49','2026-09-02 09:06:35','Property tag QR verified and attached.',NULL,13,8,11,'GF',4,14,1,NULL,NULL),(85,'BISU-2026-13','Epson Printer','2026-09-10',16000.00,'unit',1,5,NULL,'BISU-2026-13','2423425','321423543','6542168546548',NULL,NULL,1,'Registered',1,6,'2026-09-10 02:10:16','2026-09-10 02:11:05','OK',NULL,NULL,8,11,'GF',3,15,1,NULL,NULL),(94,'BISU-2020-1','TEST','2020-01-01',65000.00,'unit',1,5,NULL,'BISU-2020-1','1535','313131','324325',NULL,NULL,1,'Registered',1,NULL,'2026-09-27 11:57:56',NULL,NULL,NULL,NULL,8,3,'GF',1,20,1,NULL,NULL),(95,'BISU-2026-14','Andrew','2026-09-29',65000.00,'unit',1,5,NULL,'BISU-2026-14','2131312','23424234','616512132135',NULL,NULL,7,'Registered',1,NULL,'2026-09-29 03:11:11',NULL,NULL,NULL,9,8,3,'GF',1,21,5,NULL,'unclassified'),(96,'BISU-2026-15','Andrew E','2026-09-29',55000.00,'unit',1,5,NULL,'BISU-2026-15','2424242','525433','12312321',NULL,NULL,7,'Registered',1,NULL,'2026-09-29 03:13:59',NULL,NULL,NULL,9,8,3,'GF',2,22,5,NULL,'unclassified'),(97,'BISU-2026-16','brylle','2026-09-29',55000.00,'unit',1,5,NULL,'BISU-2026-16','65464','654654654','234324',NULL,NULL,7,'Registered',1,NULL,'2026-09-29 03:49:02',NULL,NULL,NULL,9,8,3,'GF',1,23,5,NULL,'unclassified');
/*!40000 ALTER TABLE `asset` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_batch`
--

LOCK TABLES `asset_batch` WRITE;
/*!40000 ALTER TABLE `asset_batch` DISABLE KEYS */;
INSERT INTO `asset_batch` VALUES (3,4,'BATCH-20260224113518-694205','dasfafeaw',8,3,NULL,0,4,500000.00,'unit',1,'2026-02-24 18:35:18','2026-05-23 10:56:05',NULL),(6,2,'BATCH-20260224122523-AAEE23','dwadsfa',11,4,NULL,0,2,500000.00,'unit',1,'2026-02-24 19:25:23','2026-05-23 10:56:05',NULL),(8,2,'BATCH-20260224140812-240FBE','wdadaw',10,5,NULL,0,1,24000.00,'unit',1,'2026-02-24 21:08:12','2026-05-23 10:56:05',NULL),(10,6,'BATCH-20260312101020-455DCC','adawd',10,6,NULL,0,2,20000.00,'unit',1,'2026-03-12 17:10:20','2026-05-23 10:56:05',NULL),(11,7,'BATCH-20260810085441-FHKFUL','sky',8,1,'GF',0,1,34000.00,'unit',1,'2026-08-10 16:54:41','2026-08-10 16:54:41',NULL),(12,8,'BATCH-20260819122108-PCYZF8','afvsdkvnkjsn',8,3,'GF',1,1,65000.00,'unit',1,'2026-08-19 20:21:08','2026-08-19 20:21:08','1787142068_g0l1mdkm_laptop-with-blue-green-background-with-blue-green-image-cloud-662214-558168.jpg'),(13,9,'BATCH-20260902075552-SCRDNV','Laptop for LMS',8,3,'GF',1,1,48000.00,'unit',1,'2026-09-02 15:55:52','2026-09-02 15:55:52',NULL),(14,10,'BATCH-20260902090349-9VJ8VT','sky new laptop',8,11,'GF',1,1,50000.00,'unit',1,'2026-09-02 17:03:49','2026-09-02 17:03:49',NULL),(15,11,'BATCH-20260910021016-DIGY10','Epson Printer',8,11,'GF',1,1,16000.00,'unit',1,'2026-09-10 10:10:16','2026-09-10 10:10:16',NULL),(16,12,'BATCH-20260910022707-XERGGN','aircon',10,6,'GF',1,1,35500.00,'unit',1,'2026-09-10 10:27:07','2026-09-10 10:27:07',NULL),(17,13,'BATCH-20260910023046-TDY017','dadhkwaudhwaku',8,1,'GF',1,1,562000.00,'unit',1,'2026-09-10 10:30:46','2026-09-10 10:30:46',NULL),(18,13,'BATCH-20260910023046-9X9MVE','dadwadwa',8,3,'GF',1,1,65420.00,'unit',1,'2026-09-10 10:30:47','2026-09-10 10:30:47',NULL),(19,14,'BATCH-20260913035503-KITT1P','plastic chair, green',9,7,'GF',0,5,15000.00,'piece',3,'2026-09-13 11:55:03','2026-09-13 11:55:03',NULL),(20,15,'BATCH-20260927115755-8TY3DU','TEST',8,3,'GF',1,1,65000.00,'unit',1,'2026-09-27 19:57:56','2026-09-27 19:57:56',NULL),(21,16,'BATCH-20260929031111-K7IK6O','Andrew',8,3,'GF',1,1,65000.00,'unit',1,'2026-09-29 11:11:11','2026-09-29 11:11:11',NULL),(22,17,'BATCH-20260929031359-V8HVQI','Andrew E',8,3,'GF',1,1,55000.00,'unit',1,'2026-09-29 11:13:59','2026-09-29 11:13:59',NULL),(23,18,'BATCH-20260929034902-TSRNXO','brylle',8,3,'GF',1,1,55000.00,'unit',1,'2026-09-29 11:49:02','2026-09-29 11:49:02',NULL);
/*!40000 ALTER TABLE `asset_batch` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `asset_component`
--

LOCK TABLES `asset_component` WRITE;
/*!40000 ALTER TABLE `asset_component` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_component` ENABLE KEYS */;
UNLOCK TABLES;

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
  `asset_id` int(10) unsigned NOT NULL,
  `method` varchar(255) NOT NULL,
  `details` text DEFAULT NULL,
  `report_reference` varchar(255) NOT NULL,
  `report_snapshot` longtext NOT NULL,
  `recorded_by` int(10) unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `asset_disposal_plan_source_type_source_id_unique` (`source_type`,`source_id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_disposal_plan`
--

LOCK TABLES `asset_disposal_plan` WRITE;
/*!40000 ALTER TABLE `asset_disposal_plan` DISABLE KEYS */;
INSERT INTO `asset_disposal_plan` VALUES (1,'inventory_count',15,95,'Sale','','SHARED-20260929-IGLBI06S','{\"report_number\":\"SHARED-20260929-IGLBI06S\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":95,\"property_number\":\"BISU-2026-14\",\"description\":\"Andrew\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"65000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":15,\"clerk_condition_id\":5,\"remarks\":\"\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"ppe\",\"depreciation\":65000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":17,\"inspection_findings\":\"unservicesable\",\"unserviceable_reason\":\"not functionable\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:23:37+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}',1,'2026-09-28 19:27:51','2026-09-28 19:27:51'),(2,'inventory_count',14,96,'Sale','','SHARED-20260929-TEDPAA3T','{\"report_number\":\"SHARED-20260929-TEDPAA3T\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":96,\"property_number\":\"BISU-2026-15\",\"description\":\"Andrew E\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":14,\"clerk_condition_id\":5,\"remarks\":\"sample\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":1,\"physical_verification_id\":1,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":18,\"inspection_findings\":\"guba\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:44:17+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}',1,'2026-09-28 19:46:30','2026-09-28 19:46:30'),(3,'inventory_count',17,97,'Sale','','SHARED-20260929-MMSKF5IC','{\"report_number\":\"SHARED-20260929-MMSKF5IC\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":97,\"property_number\":\"BISU-2026-16\",\"description\":\"brylle\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":17,\"clerk_condition_id\":5,\"remarks\":\"\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":5,\"physical_verification_id\":null,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":19,\"inspection_findings\":\"sample\",\"unserviceable_reason\":\"sample\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:51:38+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}',1,'2026-09-28 19:53:35','2026-09-28 19:53:35');
/*!40000 ALTER TABLE `asset_disposal_plan` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `asset_lifecycle_review`
--

DROP TABLE IF EXISTS `asset_lifecycle_review`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `asset_lifecycle_review` (
  `review_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_id` int(10) unsigned NOT NULL,
  `reviewed_by` int(10) unsigned NOT NULL,
  `reviewer_name` varchar(255) NOT NULL,
  `submission_key` char(36) NOT NULL,
  `outcome` varchar(40) NOT NULL,
  `findings` text NOT NULL,
  `remarks` text NOT NULL,
  `next_review_date` date NOT NULL,
  `risk_level` varchar(40) NOT NULL,
  `assessment_json` longtext NOT NULL,
  `inspection_assignment_id` int(10) unsigned DEFAULT NULL,
  `disposal_case_id` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`review_id`),
  UNIQUE KEY `asset_lifecycle_review_submission_key_unique` (`submission_key`),
  KEY `asset_lifecycle_review_asset_id_review_id_index` (`asset_id`,`review_id`),
  KEY `asset_lifecycle_review_reviewed_by_next_review_date_index` (`reviewed_by`,`next_review_date`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_lifecycle_review`
--

LOCK TABLES `asset_lifecycle_review` WRITE;
/*!40000 ALTER TABLE `asset_lifecycle_review` DISABLE KEYS */;
INSERT INTO `asset_lifecycle_review` VALUES (1,94,1,'Juan Dela Cruz','45b23e45-02be-4e69-9939-b711d5c3617a','refer_inspection','past useful life','past useful life','2026-09-30','replacement_due','{\"lifecycle_rule_version\":1,\"warning_threshold_percent\":80,\"frequent_repair_threshold\":3,\"repair_window_months\":12,\"repair_count_window\":0,\"repair_cost_window\":0,\"repeated_fault_count_window\":0,\"asset_id\":94,\"property_number\":\"BISU-2020-1\",\"asset_name\":\"Laptop\",\"useful_life_years\":5,\"age_years\":6,\"life_percent\":135,\"age_score\":100,\"condition_score\":10,\"maintenance_score\":10,\"maintenance_count_12m\":0,\"repeated_fault_count_12m\":0,\"repair_cost_12m\":0,\"last_physical_count_date\":null,\"missing_in_physical_count\":1,\"location_mismatch_flag\":0,\"condition_mismatch_flag\":0,\"status_inconsistent_flag\":0,\"maintenance_overdue_flag\":0,\"condition_rate_id\":1,\"status_id\":1,\"predicted_replacement_year\":2025,\"risk_level\":\"replacement_due\",\"risk_score\":100,\"recommendation\":\"Verify asset existence, location and condition, reconcile records, and review the remaining risk factors.\",\"triggered_rules_json\":\"[\\\"Physical count verification overdue\\\",\\\"Lifecycle threshold reached\\\"]\",\"alert_tags_json\":\"[\\\"physical_count_overdue\\\",\\\"due_for_inspection\\\"]\"}',12,NULL,'2026-09-27 04:01:16'),(2,94,1,'Juan Dela Cruz','a40d40a3-bb10-40e9-8d38-88b231ee4ff3','continue_monitoring','operates normally','continue monitor','2026-10-30','replacement_due','{\"lifecycle_rule_version\":1,\"warning_threshold_percent\":80,\"frequent_repair_threshold\":3,\"repair_window_months\":12,\"repair_count_window\":0,\"repair_cost_window\":0,\"repeated_fault_count_window\":0,\"asset_id\":94,\"property_number\":\"BISU-2020-1\",\"asset_name\":\"Laptop\",\"useful_life_years\":5,\"age_years\":6,\"life_percent\":135,\"age_score\":100,\"condition_score\":10,\"maintenance_score\":10,\"maintenance_count_12m\":0,\"repeated_fault_count_12m\":0,\"repair_cost_12m\":0,\"last_physical_count_date\":null,\"missing_in_physical_count\":1,\"location_mismatch_flag\":0,\"condition_mismatch_flag\":0,\"status_inconsistent_flag\":0,\"maintenance_overdue_flag\":0,\"condition_rate_id\":1,\"status_id\":1,\"predicted_replacement_year\":2025,\"risk_level\":\"replacement_due\",\"risk_score\":100,\"recommendation\":\"Verify asset existence, location and condition, reconcile records, and review the remaining risk factors.\",\"triggered_rules_json\":\"[\\\"Physical count verification overdue\\\",\\\"Lifecycle threshold reached\\\"]\",\"alert_tags_json\":\"[\\\"physical_count_overdue\\\",\\\"due_for_inspection\\\"]\"}',12,NULL,'2026-09-27 04:12:50');
/*!40000 ALTER TABLE `asset_lifecycle_review` ENABLE KEYS */;
UNLOCK TABLES;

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
  CONSTRAINT `fk_aml_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_aml_requested_by_user` FOREIGN KEY (`requested_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_asset_maintenance_log_technician_user` FOREIGN KEY (`technician_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_maintenance_log`
--

LOCK TABLES `asset_maintenance_log` WRITE;
/*!40000 ALTER TABLE `asset_maintenance_log` DISABLE KEYS */;
INSERT INTO `asset_maintenance_log` VALUES (5,1,'2026-03-10',NULL,'2026-03-08 23:59:59','Repair','resolved','The touch pad is not working',26,'kotloi','45652165',0.00,0.00,'asdawfddadsd',2,'Naka off ang touchpad sa settings',NULL,'2026-03-09 00:05:39','2026-06-09 12:22:30',NULL,NULL,NULL),(6,1,'2026-03-08',NULL,'2026-07-25 23:59:59','Repair','resolved','sdadawdwa',27,'cheche sdadw','415132189',0.00,20.69,NULL,2,'desktop cleaning',NULL,'2026-03-09 00:30:03','2026-07-25 11:44:23',NULL,NULL,NULL),(7,13,'2026-03-09',NULL,'2026-03-09 23:59:59','Repair','resolved','di na mo andar',26,'kotloi','45652165',1000.00,10.75,'padung nako',2,'wa ra d i toy gasolina',NULL,'2026-03-09 13:14:17','2026-06-09 12:22:30',NULL,NULL,NULL),(8,1,'2026-03-11',NULL,NULL,'Repair','declined','naguba',NULL,NULL,NULL,0.00,0.00,NULL,2,NULL,NULL,'2026-03-11 13:45:29','2026-05-23 10:56:05',NULL,NULL,NULL),(9,43,'2026-07-23',NULL,'2026-07-24 23:59:59','Checkup','resolved','Checkup started from asset QR scan',25,'ramwell CutiePie','15613215',0.00,44.93,NULL,NULL,'functioning properly',NULL,'2026-07-23 11:04:14','2026-07-24 06:26:32',NULL,NULL,NULL),(10,9,'2026-07-25',NULL,'2026-09-27 23:59:59','Checkup','resolved','Checkup started from asset QR scan',27,'cheche sdadw','415132189',1540.00,1556.27,NULL,NULL,'repair',NULL,'2026-07-25 11:43:31','2026-09-27 12:56:33',2,27,'2026-09-26 20:56:33'),(11,25,'2026-07-28','2026-07-28 05:44:07',NULL,'Repair','ongoing','Repair started from asset QR scan',27,'cheche sdadw','415132189',0.00,0.00,NULL,NULL,NULL,NULL,'2026-07-28 13:44:07','2026-07-28 13:44:07',NULL,NULL,NULL),(12,13,'2026-09-05',NULL,'2026-09-05 03:58:45','Return Request','resolved','guba',NULL,NULL,NULL,0.00,0.00,NULL,2,'Return request accepted by Property Custodian. Asset forwarded for returned-asset inspection.',NULL,'2026-09-05 09:52:55','2026-09-05 11:58:45',NULL,NULL,NULL),(13,1,'2026-09-06',NULL,'2026-09-06 07:28:38','Return Request','resolved','aedawadaw',NULL,NULL,NULL,0.00,0.00,NULL,2,'Inspected asset physically received. Return completed.',NULL,'2026-09-06 12:32:42','2026-09-06 15:28:38',NULL,NULL,NULL),(14,40,'2026-09-10',NULL,'2026-09-29 02:23:09','Return Request','resolved','sky',NULL,NULL,NULL,0.00,0.00,NULL,2,'Inspected asset physically received. Return completed.',NULL,'2026-09-10 12:01:33','2026-09-29 10:23:09',NULL,NULL,NULL);
/*!40000 ALTER TABLE `asset_maintenance_log` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_return`
--

LOCK TABLES `asset_return` WRITE;
/*!40000 ALTER TABLE `asset_return` DISABLE KEYS */;
INSERT INTO `asset_return` VALUES (1,13,1,3,1,'completed',1,'2026-09-06 07:25:20',1,'2026-09-06 07:28:38','Supply Office','All good',5,'2026-09-05 21:45:12','2026-09-05 23:28:38'),(2,14,40,27,23,'completed',1,'2026-09-10 04:06:59',1,'2026-09-29 02:23:09','Supply Office','good',10,'2026-09-09 20:05:49','2026-09-28 18:23:09');
/*!40000 ALTER TABLE `asset_return` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `asset_transfer_logs`
--

LOCK TABLES `asset_transfer_logs` WRITE;
/*!40000 ALTER TABLE `asset_transfer_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_transfer_logs` ENABLE KEYS */;
UNLOCK TABLES;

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
  KEY `asset_transfer_request_status_index` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `asset_transfer_request`
--

LOCK TABLES `asset_transfer_request` WRITE;
/*!40000 ALTER TABLE `asset_transfer_request` DISABLE KEYS */;
/*!40000 ALTER TABLE `asset_transfer_request` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `audit_trail`
--

LOCK TABLES `audit_trail` WRITE;
/*!40000 ALTER TABLE `audit_trail` DISABLE KEYS */;
INSERT INTO `audit_trail` VALUES (1,'Added new asset: BISU-2026-1','2026-02-10 19:53:07',1,NULL),(2,'Added new asset: BISU-2026-2','2026-02-10 20:18:55',1,NULL),(3,'Added new asset: BISU-2026-3','2026-02-11 08:17:52',1,NULL),(4,'Started inspection assignment #1','2026-08-19 12:39:41',28,NULL),(5,'Started inspection assignment #1','2026-08-19 12:40:49',28,NULL),(6,'Started inspection assignment #1','2026-08-19 13:45:23',28,NULL),(7,'Started inspection assignment #1','2026-08-19 13:45:47',28,NULL),(8,'Completed inspection assignment #1','2026-08-19 20:54:06',28,NULL),(9,'Scanned QR for inspection assignment #1','2026-09-02 05:56:40',28,NULL),(10,'Started inspection assignment #2','2026-09-02 07:57:14',28,NULL),(11,'Completed inspection assignment #2','2026-09-02 08:11:14',28,NULL),(12,'Started inspection assignment #3','2026-09-02 09:04:47',28,NULL),(13,'Completed inspection assignment #3','2026-09-02 09:05:03',28,NULL),(14,'Scanned QR for inspection assignment #3','2026-09-02 09:06:35',28,NULL),(15,'Started inspection assignment #4','2026-09-05 06:14:02',28,NULL),(16,'Disposal case #1 marked as candidate.','2026-09-05 10:09:31',1,NULL),(17,'Disposal case #1 marked as candidate.','2026-09-05 10:10:19',1,NULL),(18,'Finalized disposal #1 for disposal case #1.','2026-09-05 11:00:31',1,NULL),(19,'Assigned inspection #5 for return request #13.','2026-09-06 05:45:12',1,NULL),(20,'Sent return request #13 for inspection before approval.','2026-09-06 05:45:12',1,NULL),(21,'Started inspection assignment #5','2026-09-06 07:23:16',28,NULL),(22,'Completed inspection assignment #5','2026-09-06 07:23:47',28,NULL),(23,'Approved inspected return #13; awaiting physical receipt.','2026-09-06 07:25:20',1,NULL),(24,'Received asset for return request #13.','2026-09-06 07:28:38',1,NULL),(25,'Started inspection assignment #6','2026-09-10 02:10:40',28,NULL),(26,'Completed inspection assignment #6','2026-09-10 02:11:05',28,NULL),(27,'Started inspection assignment #7','2026-09-10 02:28:04',28,NULL),(28,'Started inspection assignment #9','2026-09-10 03:25:50',28,NULL),(29,'Assigned inspection #10 for return request #14.','2026-09-10 04:05:49',1,NULL),(30,'Sent return request #14 for inspection before approval.','2026-09-10 04:05:49',1,NULL),(31,'Started inspection assignment #10','2026-09-10 04:06:10',28,NULL),(32,'Completed inspection assignment #10','2026-09-10 04:06:30',28,NULL),(33,'Approved inspected return #14; awaiting physical receipt.','2026-09-10 04:06:59',1,NULL),(34,'Started inspection assignment #11','2026-09-13 04:02:59',28,NULL),(35,'Maintenance completed','2026-09-27 04:56:33',27,'{\"maintenance_log_id\":10,\"asset_id\":9,\"previous_condition_rate_id\":null,\"resulting_condition_rate_id\":2,\"outcome\":\"resolved\",\"asset_status_id\":1}'),(36,'Lifecycle review recorded','2026-09-27 12:01:16',1,'{\"review_id\":1,\"asset_id\":94,\"outcome\":\"refer_inspection\",\"next_review_date\":\"2026-09-30\",\"inspection_assignment_id\":12}'),(37,'Started inspection assignment #12','2026-09-27 12:04:28',28,NULL),(38,'Completed inspection assignment #12','2026-09-27 12:07:26',28,NULL),(39,'Lifecycle review recorded','2026-09-27 12:12:50',1,'{\"review_id\":2,\"asset_id\":94,\"outcome\":\"continue_monitoring\",\"next_review_date\":\"2026-10-30\",\"inspection_assignment_id\":\"12\"}'),(40,'Started inspection assignment #14','2026-09-29 02:06:06',28,NULL),(41,'Received asset for return request #14.','2026-09-29 02:23:09',1,NULL),(42,'Completed inspection assignment #14','2026-09-29 02:49:34',28,NULL),(43,'Started inspection assignment #13','2026-09-29 02:56:19',28,NULL),(44,'Started inspection assignment #15','2026-09-29 03:03:08',28,NULL),(45,'Completed inspection assignment #15','2026-09-29 03:05:20',28,NULL),(46,'Started inspection assignment #16','2026-09-29 03:05:30',28,NULL),(47,'Completed inspection assignment #16','2026-09-29 03:06:07',28,NULL),(48,'Started inspection assignment #17','2026-09-29 03:24:22',28,NULL),(49,'Completed inspection assignment #17','2026-09-29 03:24:53',28,NULL),(50,'Disposal verification for inventory count #15 (BISU-2026-14) marked as candidate.','2026-09-29 03:27:51',1,NULL),(51,'Finalized disposal #2 for inventory count #15 (BISU-2026-14).','2026-09-29 03:28:39',1,NULL),(52,'Started inspection assignment #18','2026-09-29 03:44:35',28,NULL),(53,'Completed inspection assignment #18','2026-09-29 03:45:08',28,NULL),(54,'Disposal verification for inventory count #14 (BISU-2026-15) marked as candidate.','2026-09-29 03:46:30',1,NULL),(55,'Finalized disposal #3 for inventory count #14 (BISU-2026-15).','2026-09-29 03:46:58',1,NULL),(56,'Started inspection assignment #19','2026-09-29 03:51:59',28,NULL),(57,'Completed inspection assignment #19','2026-09-29 03:52:19',28,NULL),(58,'Disposal verification for inventory count #17 (BISU-2026-16) marked as candidate.','2026-09-29 03:53:35',1,NULL),(59,'Finalized disposal #4 for inventory count #17 (BISU-2026-16).','2026-09-29 03:54:08',1,NULL);
/*!40000 ALTER TABLE `audit_trail` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `classification`
--

LOCK TABLES `classification` WRITE;
/*!40000 ALTER TABLE `classification` DISABLE KEYS */;
INSERT INTO `classification` VALUES (8,'ICT Equipment','ICTE',5),(9,'Office Furniture and Fixtures','OFFI',10),(10,'Machinery and Equipment','MACH',10),(11,'Transportation Equipment','TRAN',7);
/*!40000 ALTER TABLE `classification` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `condition_rate`
--

LOCK TABLES `condition_rate` WRITE;
/*!40000 ALTER TABLE `condition_rate` DISABLE KEYS */;
INSERT INTO `condition_rate` VALUES (1,'New',NULL),(2,'Good',NULL),(3,'Fair',NULL),(4,'Poor',NULL),(5,'Unserviceable',NULL);
/*!40000 ALTER TABLE `condition_rate` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `delivery`
--

LOCK TABLES `delivery` WRITE;
/*!40000 ALTER TABLE `delivery` DISABLE KEYS */;
INSERT INTO `delivery` VALUES (2,'DEL-20260224122523-132DA4',1,'12345','6789','2026-02-24','2026-02-24 19:25:23','2026-05-23 10:56:05'),(4,'DEL-LEGACY-BATCH-3',1,'05151215','1111111','2026-02-24','2026-02-24 21:33:37','2026-05-23 10:56:05'),(6,'DEL-20260312101020-9082A4',NULL,'sffeef','02165swds','2026-03-12','2026-03-12 17:10:20','2026-05-23 10:56:05'),(7,'DEL-20260810085441-W3GHEL',1,'dfs','sdf','2026-08-10','2026-08-10 16:54:41','2026-08-10 16:54:41'),(8,'DEL-20260819122108-CBWBKX',2,'65465151','6523135884','2026-08-19','2026-08-19 20:21:08','2026-08-19 20:21:08'),(9,'DEL-20260902075552-5OUT4K',4,'RO-GER1234','1234','2024-10-23','2026-09-02 15:55:52','2026-09-02 15:55:52'),(10,'DEL-20260902090349-Z9LZMB',4,'skyger','1234','2027-10-02','2026-09-02 17:03:49','2026-09-02 17:03:49'),(11,'DEL-20260910021016-FXKREJ',3,'2423425','321423543','2026-09-10','2026-09-10 10:10:16','2026-09-10 10:10:16'),(12,'DEL-20260910022707-K6B5ZM',1,'24354325346','432543635','2026-09-10','2026-09-10 10:27:07','2026-09-10 10:27:07'),(13,'DEL-20260910023046-DDEILW',1,'15423534632','4234235423','2026-09-10','2026-09-10 10:30:46','2026-09-10 10:30:46'),(14,'DEL-20260913035503-SE3UL1',1,'11111111','222222222','2026-09-13','2026-09-13 11:55:03','2026-09-13 11:55:03'),(15,'DEL-20260927115756-X5IHZ9',1,'1535','313131','2020-01-01','2026-09-27 19:57:56','2026-09-27 19:57:56'),(16,'DEL-20260929031111-CBQ2HF',1,'2131312','23424234','2026-09-29','2026-09-29 11:11:11','2026-09-29 11:11:11'),(17,'DEL-20260929031359-IVR5XO',2,'2424242','525433','2026-09-29','2026-09-29 11:13:59','2026-09-29 11:13:59'),(18,'DEL-20260929034902-D0EDBX',1,'65464','654654654','2026-09-29','2026-09-29 11:49:02','2026-09-29 11:49:02');
/*!40000 ALTER TABLE `delivery` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `department`
--

LOCK TABLES `department` WRITE;
/*!40000 ALTER TABLE `department` DISABLE KEYS */;
INSERT INTO `department` VALUES (1,'College of Sciences',NULL),(2,'College of Teacher Education',NULL),(3,'College of Business and Management',NULL),(4,'College of Fisheries and Marine Sciences',NULL);
/*!40000 ALTER TABLE `department` ENABLE KEYS */;
UNLOCK TABLES;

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
  KEY `idx_disposal_type` (`disposal_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `disposal`
--

LOCK TABLES `disposal` WRITE;
/*!40000 ALTER TABLE `disposal` DISABLE KEYS */;
INSERT INTO `disposal` VALUES (1,'2026-09-05','dwadwadwa',NULL,NULL,13,1,NULL,1,'dwadwadwa','sdadw','2026-09-05 11:00:31','2026-09-05 11:00:31',NULL,NULL),(2,'2026-09-29','dadas',NULL,'515',95,6,15,1,'dadas','Reason for unserviceable condition: not functionable\ndone inspection\\nReport: SHARED-20260929-IGLBI06S; ','2026-09-29 03:28:39','2026-09-29 03:28:39','',25000.00),(3,'2026-09-29','sample',NULL,'sample',96,6,14,1,'sample','Reason for unserviceable condition: not functioning\ndone inspection\\nReport: SHARED-20260929-TEDPAA3T; ','2026-09-29 03:46:58','2026-09-29 03:46:58','',20000.00),(4,'2026-09-29','sample',NULL,'sample',97,6,17,1,'sample','Reason for unserviceable condition: sample\nsample\\nReport: SHARED-20260929-MMSKF5IC; ','2026-09-29 03:54:08','2026-09-29 03:54:08','',20000.00);
/*!40000 ALTER TABLE `disposal` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `disposal_case`
--

LOCK TABLES `disposal_case` WRITE;
/*!40000 ALTER TABLE `disposal_case` DISABLE KEYS */;
INSERT INTO `disposal_case` VALUES (1,13,'return_inspection',4,28,1,1,'Returned asset inspected as Needs Replacement.','need for replacement','sdadw','disposed','2026-09-05','Auction','dwadwadwa','sdadw',1,'2026-09-05 06:49:46','2026-09-05 11:00:31'),(2,40,'return_inspection',10,28,NULL,NULL,'Asset inspected as Unserviceable after return or maintenance review.','sadada',NULL,'inspector_reviewed',NULL,NULL,NULL,NULL,NULL,'2026-09-29 02:23:09','2026-09-29 02:23:09');
/*!40000 ALTER TABLE `disposal_case` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `disposal_type`
--

LOCK TABLES `disposal_type` WRITE;
/*!40000 ALTER TABLE `disposal_type` DISABLE KEYS */;
INSERT INTO `disposal_type` VALUES (1,'Auction'),(2,'Destruction'),(3,'Donation'),(4,'Transfer'),(5,'Other'),(6,'Sale');
/*!40000 ALTER TABLE `disposal_type` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `fund_source`
--

LOCK TABLES `fund_source` WRITE;
/*!40000 ALTER TABLE `fund_source` DISABLE KEYS */;
INSERT INTO `fund_source` VALUES (1,'GF','General Fund','2026-08-18 20:50:30','2026-08-18 20:50:30'),(2,'STF','Special Trust Fund','2026-08-18 20:50:30','2026-08-18 20:50:30');
/*!40000 ALTER TABLE `fund_source` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inspection_assignment`
--

LOCK TABLES `inspection_assignment` WRITE;
/*!40000 ALTER TABLE `inspection_assignment` DISABLE KEYS */;
INSERT INTO `inspection_assignment` VALUES (1,NULL,NULL,NULL,NULL,'Asset',82,28,1,'2026-08-19 12:21:08','Verify new asset registration','Normal','Completed',NULL,NULL,NULL,'2026-08-19 12:39:41','2026-09-02 05:56:40','2026-08-19 12:21:08','2026-09-02 05:56:40'),(2,NULL,NULL,NULL,NULL,'Asset',83,28,1,'2026-09-02 07:55:52','Verify new asset registration','Normal','Completed',NULL,NULL,NULL,'2026-09-02 07:57:14','2026-09-05 09:27:08','2026-09-02 07:55:52','2026-09-05 01:27:08'),(3,NULL,NULL,NULL,NULL,'Asset',84,28,1,'2026-09-02 09:03:49','Verify new asset registration','Normal','Completed',NULL,NULL,NULL,'2026-09-02 09:04:47','2026-09-02 09:06:35','2026-09-02 09:03:49','2026-09-02 09:06:35'),(4,NULL,NULL,NULL,NULL,'Return',13,28,1,'2026-09-05 03:58:45','Returned asset inspection - determine if available, for repair, or for disposal.','High','Completed',NULL,NULL,NULL,'2026-09-05 06:14:02','2026-09-05 06:49:46','2026-09-05 03:58:45','2026-09-05 06:49:46'),(5,NULL,NULL,NULL,NULL,'Return',1,28,1,'2026-09-06 05:45:12','Returned asset inspection for return request #13','High','Completed',NULL,NULL,NULL,'2026-09-06 07:23:16','2026-09-06 07:23:47','2026-09-06 05:45:12','2026-09-06 07:23:47'),(6,NULL,11,3,'2423425','Delivery',85,28,1,'2026-09-10 02:10:16','Verify new asset delivery for PO 2423425','Normal','Completed',NULL,NULL,NULL,'2026-09-10 02:10:40','2026-09-10 02:11:05','2026-09-10 02:10:16','2026-09-10 02:11:05'),(10,NULL,NULL,NULL,NULL,'Return',40,28,1,'2026-09-10 04:05:49','Returned asset inspection for return request #14','High','Completed',NULL,NULL,NULL,'2026-09-10 04:06:10','2026-09-10 04:06:30','2026-09-10 04:05:49','2026-09-10 04:06:30'),(12,NULL,NULL,NULL,NULL,'Asset',94,28,1,'2026-09-27 12:01:16','Lifecycle review: past useful life','High','Completed',NULL,NULL,NULL,'2026-09-27 12:04:28','2026-09-27 12:07:26','2026-09-27 12:01:16','2026-09-27 12:07:26'),(13,8,NULL,NULL,NULL,'Asset',54,28,NULL,'2026-09-28 02:28:39','Inventory scan requires verification: condition mismatch.','High','In Progress',NULL,NULL,NULL,'2026-09-29 02:56:19',NULL,'2026-09-28 02:28:39','2026-09-29 02:56:19'),(14,10,NULL,NULL,NULL,'Asset',53,28,NULL,'2026-09-28 02:45:39','Inventory scan requires verification: condition mismatch.','High','Completed',NULL,NULL,NULL,'2026-09-29 02:06:05','2026-09-29 02:49:33','2026-09-28 02:45:39','2026-09-29 02:49:33'),(15,12,NULL,NULL,NULL,'Asset',60,28,1,'2026-09-29 03:02:08','SHARED-20260929-QZNIVVFM; scheduled 2026-09-29: inspect','High','Completed',NULL,NULL,NULL,'2026-09-29 03:03:08','2026-09-29 03:05:19','2026-09-29 03:02:08','2026-09-29 03:05:19'),(16,11,NULL,NULL,NULL,'Asset',55,28,1,'2026-09-29 03:02:08','SHARED-20260929-QZNIVVFM; scheduled 2026-09-29: inspect','High','Completed',NULL,NULL,NULL,'2026-09-29 03:05:30','2026-09-29 03:06:07','2026-09-29 03:02:08','2026-09-29 03:06:07'),(17,15,NULL,NULL,NULL,'Asset',95,28,1,'2026-09-29 03:23:37','SHARED-20260929-IGLBI06S; scheduled 2026-09-29: inspect','High','Completed',NULL,NULL,NULL,'2026-09-29 03:24:22','2026-09-29 03:24:53','2026-09-29 03:23:37','2026-09-29 03:24:53'),(18,14,NULL,NULL,NULL,'Asset',96,28,1,'2026-09-29 03:44:17','SHARED-20260929-TEDPAA3T; scheduled 2026-09-29: inspect','High','Completed',NULL,NULL,NULL,'2026-09-29 03:44:35','2026-09-29 03:45:08','2026-09-29 03:44:17','2026-09-29 03:45:08'),(19,17,NULL,NULL,NULL,'Asset',97,28,1,'2026-09-29 03:51:38','SHARED-20260929-MMSKF5IC; scheduled 2026-09-29: inspect','High','Completed',NULL,NULL,NULL,'2026-09-29 03:51:59','2026-09-29 03:52:19','2026-09-29 03:51:38','2026-09-29 03:52:19');
/*!40000 ALTER TABLE `inspection_assignment` ENABLE KEYS */;
UNLOCK TABLES;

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
  KEY `idx_inspection_record_assignment` (`inspection_assignment_id`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inspection_record`
--

LOCK TABLES `inspection_record` WRITE;
/*!40000 ALTER TABLE `inspection_record` DISABLE KEYS */;
INSERT INTO `inspection_record` VALUES (1,82,28,1,'2026-08-19','Room 1',1,1,1,1,'Goods','Goods','Details Approved','2026-08-19 20:54:06','2026-08-19 20:54:06',NULL,NULL),(2,82,28,1,'2026-09-02','Room 1',1,1,1,1,'Property tag QR scan matched the approved asset record.','Final tag verification completed.','Tag Verified','2026-09-02 05:56:40','2026-09-02 05:56:40',NULL,NULL),(3,83,28,2,'2026-09-02','LMS',1,1,1,1,'ok','ok','Details Approved','2026-09-02 08:11:14','2026-09-02 08:11:14',NULL,NULL),(4,84,28,3,'2026-09-02','LMS',1,1,1,1,'ok','ok','Details Approved','2026-09-02 09:05:03','2026-09-02 09:05:03',NULL,NULL),(5,84,28,3,'2026-09-02','LMS',1,1,1,1,'Property tag QR scan matched the approved asset record.','Final tag verification completed.','Tag Verified','2026-09-02 09:06:35','2026-09-02 09:06:35',NULL,NULL),(6,13,28,4,'2026-09-05','Campus Grounds - Campus Motor Pool',5,1,1,1,'need for replacement','dispose','Completed','2026-09-05 06:49:46','2026-09-05 06:49:46',NULL,NULL),(7,1,28,5,'2026-09-06','Administrative Building - Records Processing Area',2,1,1,1,'goods','goods pa','Completed','2026-09-06 07:23:47','2026-09-06 07:23:47',NULL,NULL),(8,85,28,6,'2026-09-10','-',1,1,1,1,'all goods','OK','Details Approved','2026-09-10 02:11:05','2026-09-10 02:11:05',NULL,NULL),(9,40,28,10,'2026-09-10','Room 1',5,1,1,1,'sadada','sadasda','Completed','2026-09-10 04:06:30','2026-09-10 04:06:30',NULL,NULL),(10,94,28,12,'2026-09-27','office',2,1,1,1,'Laptop operates normally','','Completed','2026-09-27 12:07:26','2026-09-27 12:07:26',NULL,NULL),(11,53,28,14,'2026-09-29','Administrative Building - QA Documentation Room',5,1,1,1,'Unserviceable','done inspection','Completed','2026-09-29 02:49:33','2026-09-29 02:49:33',NULL,'guba'),(12,60,28,15,'2026-09-29','Administrative Building - Culture and Arts Main Area',5,1,1,1,'for disposal','done inspection','Completed','2026-09-29 03:05:19','2026-09-29 03:05:19',NULL,'not functioning'),(13,55,28,16,'2026-09-29','Administrative Building - QA Documentation Room',5,1,1,1,'for disposal','done inspection','Completed','2026-09-29 03:06:07','2026-09-29 03:06:07',NULL,'not functioning'),(14,95,28,17,'2026-09-29','COS Office',5,1,1,1,'unservicesable','done inspection','Completed','2026-09-29 03:24:53','2026-09-29 03:24:53',NULL,'not functionable'),(15,96,28,18,'2026-09-29','COS Office',5,1,1,1,'guba','done inspection','Completed','2026-09-29 03:45:08','2026-09-29 03:45:08',NULL,'not functioning'),(16,97,28,19,'2026-09-29','COS Office',5,1,1,1,'sample','sample','Completed','2026-09-29 03:52:19','2026-09-29 03:52:19',NULL,'sample');
/*!40000 ALTER TABLE `inspection_record` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_count`
--

LOCK TABLES `inventory_count` WRITE;
/*!40000 ALTER TABLE `inventory_count` DISABLE KEYS */;
INSERT INTO `inventory_count` VALUES (8,7,54,NULL,2,'2026-09-28 02:28:38','goods',NULL,1,'SMP-ASSET-O02-4','2026-09-28 02:28:38',0,1,0,'pending','pending','pending','2026-09-28 02:28:38','2026-09-28 02:28:38','Guidance',NULL,NULL,NULL,NULL,NULL,NULL),(9,7,51,NULL,2,'2026-09-28 02:29:21','all goods',NULL,1,'SMP-ASSET-O02-1','2026-09-28 02:29:21',0,1,1,'pending','pending','pending','2026-09-28 02:29:21','2026-09-28 02:29:21','Guidance',NULL,NULL,NULL,NULL,NULL,NULL),(10,7,53,NULL,2,'2026-09-28 02:45:39','goods',NULL,1,'SMP-ASSET-O02-3','2026-09-28 02:45:38',0,1,0,'confirmed','confirmed','inspector_reviewed','2026-09-28 02:45:38','2026-09-29 02:49:33','Guidance',28,28,'Reason for unserviceable condition: guba\ndone inspection','Reason for unserviceable condition: guba\ndone inspection','Reason for unserviceable condition: guba\ndone inspection',NULL),(11,7,55,NULL,5,'2026-09-29 02:34:44','unserviceable',6,NULL,'SMP-ASSET-O02-5','2026-09-29 02:34:44',0,1,0,'confirmed','confirmed','inspector_reviewed','2026-09-29 02:34:44','2026-09-29 03:06:07','Administrative Building - QA Documentation Room',28,28,'Reason for unserviceable condition: not functioning\ndone inspection','Reason for unserviceable condition: not functioning\ndone inspection','Reason for unserviceable condition: not functioning\ndone inspection',NULL),(12,7,60,NULL,5,'2026-09-29 02:51:34','guba',6,NULL,'SMP-ASSET-O04-5','2026-09-29 02:51:34',0,1,0,'confirmed','confirmed','inspector_reviewed','2026-09-29 02:51:34','2026-09-29 03:05:19','Administrative Building - Culture and Arts Main Area',28,28,'Reason for unserviceable condition: not functioning\ndone inspection','Reason for unserviceable condition: not functioning\ndone inspection','Reason for unserviceable condition: not functioning\ndone inspection',NULL),(13,7,58,NULL,5,'2026-09-29 03:00:19','guba',6,NULL,'SMP-ASSET-O04-3','2026-09-29 03:00:19',0,1,0,'pending','pending','pending','2026-09-29 03:00:19','2026-09-29 03:00:19','Administrative Building - Culture and Arts Main Area',NULL,NULL,NULL,NULL,NULL,NULL),(14,7,96,NULL,1,'2026-09-29 03:16:52','goods',6,NULL,'BISU-2026-15','2026-09-29 03:16:52',0,1,1,'confirmed','confirmed','disposed','2026-09-29 03:16:52','2026-09-29 03:46:58','COS Office',28,28,'Reason for unserviceable condition: not functioning\ndone inspection','Reason for unserviceable condition: not functioning\ndone inspection','Reason for unserviceable condition: not functioning\ndone inspection\\nReport: SHARED-20260929-TEDPAA3T; ',1),(15,7,95,NULL,5,'2026-09-29 03:20:12','',6,NULL,'BISU-2026-14','2026-09-29 03:20:12',0,1,0,'confirmed','confirmed','disposed','2026-09-29 03:20:12','2026-09-29 03:28:39','COS Office',28,28,'Reason for unserviceable condition: not functionable\ndone inspection','Reason for unserviceable condition: not functionable\ndone inspection','Reason for unserviceable condition: not functionable\ndone inspection\\nReport: SHARED-20260929-IGLBI06S; ',1),(16,7,NULL,NULL,5,'2026-09-29 03:30:47','',6,NULL,'BISU-2026-15','2026-09-29 03:30:47',1,1,0,'confirmed','pending','pending','2026-09-29 03:30:47','2026-09-29 03:34:09','COS Office',28,NULL,'done',NULL,NULL,NULL),(17,7,97,NULL,5,'2026-09-29 03:50:06','',6,NULL,'BISU-2026-16','2026-09-29 03:50:06',0,1,0,'confirmed','confirmed','disposed','2026-09-29 03:50:06','2026-09-29 03:54:08','COS Office',28,28,'Reason for unserviceable condition: sample\nsample','Reason for unserviceable condition: sample\nsample','Reason for unserviceable condition: sample\nsample\\nReport: SHARED-20260929-MMSKF5IC; ',1);
/*!40000 ALTER TABLE `inventory_count` ENABLE KEYS */;
UNLOCK TABLES;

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
  `revision_number` int(10) unsigned NOT NULL DEFAULT 1,
  `reopened_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`inventory_count_session_id`),
  KEY `idx_ics_status_id` (`status_id`),
  KEY `idx_ics_started_by_user_id` (`started_by_user_id`),
  KEY `inventory_count_session_parent_inventory_session_id_index` (`parent_inventory_session_id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_count_session`
--

LOCK TABLES `inventory_count_session` WRITE;
/*!40000 ALTER TABLE `inventory_count_session` DISABLE KEYS */;
INSERT INTO `inventory_count_session` VALUES (2,NULL,NULL,NULL,'',16,NULL,'sample','office',1,'Registrar Office',1,6,NULL,'2026-08-29 08:16:10',NULL,'2026-03-30 05:06:51','2026-08-29 08:18:30','{\"office_ids\":[1],\"offices\":[{\"office_id\":1,\"office_name\":\"Registrar Office\",\"department_id\":null,\"department_name\":null}]}',NULL,NULL,NULL,1,NULL),(4,NULL,NULL,NULL,'',12,NULL,'CBM and CFMS Office Inventory','office',NULL,'CBM Office, CFMS Office',1,6,NULL,NULL,NULL,'2026-04-06 13:31:14','2026-04-06 13:31:14','{\"office_ids\":[10,11],\"offices\":[{\"office_id\":10,\"office_name\":\"CBM Office\",\"department_id\":3,\"department_name\":\"College of Business and Management\"},{\"office_id\":11,\"office_name\":\"CFMS Office\",\"department_id\":4,\"department_name\":\"College of Fisheries and Marine Sciences\"}]}',NULL,NULL,NULL,1,NULL),(5,NULL,NULL,NULL,'',13,NULL,'Guidance, Harpooner and Registrar Inventory','office',NULL,'Guidance, Harpooner, +1 more',1,6,NULL,'2026-09-07 23:23:43',NULL,'2026-04-06 13:32:32','2026-09-07 23:23:43','{\"office_ids\":[2,4,1],\"offices\":[{\"office_id\":2,\"office_name\":\"Guidance\",\"department_id\":null,\"department_name\":null},{\"office_id\":4,\"office_name\":\"Harpooner\",\"department_id\":null,\"department_name\":null},{\"office_id\":1,\"office_name\":\"Registrar Office\",\"department_id\":null,\"department_name\":null}]}',NULL,NULL,NULL,1,NULL),(6,NULL,NULL,NULL,'',12,NULL,'COS inventory','department',1,'College of Sciences',1,6,NULL,NULL,NULL,'2026-04-07 07:00:49','2026-04-07 07:00:49','{\"department_id\":1,\"department_name\":\"College of Sciences\"}',NULL,NULL,NULL,1,NULL),(7,2026,NULL,NULL,NULL,13,NULL,'Inventory 2026','all',NULL,'All Assets',6,6,NULL,'2026-09-07 03:47:19',NULL,'2026-09-07 03:47:19','2026-09-28 01:53:29','{}',NULL,NULL,NULL,1,NULL);
/*!40000 ALTER TABLE `inventory_count_session` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_helper_invitation`
--

LOCK TABLES `inventory_helper_invitation` WRITE;
/*!40000 ALTER TABLE `inventory_helper_invitation` DISABLE KEYS */;
INSERT INTO `inventory_helper_invitation` VALUES (1,7,9,'','d935309a0b7252eacacfd7938d93641c4fcb19c864529892f8cb7e2c399167fb',6,NULL,'2026-09-07 22:30:19',NULL,'2026-09-06 22:30:19','2026-09-06 22:30:19'),(2,7,2,'','f63a699f6abd9eaeb05759cfb105cfa782a8e60f79f6930c2ab757d59bf986a1',6,NULL,'2026-09-09 00:21:54',NULL,'2026-09-08 00:21:54','2026-09-08 00:21:54'),(3,7,9,'','43a35299f22f9a1ed1dca2b590368b84d14bd5f1cd8ed4c81ce0047019639b23',6,NULL,'2026-09-09 18:04:58',NULL,'2026-09-08 18:04:58','2026-09-08 18:04:58'),(8,7,2,'','a2a1b8b935e26c2cd1a8fd293aad66fd7144f9e7ee5a07938b05e098d31741e9',6,NULL,'2026-09-28 17:54:06',NULL,'2026-09-27 17:54:06','2026-09-27 17:54:06'),(9,7,10,'','6068110d1b2e3bc53530eb6fec92dbee4820552bdc06973329b141f103e32595',6,NULL,'2026-09-28 18:09:42',NULL,'2026-09-27 18:09:42','2026-09-27 18:09:42');
/*!40000 ALTER TABLE `inventory_helper_invitation` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `inventory_helper_scope_member`
--

LOCK TABLES `inventory_helper_scope_member` WRITE;
/*!40000 ALTER TABLE `inventory_helper_scope_member` DISABLE KEYS */;
INSERT INTO `inventory_helper_scope_member` VALUES (1,8);
/*!40000 ALTER TABLE `inventory_helper_scope_member` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `inventory_helper_session_scope`
--

LOCK TABLES `inventory_helper_session_scope` WRITE;
/*!40000 ALTER TABLE `inventory_helper_session_scope` DISABLE KEYS */;
INSERT INTO `inventory_helper_session_scope` VALUES (1,6,'eyJpdiI6IkxEZm5kSDBWclNndllnZDE4NEZaQUE9PSIsInZhbHVlIjoiU2Z6SUs5NFNhUHdCMlVxb205WG9YS3dJR1NxYTJ3UE01UkpxNHZKbVhoRzlRMk9VQlZTdjJnY3lqMm45WTdJd01PNnRGdklPU1ZqYWZOQ3NSK3Z2N2VyYWU0azh6aFBhNVVDRE1jalVaNm89IiwibWFjIjoiM2UyODYzYzNhYmU1M2E5YzliMDBmZmM4MTg5YmM3ZjVlYmQyYWUyMmZkN2M3MDZmNTc0ZmEyMGI0NGUyOWRiMSIsInRhZyI6IiJ9'),(2,5,'eyJpdiI6IlFPWDk2ZFJ2M0hiaU8zNHp0dDBIamc9PSIsInZhbHVlIjoiT2l2WjIrYjRkeWtTSmZBV2NEeUIwVUxUN2tHN2lxSG5VSHFoUDBWVktMdTZmY1ZyQnJpTVYrUlFhSytudFBoSWVSaHhNeHR3eUtIUm9wa3k2Y213NlRUOUtST1NOSW5QZC8rQXpjMTJiREE9IiwibWFjIjoiOWY2MjBmMzllNWJkMzI3NjBmODM1OWZjN2E3YWVkOTNjNjY5NTg1NmFkZTRlNzVhNWFhZDViY2I1OWM5YzEyOSIsInRhZyI6IiJ9'),(3,6,'eyJpdiI6IlhXRWRqbjk1U3ZMRHBDTm1pUFBocXc9PSIsInZhbHVlIjoidjcwQXFQSVRMZER6Rm9aQmYxYzdPVzdYQlQwU04vUmVDQ0VHRXc4OE01dlBMWVBBai9KcVZ0QTd4cWlYWGp1d205WHFwS0RoR29JRnE4cTZGc1hVWTVXZzhtTC9tUzRudmFPdE5nTFBtdlk9IiwibWFjIjoiOWI3ODQ2MTZhN2Q3N2E1ZjIwOTI5YjhlMWFmZmFmMDdkYWQ5MzczNGFhZTg2M2E1OWExNTdhNzU3ZmIyNDQ3NiIsInRhZyI6IiJ9'),(8,5,'eyJpdiI6IjcvMVI3ZytOWVRCTzIwMi9iQ2FvN2c9PSIsInZhbHVlIjoiTzMrUFBybFp3cDkxSnROcGY2QTNWbml2UTd3bjBuNTdWM0dKQ004Sk05dnFRd1lYT0JaRzcxcTNpTm4xK0xrR2dMOEQyTjhWS0tXRFpMNEY3OFdPL1EyalVhVXIxNWs5d2Y3Z2hwUDN3MFk9IiwibWFjIjoiZGExNzBiMjljMTFmYjk5ZDgwZDg4N2Q2OTE0MmZjNDY0OWJhMTFmMjRmODU3Y2RmMTg5MTU4ZTVmZGViMzcwZSIsInRhZyI6IiJ9'),(9,4,'eyJpdiI6Imt1YVowb2MzdmxxYXJSNk5rTW93OFE9PSIsInZhbHVlIjoiaWI2QXpPWGF1RUFoL3pZYkRYVDVPOWU5N2Q0bWRzZUVUeUM1SG5lUzZmTGN0czdlZkNDUXVpSUtWWkZoTnAwRE9aQzRaSlU2eXFZSzhza2ZkSzNKMHN4bGk5K0JjRng3NUhhaGk2NFN2c2s9IiwibWFjIjoiM2YyN2I0YTljM2VjOWYwYzI3ODRlYWU1NmFhNTYxMTY0MGJjNzE3NDZjMGJlOTU4MDNmMWZmN2MwYjgyYmRjZiIsInRhZyI6IiJ9');
/*!40000 ALTER TABLE `inventory_helper_session_scope` ENABLE KEYS */;
UNLOCK TABLES;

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
  KEY `physical_verification_lookup` (`inventory_count_session_id`,`asset_id`,`verification_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_physical_verification`
--

LOCK TABLES `inventory_physical_verification` WRITE;
/*!40000 ALTER TABLE `inventory_physical_verification` DISABLE KEYS */;
INSERT INTO `inventory_physical_verification` VALUES (1,7,96,'found',5,'COS Office','sample','sample',6,'2026-09-28 19:36:09','{\"observed_office_id\":null,\"observed_holder_user_id\":null,\"expected_office_id\":9,\"expected_holder_ids\":[],\"authorization_status\":\"unverified\",\"authorization_reference\":\"\"}');
/*!40000 ALTER TABLE `inventory_physical_verification` ENABLE KEYS */;
UNLOCK TABLES;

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
  KEY `inventory_report_snapshots_inventory_count_session_id_index` (`inventory_count_session_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_report_snapshots`
--

LOCK TABLES `inventory_report_snapshots` WRITE;
/*!40000 ALTER TABLE `inventory_report_snapshots` DISABLE KEYS */;
/*!40000 ALTER TABLE `inventory_report_snapshots` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `inventory_session_clerk`
--

LOCK TABLES `inventory_session_clerk` WRITE;
/*!40000 ALTER TABLE `inventory_session_clerk` DISABLE KEYS */;
INSERT INTO `inventory_session_clerk` VALUES (2,6,'2026-03-30 05:06:51','2026-07-26 10:49:10'),(4,6,'2026-04-06 13:31:14','2026-07-26 10:49:10'),(5,6,'2026-04-06 13:32:32','2026-07-26 10:49:10'),(6,6,'2026-04-07 07:00:49','2026-07-26 10:49:10'),(7,6,'2026-09-28 01:53:29','2026-09-28 01:53:29');
/*!40000 ALTER TABLE `inventory_session_clerk` ENABLE KEYS */;
UNLOCK TABLES;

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
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `inventory_session_helper`
--

LOCK TABLES `inventory_session_helper` WRITE;
/*!40000 ALTER TABLE `inventory_session_helper` DISABLE KEYS */;
INSERT INTO `inventory_session_helper` VALUES (1,7,'Kotloi','e32a79295dd71ea596dd927e','7af6e180c3c216061d078a26f951d52421d32482e3a2efdf91b5f57b91f44606','2026-09-28 02:45:39','2026-09-28 01:54:43','2026-09-28 02:45:39');
/*!40000 ALTER TABLE `inventory_session_helper` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `inventory_user_session_join`
--

LOCK TABLES `inventory_user_session_join` WRITE;
/*!40000 ALTER TABLE `inventory_user_session_join` DISABLE KEYS */;
INSERT INTO `inventory_user_session_join` VALUES (6,7,'2026-09-07 18:54:51','2026-09-27 17:53:29');
/*!40000 ALTER TABLE `inventory_user_session_join` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `inventory_year_count`
--

LOCK TABLES `inventory_year_count` WRITE;
/*!40000 ALTER TABLE `inventory_year_count` DISABLE KEYS */;
INSERT INTO `inventory_year_count` VALUES (2026,7);
/*!40000 ALTER TABLE `inventory_year_count` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `issuance`
--

LOCK TABLES `issuance` WRITE;
/*!40000 ALTER TABLE `issuance` DISABLE KEYS */;
INSERT INTO `issuance` VALUES (3,1,'2026-02-25 00:50:48','2026-09-06','dasdwads',1,1,2,1,3,'none',NULL,NULL,NULL,NULL,NULL,NULL),(4,2,'2026-03-08 10:33:04','2026-09-05','school service | Return Request: Return request accepted by Property Custodian. Asset forwarded for returned-asset inspection.',1,1,NULL,13,3,'none',NULL,NULL,NULL,NULL,NULL,NULL),(5,3,'2026-03-23 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,66,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(6,4,'2026-03-24 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,51,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(7,5,'2026-03-25 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,76,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(8,6,'2026-03-26 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,56,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(9,7,'2026-03-27 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,21,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(10,8,'2026-03-28 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,61,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(11,9,'2026-03-29 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,46,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(12,10,'2026-03-30 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,71,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(13,11,'2026-03-31 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,36,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(14,12,'2026-04-01 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,26,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(15,13,'2026-04-02 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,31,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(16,14,'2026-04-03 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,2,NULL,41,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(17,15,'2026-04-04 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,1,NULL,67,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(18,16,'2026-04-05 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,1,NULL,52,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(19,17,'2026-04-06 06:08:25',NULL,'Repaired sample issuance restored from orphaned issued asset status.',1,1,NULL,77,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(20,18,'2026-08-10 09:06:21',NULL,'wrewrwqrwq',1,1,NULL,81,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(21,19,'2026-09-02 08:30:58',NULL,'ok',1,2,NULL,83,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(22,20,'2026-09-05 23:47:41',NULL,'sadwdasdaw',1,1,NULL,19,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(23,20,'2026-09-05 23:47:41',NULL,'sadwdasdaw',1,1,NULL,20,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(24,20,'2026-09-05 23:47:41',NULL,'sadwdasdaw',1,2,NULL,24,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(25,21,'2026-09-05 23:50:27',NULL,'sadawdaw',1,2,NULL,29,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(26,22,'2026-09-09 03:23:48',NULL,'dwadsdsafk',1,1,NULL,8,2,'none',NULL,NULL,NULL,NULL,NULL,NULL),(27,23,'2026-09-09 03:24:57','2026-09-29','sdawdsafsa',1,2,5,40,3,'none',NULL,NULL,NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `issuance` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `issuance_form_snapshots`
--

LOCK TABLES `issuance_form_snapshots` WRITE;
/*!40000 ALTER TABLE `issuance_form_snapshots` DISABLE KEYS */;
INSERT INTO `issuance_form_snapshots` VALUES (1,'{\"document_id\":1,\"reference_type\":\"PAR\",\"reference_number\":\"123456789\",\"entity_name\":\"Bohol Island State University\",\"date_issued\":\"2026-02-25\",\"legacy\":true,\"issued_to\":{\"name\":\"Maria Clara\",\"position\":\"\"},\"issued_by\":{\"name\":\"\",\"position\":\"\"},\"items\":[{\"asset_id\":1,\"quantity\":1,\"unit\":\"unit\",\"description\":\"Desktop ? Laptop computer, black finish, with 16 GB RAM and 2 TB SSD, for office productivity and records management.\",\"property_number\":\"BISU-2026-1\",\"date_acquired\":\"2026-02-10\",\"amount\":\"89000.00\",\"useful_life\":\"5 years\",\"fund_cluster\":\"GF\",\"fund_source\":\"GF\"}]}','2026-09-05 23:14:18'),(19,'{\"document_id\":19,\"reference_type\":\"ICS\",\"reference_number\":\"ICS-AMOLATO-A-2026-01\",\"entity_name\":\"Bohol Island State University\",\"date_issued\":\"2026-09-02\",\"legacy\":true,\"issued_to\":{\"name\":\"Amolato Escobido Amolato\",\"position\":\"Instructor I\"},\"issued_by\":{\"name\":\"Juan Dela Cruz\",\"position\":\"\"},\"items\":[{\"asset_id\":83,\"quantity\":1,\"unit\":\"unit\",\"description\":\"Laptop ? Laptop for LMS ? Serial: SB 54232\",\"property_number\":\"BISU-2024-1\",\"date_acquired\":\"2024-10-23\",\"amount\":\"48000.00\",\"useful_life\":\"5 years\",\"fund_cluster\":\"\",\"fund_source\":\"GF\"}]}','2026-09-05 15:46:06'),(20,'{\"document_id\":20,\"reference_type\":\"ICS\",\"reference_number\":\"ICS-AMOLATO-A-2026-02\",\"entity_name\":\"Bohol Island State University\",\"date_issued\":\"2026-09-05\",\"legacy\":false,\"issued_to\":{\"name\":\"Amolato Escobido Amolato\",\"position\":\"Instructor I\"},\"issued_by\":{\"name\":\"Juan Dela Cruz\",\"position\":\"\"},\"items\":[{\"asset_id\":19,\"quantity\":1,\"unit\":\"unit\",\"description\":\"aircon ? Air-conditioning unit installed for office cooling, ventilation, and temperature control.\",\"property_number\":\"BISU-2026-10\",\"date_acquired\":\"2026-03-12\",\"amount\":\"20000.00\",\"useful_life\":\"10 years\",\"fund_cluster\":\"\",\"fund_source\":\"GF\"},{\"asset_id\":20,\"quantity\":1,\"unit\":\"unit\",\"description\":\"aircon ? Air-conditioning unit installed for office cooling, ventilation, and temperature control.\",\"property_number\":\"BISU-2026-11\",\"date_acquired\":\"2026-03-12\",\"amount\":\"20000.00\",\"useful_life\":\"10 years\",\"fund_cluster\":\"\",\"fund_source\":\"GF\"},{\"asset_id\":24,\"quantity\":1,\"unit\":\"unit\",\"description\":\"Bookshelf ? Desktop workstation for daily encoding, printing, and reporting. Assigned to BAC. ? Serial: SMP-DTP-O05-04\",\"property_number\":\"SMP-ASSET-O05-4\",\"date_acquired\":\"2026-02-12\",\"amount\":\"48500.00\",\"useful_life\":\"5 years\",\"fund_cluster\":\"\",\"fund_source\":\"STF\"}]}','2026-09-05 15:47:41'),(21,'{\"document_id\":21,\"reference_type\":\"ICS\",\"reference_number\":\"ICS-CASTRO-O-2026-03\",\"entity_name\":\"Bohol Island State University\",\"date_issued\":\"2026-09-05\",\"legacy\":false,\"issued_to\":{\"name\":\"Olivia F. Castro\",\"position\":\"Administrative Officer I\"},\"issued_by\":{\"name\":\"Juan Dela Cruz\",\"position\":\"\"},\"items\":[{\"asset_id\":29,\"quantity\":1,\"unit\":\"unit\",\"description\":\"Bookshelf ? Desktop workstation for daily encoding, printing, and reporting. Assigned to CBM Office. ? Serial: SMP-DTP-O10-04\",\"property_number\":\"SMP-ASSET-O10-4\",\"date_acquired\":\"2025-12-24\",\"amount\":\"48500.00\",\"useful_life\":\"5 years\",\"fund_cluster\":\"STF\",\"fund_source\":\"STF\"}]}','2026-09-05 15:50:27'),(22,'{\"document_id\":22,\"reference_type\":\"PAR\",\"reference_number\":\"PAR-CLARA-M-2026-03\",\"entity_name\":\"Bohol Island State University\",\"date_issued\":\"2026-09-09\",\"legacy\":false,\"issued_to\":{\"name\":\"Maria Clara\",\"position\":\"\"},\"issued_by\":{\"name\":\"Juan Dela Cruz\",\"position\":\"\"},\"items\":[{\"asset_id\":8,\"quantity\":1,\"unit\":\"unit\",\"description\":\"Laptop ? Desktop computer set with standard peripherals for records processing, data encoding, and administrative office operations.\",\"property_number\":\"BISU-2026-4\",\"date_acquired\":\"2026-02-24\",\"amount\":\"500000.00\",\"useful_life\":\"5 years\",\"fund_cluster\":\"GF\",\"fund_source\":\"GF\"}]}','2026-09-08 19:23:48'),(23,'{\"document_id\":23,\"reference_type\":\"ICS\",\"reference_number\":\"ICS-CLARA-M-2026-04\",\"entity_name\":\"Bohol Island State University\",\"date_issued\":\"2026-09-09\",\"legacy\":false,\"issued_to\":{\"name\":\"Maria Clara\",\"position\":\"\"},\"issued_by\":{\"name\":\"Juan Dela Cruz\",\"position\":\"\"},\"items\":[{\"asset_id\":40,\"quantity\":1,\"unit\":\"unit\",\"description\":\"Printer ? Shared office printer for forms, reports, and official communications. Assigned to COS Office. ? Serial: SMP-PRN-O09-05\",\"property_number\":\"SMP-ASSET-O09-5\",\"date_acquired\":\"2026-01-02\",\"amount\":\"18500.00\",\"useful_life\":\"5 years\",\"fund_cluster\":\"GF\",\"fund_source\":\"GF\"}]}','2026-09-08 19:24:57');
/*!40000 ALTER TABLE `issuance_form_snapshots` ENABLE KEYS */;
UNLOCK TABLES;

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
  KEY `lifecycle_notification_user_id_active_index` (`user_id`,`active`)
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lifecycle_notification`
--

LOCK TABLES `lifecycle_notification` WRITE;
/*!40000 ALTER TABLE `lifecycle_notification` DISABLE KEYS */;
INSERT INTO `lifecycle_notification` VALUES (1,83,1,'58bf5c4117588b5f046d6259242d8687812e197af176a4564ab54283422f89c0',2,1,'normal','Asset lifecycle: Review needed','BISU-2024-1: Physical count verification overdue. Continue routine monitoring and preventive maintenance. Schedule physical verification; an overdue verification does not establish absence.','[\"Physical count verification overdue\"]','2026-09-16 22:22:00','2026-09-27 21:14:21'),(2,83,7,'58bf5c4117588b5f046d6259242d8687812e197af176a4564ab54283422f89c0',2,1,'normal','Asset lifecycle: Review needed','BISU-2024-1: Physical count verification overdue. Continue routine monitoring and preventive maintenance. Schedule physical verification; an overdue verification does not establish absence.','[\"Physical count verification overdue\"]','2026-09-16 22:22:00','2026-09-27 21:14:21'),(3,83,5,'58bf5c4117588b5f046d6259242d8687812e197af176a4564ab54283422f89c0',2,1,'normal','Asset lifecycle: Review needed','BISU-2024-1: Physical count verification overdue. Continue routine monitoring and preventive maintenance. Schedule physical verification; an overdue verification does not establish absence.','[\"Physical count verification overdue\"]','2026-09-16 22:22:00','2026-09-27 21:14:21'),(4,84,1,'f68ba3dd664a0c4ed81739a4d2325e37c76baf757fee42e35cff293c53754936',2,1,'normal','Asset lifecycle: Review needed','BISU-2027-1: Acquisition date requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Acquisition date requires validation; Physical-count schedule requires a valid baseline date.','[\"Acquisition date requires validation\"]','2026-09-16 22:22:00','2026-09-27 05:08:00'),(5,84,7,'f68ba3dd664a0c4ed81739a4d2325e37c76baf757fee42e35cff293c53754936',2,1,'normal','Asset lifecycle: Review needed','BISU-2027-1: Acquisition date requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Acquisition date requires validation; Physical-count schedule requires a valid baseline date.','[\"Acquisition date requires validation\"]','2026-09-16 22:22:00','2026-09-27 05:08:00'),(6,94,1,'a3e46a66dea9cfaba033e99f19e17bf4e13923990420764c370486e7c5cfa164',2,1,'replacement_due','Asset lifecycle: Overdue','BISU-2020-1: Lifecycle threshold reached; Physical count verification overdue. Prioritize assessment for replacement or disposal review; authorized approval is required. Schedule physical verification; an overdue verification does not establish absence.','[\"Lifecycle threshold reached\",\"Physical count verification overdue\"]','2026-09-27 03:57:56','2026-09-27 21:14:21'),(7,94,7,'a3e46a66dea9cfaba033e99f19e17bf4e13923990420764c370486e7c5cfa164',2,1,'replacement_due','Asset lifecycle: Overdue','BISU-2020-1: Lifecycle threshold reached; Physical count verification overdue. Prioritize assessment for replacement or disposal review; authorized approval is required. Schedule physical verification; an overdue verification does not establish absence.','[\"Lifecycle threshold reached\",\"Physical count verification overdue\"]','2026-09-27 03:57:56','2026-09-27 21:14:21'),(8,3,1,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-2: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(9,3,7,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-2: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(10,7,1,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-3: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(11,7,7,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-3: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(12,10,1,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-6: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(13,10,7,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-6: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(14,14,1,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-8: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(15,14,7,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-8: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(16,16,1,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-9: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(17,16,7,'52c6c87b5fffefb2e08d5182f9ed08b505d3781c43f544b707eafa8c2f6ea514',1,1,'normal','Asset lifecycle: Review needed','BISU-2026-9: Recorded condition requires validation. Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.','[\"Recorded condition requires validation\"]','2026-09-27 05:07:59','2026-09-27 05:07:59'),(18,54,1,'be663d6fc32929422b60ef758e3b11a69738fb445314688142fe4bfa0fab16db',2,1,'normal','Asset lifecycle: Review needed','SMP-ASSET-O02-4: Condition mismatch from physical count. Continue routine monitoring and preventive maintenance. Reconcile the observed and recorded condition through inspection.','[\"Condition mismatch from physical count\"]','2026-09-27 18:28:39','2026-09-27 21:14:20'),(19,54,7,'be663d6fc32929422b60ef758e3b11a69738fb445314688142fe4bfa0fab16db',2,1,'normal','Asset lifecycle: Review needed','SMP-ASSET-O02-4: Condition mismatch from physical count. Continue routine monitoring and preventive maintenance. Reconcile the observed and recorded condition through inspection.','[\"Condition mismatch from physical count\"]','2026-09-27 18:28:39','2026-09-27 21:14:20'),(20,53,1,'89b4e485cf20294a17a0c9d5726668e49871d9a9c16e9edbbe5c21b001c93e89',3,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O02-3: Condition mismatch from physical count; Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action. Reconcile the observed and recorded condition through inspection.','[\"Condition mismatch from physical count\",\"Poor condition\"]','2026-09-27 18:45:40','2026-09-28 18:49:35'),(21,53,7,'89b4e485cf20294a17a0c9d5726668e49871d9a9c16e9edbbe5c21b001c93e89',3,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O02-3: Condition mismatch from physical count; Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action. Reconcile the observed and recorded condition through inspection.','[\"Condition mismatch from physical count\",\"Poor condition\"]','2026-09-27 18:45:40','2026-09-28 18:49:35'),(22,40,1,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',1,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O09-5: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 18:23:10','2026-09-28 18:23:10'),(23,40,7,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',1,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O09-5: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 18:23:10','2026-09-28 18:23:10'),(24,55,1,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O02-5: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 18:34:45','2026-09-28 19:06:09'),(25,55,7,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O02-5: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 18:34:45','2026-09-28 19:06:09'),(26,60,1,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O04-5: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 18:51:35','2026-09-28 19:05:22'),(27,60,7,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,1,'near_eol','Asset lifecycle: Warning','SMP-ASSET-O04-5: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 18:51:35','2026-09-28 19:05:22'),(28,58,1,'be663d6fc32929422b60ef758e3b11a69738fb445314688142fe4bfa0fab16db',1,1,'normal','Asset lifecycle: Review needed','SMP-ASSET-O04-3: Condition mismatch from physical count. Continue routine monitoring and preventive maintenance. Reconcile the observed and recorded condition through inspection.','[\"Condition mismatch from physical count\"]','2026-09-28 19:00:20','2026-09-28 19:00:20'),(29,58,7,'be663d6fc32929422b60ef758e3b11a69738fb445314688142fe4bfa0fab16db',1,1,'normal','Asset lifecycle: Review needed','SMP-ASSET-O04-3: Condition mismatch from physical count. Continue routine monitoring and preventive maintenance. Reconcile the observed and recorded condition through inspection.','[\"Condition mismatch from physical count\"]','2026-09-28 19:00:20','2026-09-28 19:00:20'),(30,95,1,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,0,'near_eol','Asset lifecycle: Warning','BISU-2026-14: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 19:20:15','2026-09-28 19:27:54'),(31,95,7,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,0,'near_eol','Asset lifecycle: Warning','BISU-2026-14: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 19:20:15','2026-09-28 19:27:54'),(32,96,1,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,0,'near_eol','Asset lifecycle: Warning','BISU-2026-15: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 19:36:12','2026-09-28 19:46:32'),(33,96,7,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,0,'near_eol','Asset lifecycle: Warning','BISU-2026-15: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 19:36:12','2026-09-28 19:46:32'),(34,97,1,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,0,'near_eol','Asset lifecycle: Warning','BISU-2026-16: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 19:50:07','2026-09-28 19:53:37'),(35,97,7,'9592ed28b5fe90f4b2ea7b71adecc1520c6d37ffba1b3431b08dab8e27003acc',2,0,'near_eol','Asset lifecycle: Warning','BISU-2026-16: Poor condition. Schedule inspection and monitor the supported risk factors before deciding on further action.','[\"Poor condition\"]','2026-09-28 19:50:07','2026-09-28 19:53:37');
/*!40000 ALTER TABLE `lifecycle_notification` ENABLE KEYS */;
UNLOCK TABLES;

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
  PRIMARY KEY (`version`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lifecycle_rule_version`
--

LOCK TABLES `lifecycle_rule_version` WRITE;
/*!40000 ALTER TABLE `lifecycle_rule_version` DISABLE KEYS */;
INSERT INTO `lifecycle_rule_version` VALUES (1,'{\"warning_threshold_percent\":80,\"frequent_repair_threshold\":3,\"repair_window_months\":12}',NULL,'Initial version preserving existing assessment rules.','2026-09-16 23:38:42');
/*!40000 ALTER TABLE `lifecycle_rule_version` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `location`
--

LOCK TABLES `location` WRITE;
/*!40000 ALTER TABLE `location` DISABLE KEYS */;
INSERT INTO `location` VALUES (1,'Room 1','Room 1','',9),(2,'Room 2','Room 2','',9),(3,'Registrar Office','Registrar Office','Administrative Building',1),(4,'Records Processing Area','Records Processing Area','Administrative Building',1),(5,'Campus Motor Pool','Campus Motor Pool','Campus Grounds',NULL),(6,'CBM Faculty Workspace','CBM Faculty Workspace','College of Business and Management Building',10),(7,'CFMS Records Corner','CFMS Records Corner','CFMS Building',11),(8,'CTE Faculty Lounge','CTE Faculty Lounge','CTE Building',12),(9,'Guidance Counseling Room','Guidance Counseling Room','Student Services Building',2),(10,'BAC Meeting Area','BAC Meeting Area','Administrative Building',5),(11,'QA Documentation Room','QA Documentation Room','Administrative Building',6),(12,'Culture and Arts Main Area','Culture and Arts Main Area','Administrative Building',7),(13,'Harpooner Main Area','Harpooner Main Area','Administrative Building',4),(14,'Students Affairs Main Area','Students Affairs Main Area','Administrative Building',8),(15,'Supreme Student Government Main Area','Supreme Student Government Main Area','Administrative Building',3),(16,'LMS','LMS','',13);
/*!40000 ALTER TABLE `location` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `notification`
--

LOCK TABLES `notification` WRITE;
/*!40000 ALTER TABLE `notification` DISABLE KEYS */;
INSERT INTO `notification` VALUES (1,4,'Near Lifespan Alert: BISU-2026-1','Dell is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:46','2026-05-23 10:56:05'),(2,1,'Near Lifespan Alert: BISU-2026-1','Dell is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:46','2026-05-23 10:56:05'),(3,4,'Near Lifespan Alert: BISU-2026-2','Tubigan is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:46','2026-05-23 10:56:05'),(4,1,'Near Lifespan Alert: BISU-2026-2','Tubigan is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:46','2026-05-23 10:56:05'),(5,4,'Near Lifespan Alert: BISU-2026-3','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(6,1,'Near Lifespan Alert: BISU-2026-3','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(7,4,'Near Lifespan Alert: BISU-2026-4','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(8,1,'Near Lifespan Alert: BISU-2026-4','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(9,4,'Near Lifespan Alert: BISU-2026-5','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(10,1,'Near Lifespan Alert: BISU-2026-5','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(11,4,'Near Lifespan Alert: BISU-2026-6','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(12,1,'Near Lifespan Alert: BISU-2026-6','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(13,4,'Near Lifespan Alert: BISU-2026-7','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(14,1,'Near Lifespan Alert: BISU-2026-7','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(15,4,'Near Lifespan Alert: BISU-2026-8','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(16,1,'Near Lifespan Alert: BISU-2026-8','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(17,4,'Near Lifespan Alert: BISU-2026-9','Matrix is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(18,1,'Near Lifespan Alert: BISU-2026-9','Matrix is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-11 13:12:47','2026-05-23 10:56:05'),(19,4,'Critical Near-End-of-Life Alert: BISU-2026-1','Dell is tagged as CRITICAL CONDITION (Risk Score: 20, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(20,1,'Critical Near-End-of-Life Alert: BISU-2026-1','Dell is tagged as CRITICAL CONDITION (Risk Score: 20, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(21,4,'Near Lifespan Alert: BISU-2026-2','Tubigan is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(22,1,'Near Lifespan Alert: BISU-2026-2','Tubigan is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(23,4,'Near Lifespan Alert: BISU-2026-3','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(24,1,'Near Lifespan Alert: BISU-2026-3','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(25,4,'Near Lifespan Alert: BISU-2026-4','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(26,1,'Near Lifespan Alert: BISU-2026-4','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(27,4,'Near Lifespan Alert: BISU-2026-5','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(28,1,'Near Lifespan Alert: BISU-2026-5','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(29,4,'Near Lifespan Alert: BISU-2026-6','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(30,1,'Near Lifespan Alert: BISU-2026-6','loskdwusf is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2031).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(31,4,'Near Lifespan Alert: BISU-2026-7','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(32,1,'Near Lifespan Alert: BISU-2026-7','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(33,4,'Near Lifespan Alert: BISU-2026-8','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(34,1,'Near Lifespan Alert: BISU-2026-8','van is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2033).',0,'2026-03-12 14:13:14','2026-05-23 10:56:05'),(35,4,'Near Lifespan Alert: BISU-2026-9','Matrix is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-12 14:13:15','2026-05-23 10:56:05'),(36,1,'Near Lifespan Alert: BISU-2026-9','Matrix is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-12 14:13:15','2026-05-23 10:56:05'),(37,4,'Near Lifespan Alert: BISU-2026-10','aircon is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-12 18:20:43','2026-05-23 10:56:05'),(38,1,'Near Lifespan Alert: BISU-2026-10','aircon is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-12 18:20:43','2026-05-23 10:56:05'),(39,4,'Near Lifespan Alert: BISU-2026-11','aircon is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-12 18:20:43','2026-05-23 10:56:05'),(40,1,'Near Lifespan Alert: BISU-2026-11','aircon is tagged as NEAR EOL (Risk Score: 10, Life Used: 0%, predicted replacement year 2036).',0,'2026-03-12 18:20:43','2026-05-23 10:56:05'),(41,1,'Maintenance Completed','Filing Cabinet (SMP-ASSET-O12-3) repair has been marked as resolved.',0,'2026-07-23 22:26:32','2026-07-23 22:26:32'),(42,7,'Maintenance Completed','Filing Cabinet (SMP-ASSET-O12-3) repair has been marked as resolved.',0,'2026-07-23 22:26:32','2026-07-23 22:26:32'),(43,2,'Maintenance Started','Desktop (BISU-2026-1) maintenance is now ongoing.',0,'2026-07-25 03:18:27','2026-07-25 03:18:27'),(44,1,'Maintenance Started','Desktop (BISU-2026-1) maintenance is now ongoing.',0,'2026-07-25 03:18:27','2026-07-25 03:18:27'),(45,7,'Maintenance Started','Desktop (BISU-2026-1) maintenance is now ongoing.',0,'2026-07-25 03:18:27','2026-07-25 03:18:27'),(46,2,'Maintenance Completed','Desktop (BISU-2026-1) repair has been marked as resolved.',0,'2026-07-25 03:44:23','2026-07-25 03:44:23'),(47,1,'Maintenance Completed','Desktop (BISU-2026-1) repair has been marked as resolved.',0,'2026-07-25 03:44:23','2026-07-25 03:44:23'),(48,7,'Maintenance Completed','Desktop (BISU-2026-1) repair has been marked as resolved.',0,'2026-07-25 03:44:23','2026-07-25 03:44:23'),(49,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-08-19 12:21:08','2026-08-19 12:21:08'),(50,4,'Asset Registration Approved','An Inspector approved BISU-2026-12. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-08-19 20:54:06','2026-08-19 20:54:06'),(51,1,'Asset Registration Approved','An Inspector approved BISU-2026-12. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-08-19 20:54:06','2026-08-19 20:54:06'),(52,7,'Asset Registration Approved','An Inspector approved BISU-2026-12. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-08-19 20:54:06','2026-08-19 20:54:06'),(53,1,'Asset Registration Completed','BISU-2026-12 tag QR was verified. The asset is now registered.',0,'2026-09-02 05:56:40','2026-09-02 05:56:40'),(54,7,'Asset Registration Completed','BISU-2026-12 tag QR was verified. The asset is now registered.',0,'2026-09-02 05:56:40','2026-09-02 05:56:40'),(55,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-02 07:55:52','2026-09-02 07:55:52'),(56,1,'Asset Registration Approved','An Inspector approved BISU-2024-1. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-09-02 08:11:14','2026-09-02 08:11:14'),(57,7,'Asset Registration Approved','An Inspector approved BISU-2024-1. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-09-02 08:11:14','2026-09-02 08:11:14'),(58,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-02 09:03:49','2026-09-02 09:03:49'),(59,1,'Asset Registration Approved','An Inspector approved BISU-2027-1. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-09-02 09:05:03','2026-09-02 09:05:03'),(60,7,'Asset Registration Approved','An Inspector approved BISU-2027-1. Print and attach the property tag, then the Inspector must scan it to complete registration.',0,'2026-09-02 09:05:03','2026-09-02 09:05:03'),(61,1,'Asset Registration Completed','BISU-2027-1 tag QR was verified. The asset is now registered.',0,'2026-09-02 09:06:35','2026-09-02 09:06:35'),(62,7,'Asset Registration Completed','BISU-2027-1 tag QR was verified. The asset is now registered.',0,'2026-09-02 09:06:35','2026-09-02 09:06:35'),(63,28,'Returned Asset Needs Inspection','Return request #13 requires your inspection. Check the asset at its current location before the custodian decides on the return.',0,'2026-09-06 05:45:12','2026-09-06 05:45:12'),(64,2,'Return Inspection Requested','Sent to the school inspector. Accountability remains with the end user until physical receipt.',0,'2026-09-06 05:45:12','2026-09-06 05:45:12'),(65,1,'Return Inspection Requested','Sent to the school inspector. Accountability remains with the end user until physical receipt.',0,'2026-09-06 05:45:12','2026-09-06 05:45:12'),(66,7,'Return Inspection Requested','Sent to the school inspector. Accountability remains with the end user until physical receipt.',0,'2026-09-06 05:45:12','2026-09-06 05:45:12'),(67,1,'Returned Asset Inspection Completed','An Inspector submitted returned-asset findings. Review the return request for the next action. Unreceived assets remain under their existing accountability.',0,'2026-09-06 07:23:47','2026-09-06 07:23:47'),(68,7,'Returned Asset Inspection Completed','An Inspector submitted returned-asset findings. Review the return request for the next action. Unreceived assets remain under their existing accountability.',0,'2026-09-06 07:23:47','2026-09-06 07:23:47'),(69,2,'Return Approved','Return approved after inspection. Please hand the asset over to the Property Custodian.',0,'2026-09-06 07:25:20','2026-09-06 07:25:20'),(70,1,'Return Approved','Return approved after inspection. Please hand the asset over to the Property Custodian.',0,'2026-09-06 07:25:20','2026-09-06 07:25:20'),(71,7,'Return Approved','Return approved after inspection. Please hand the asset over to the Property Custodian.',0,'2026-09-06 07:25:20','2026-09-06 07:25:20'),(72,2,'Return Receipt Update','Physical receipt confirmed. Return completed.',0,'2026-09-06 07:28:38','2026-09-06 07:28:38'),(73,1,'Return Receipt Update','Physical receipt confirmed. Return completed.',0,'2026-09-06 07:28:38','2026-09-06 07:28:38'),(74,7,'Return Receipt Update','Physical receipt confirmed. Return completed.',0,'2026-09-06 07:28:38','2026-09-06 07:28:38'),(75,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-10 02:10:16','2026-09-10 02:10:16'),(76,1,'Asset Registration Approved','An Inspector approved BISU-2026-13. Print and attach the property tag.',0,'2026-09-10 02:11:05','2026-09-10 02:11:05'),(77,7,'Asset Registration Approved','An Inspector approved BISU-2026-13. Print and attach the property tag.',0,'2026-09-10 02:11:05','2026-09-10 02:11:05'),(78,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-10 02:27:08','2026-09-10 02:27:08'),(79,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-10 02:30:46','2026-09-10 02:30:46'),(80,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-10 02:30:47','2026-09-10 02:30:47'),(81,28,'Returned Asset Needs Inspection','Return request #14 requires your inspection. Check the asset at its current location before the custodian decides on the return.',0,'2026-09-10 04:05:49','2026-09-10 04:05:49'),(82,2,'Return Inspection Requested','Sent to the school inspector. Accountability remains with the end user until physical receipt.',0,'2026-09-10 04:05:49','2026-09-10 04:05:49'),(83,1,'Return Inspection Requested','Sent to the school inspector. Accountability remains with the end user until physical receipt.',0,'2026-09-10 04:05:49','2026-09-10 04:05:49'),(84,7,'Return Inspection Requested','Sent to the school inspector. Accountability remains with the end user until physical receipt.',0,'2026-09-10 04:05:49','2026-09-10 04:05:49'),(85,1,'Returned Asset Inspection Completed','An Inspector submitted returned-asset findings. Review the return request for the next action. Unreceived assets remain under their existing accountability.',0,'2026-09-10 04:06:30','2026-09-10 04:06:30'),(86,7,'Returned Asset Inspection Completed','An Inspector submitted returned-asset findings. Review the return request for the next action. Unreceived assets remain under their existing accountability.',0,'2026-09-10 04:06:30','2026-09-10 04:06:30'),(87,2,'Return Approved','Return approved after inspection. Please hand the asset over to the Property Custodian.',0,'2026-09-10 04:06:59','2026-09-10 04:06:59'),(88,1,'Return Approved','Return approved after inspection. Please hand the asset over to the Property Custodian.',0,'2026-09-10 04:06:59','2026-09-10 04:06:59'),(89,7,'Return Approved','Return approved after inspection. Please hand the asset over to the Property Custodian.',0,'2026-09-10 04:06:59','2026-09-10 04:06:59'),(90,28,'New Assets Need Inspection','A new asset batch is waiting for registration inspection.',0,'2026-09-13 03:55:03','2026-09-13 03:55:03'),(91,1,'Maintenance Completed','Laptop (BISU-2026-5) repair has been marked as resolved.',0,'2026-09-27 04:56:33','2026-09-27 04:56:33'),(92,7,'Maintenance Completed','Laptop (BISU-2026-5) repair has been marked as resolved.',0,'2026-09-27 04:56:33','2026-09-27 04:56:33'),(93,28,'Lifecycle Inspection Assigned','Inspect BISU-2020-1 following a lifecycle review.',0,'2026-09-27 12:01:16','2026-09-27 12:01:16'),(94,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-27 12:07:26','2026-09-27 12:07:26'),(95,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-27 12:07:26','2026-09-27 12:07:26'),(96,28,'Inventory Verification Assigned','An inventory scan mismatch has been assigned for inspection.',0,'2026-09-28 02:28:39','2026-09-28 02:28:39'),(97,28,'Inventory Verification Assigned','An inventory scan mismatch has been assigned for inspection.',0,'2026-09-28 02:45:39','2026-09-28 02:45:39'),(98,2,'Return Receipt Update','Physical receipt confirmed. Return completed.',0,'2026-09-29 02:23:09','2026-09-29 02:23:09'),(99,1,'Return Receipt Update','Physical receipt confirmed. Return completed.',0,'2026-09-29 02:23:09','2026-09-29 02:23:09'),(100,7,'Return Receipt Update','Physical receipt confirmed. Return completed.',0,'2026-09-29 02:23:09','2026-09-29 02:23:09'),(101,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 02:49:34','2026-09-29 02:49:34'),(102,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 02:49:34','2026-09-29 02:49:34'),(103,28,'Report Inspection Assigned','SHARED-20260929-QZNIVVFM was accepted. Complete the assigned inspections.',0,'2026-09-29 03:02:08','2026-09-29 03:02:08'),(104,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:05:20','2026-09-29 03:05:20'),(105,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:05:20','2026-09-29 03:05:20'),(106,1,'Report Ready for Review','SHARED-20260929-QZNIVVFM inspections are complete.',0,'2026-09-29 03:06:07','2026-09-29 03:06:07'),(107,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:06:07','2026-09-29 03:06:07'),(108,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:06:07','2026-09-29 03:06:07'),(109,28,'Report Inspection Assigned','SHARED-20260929-IGLBI06S was accepted. Complete the assigned inspections.',0,'2026-09-29 03:23:37','2026-09-29 03:23:37'),(110,1,'Report Ready for Review','SHARED-20260929-IGLBI06S inspections are complete.',0,'2026-09-29 03:24:53','2026-09-29 03:24:53'),(111,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:24:53','2026-09-29 03:24:53'),(112,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:24:53','2026-09-29 03:24:53'),(113,28,'Report Inspection Assigned','SHARED-20260929-TEDPAA3T was accepted. Complete the assigned inspections.',0,'2026-09-29 03:44:17','2026-09-29 03:44:17'),(114,1,'Report Ready for Review','SHARED-20260929-TEDPAA3T inspections are complete.',0,'2026-09-29 03:45:08','2026-09-29 03:45:08'),(115,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:45:08','2026-09-29 03:45:08'),(116,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:45:08','2026-09-29 03:45:08'),(117,28,'Report Inspection Assigned','SHARED-20260929-MMSKF5IC was accepted. Complete the assigned inspections.',0,'2026-09-29 03:51:38','2026-09-29 03:51:38'),(118,1,'Report Ready for Review','SHARED-20260929-MMSKF5IC inspections are complete.',0,'2026-09-29 03:52:19','2026-09-29 03:52:19'),(119,1,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:52:19','2026-09-29 03:52:19'),(120,7,'Inspection Completed','An Inspector submitted findings for an assigned asset.',0,'2026-09-29 03:52:19','2026-09-29 03:52:19');
/*!40000 ALTER TABLE `notification` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `office`
--

LOCK TABLES `office` WRITE;
/*!40000 ALTER TABLE `office` DISABLE KEYS */;
INSERT INTO `office` VALUES (1,'Registrar Office',NULL,NULL),(2,'Guidance',NULL,NULL),(3,'Supreme Student Government',NULL,NULL),(4,'Harpooner',NULL,NULL),(5,'BAC',NULL,NULL),(6,'Quality Assurance',NULL,NULL),(7,'Culture and Arts',NULL,NULL),(8,'Students Affairs',NULL,NULL),(9,'COS Office',NULL,1),(10,'CBM Office',NULL,3),(11,'CFMS Office',NULL,4),(12,'CTE Office',NULL,2),(13,'LMS',NULL,NULL);
/*!40000 ALTER TABLE `office` ENABLE KEYS */;
UNLOCK TABLES;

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
  CONSTRAINT `fk_rrl_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `replacement_rule_latest`
--

LOCK TABLES `replacement_rule_latest` WRITE;
/*!40000 ALTER TABLE `replacement_rule_latest` DISABLE KEYS */;
INSERT INTO `replacement_rule_latest` VALUES (1,'BISU-2026-1','Desktop',5,0,13,13,13,20,35,5,2,0,0.00,0.00,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,2,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(3,'BISU-2026-2','Water Dispenser',5,0,12,12,12,25,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[\"Recorded condition requires validation\"]','[\"unknown_condition\"]',NULL,1,'normal','Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(7,'BISU-2026-3','Laptop',5,0,12,12,12,25,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[\"Recorded condition requires validation\"]','[\"unknown_condition\"]',NULL,1,'normal','Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(8,'BISU-2026-4','Laptop',5,0,12,12,12,10,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[2],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(9,'BISU-2026-5','Laptop',5,0,12,12,12,20,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(10,'BISU-2026-6','Laptop',5,0,12,12,12,25,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[\"Recorded condition requires validation\"]','[\"unknown_condition\"]',NULL,1,'normal','Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(14,'BISU-2026-8','van',7,0,8,8,8,25,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[\"Recorded condition requires validation\"]','[\"unknown_condition\"]',NULL,1,'normal','Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.',2033,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(16,'BISU-2026-9','Mini Aircon',10,0,6,6,6,25,10,5,0,0,0.00,0.00,NULL,0,0,0,0,0,'[\"Recorded condition requires validation\"]','[\"unknown_condition\"]',NULL,1,'normal','Validate incomplete asset records before relying on the lifecycle assessment. Recorded condition requires validation.',2036,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(19,'BISU-2026-10','aircon',10,0,6,6,6,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2036,'2026-09-29 02:00:57',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[5],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(20,'BISU-2026-11','aircon',10,0,6,6,6,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2036,'2026-09-29 02:00:57',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[5],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(21,'SMP-ASSET-O05-1','Chair',5,0,12,12,12,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":5,\"accountable_user_ids\":[14],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(22,'SMP-ASSET-O05-2','Table',5,0,12,12,12,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":5,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(23,'SMP-ASSET-O05-3','Filing Cabinet',5,0,12,12,12,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":5,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(24,'SMP-ASSET-O05-4','Bookshelf',5,0,13,13,13,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-29 02:00:57',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":5,\"accountable_user_ids\":[5],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(25,'SMP-ASSET-O05-5','Printer',5,0,13,13,13,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":5,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(26,'SMP-ASSET-O10-1','Chair',5,0,15,15,15,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":10,\"accountable_user_ids\":[19],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(27,'SMP-ASSET-O10-2','Table',5,0,15,15,15,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:19',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":10,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(28,'SMP-ASSET-O10-3','Filing Cabinet',5,0,15,15,15,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":10,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(29,'SMP-ASSET-O10-4','Bookshelf',5,0,15,15,15,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":10,\"accountable_user_ids\":[24],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(30,'SMP-ASSET-O10-5','Printer',5,0,15,15,15,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":10,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(31,'SMP-ASSET-O11-1','Chair',5,0,16,16,16,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":11,\"accountable_user_ids\":[20],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(32,'SMP-ASSET-O11-2','Table',5,0,16,16,16,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":11,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(33,'SMP-ASSET-O11-3','Filing Cabinet',5,0,16,16,16,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":11,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(34,'SMP-ASSET-O11-4','Bookshelf',5,0,16,16,16,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":11,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(35,'SMP-ASSET-O11-5','Printer',5,0,16,16,16,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":11,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(36,'SMP-ASSET-O09-1','Chair',5,0,15,15,15,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":9,\"accountable_user_ids\":[18],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(37,'SMP-ASSET-O09-2','Table',5,0,15,15,15,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":9,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(38,'SMP-ASSET-O09-3','Filing Cabinet',5,0,15,15,15,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":9,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(39,'SMP-ASSET-O09-4','Bookshelf',5,0,15,15,15,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":9,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(40,'SMP-ASSET-O09-5','Printer',5,0,15,25,15,95,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[\"Poor condition\"]','[\"due_for_inspection\"]',5,4,'near_eol','Schedule inspection and monitor the supported risk factors before deciding on further action.',2031,'2026-09-29 02:23:10',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":9,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(41,'SMP-ASSET-O12-1','Chair',5,0,16,16,16,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":12,\"accountable_user_ids\":[21],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(42,'SMP-ASSET-O12-2','Table',5,0,16,16,16,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":12,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(43,'SMP-ASSET-O12-3','Filing Cabinet',5,0,16,16,16,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":12,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(44,'SMP-ASSET-O12-4','Bookshelf',5,0,16,16,16,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":12,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(45,'SMP-ASSET-O12-5','Printer',5,0,16,16,16,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2030,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":12,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(46,'SMP-ASSET-O07-1','Chair',5,0,13,13,13,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":7,\"accountable_user_ids\":[16],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(47,'SMP-ASSET-O07-2','Table',5,0,14,14,14,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-29 02:00:57',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":7,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(48,'SMP-ASSET-O07-3','Filing Cabinet',5,0,14,14,14,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":7,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(49,'SMP-ASSET-O07-4','Bookshelf',5,0,14,14,14,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":7,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(50,'SMP-ASSET-O07-5','Printer',5,0,14,14,14,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":7,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(51,'SMP-ASSET-O02-1','Chair',5,0,11,11,11,20,10,NULL,0,0,0.00,NULL,'2026-09-28',0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":2,\"accountable_user_ids\":[11],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(52,'SMP-ASSET-O02-2','Table',5,0,11,11,11,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":2,\"accountable_user_ids\":[23],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(53,'SMP-ASSET-O02-3','Filing Cabinet',5,0,11,21,11,95,10,NULL,0,0,0.00,NULL,'2026-09-28',0,0,1,0,0,'[\"Poor condition\",\"Condition mismatch from physical count\"]','[\"condition_mismatch\",\"due_for_inspection\"]',5,4,'near_eol','Schedule inspection and monitor the supported risk factors before deciding on further action. Reconcile the observed and recorded condition through inspection.',2031,'2026-09-29 02:49:35',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":2,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(54,'SMP-ASSET-O02-4','Bookshelf',5,0,11,11,11,10,10,NULL,0,0,0.00,NULL,'2026-09-28',0,0,1,0,0,'[\"Condition mismatch from physical count\"]','[\"condition_mismatch\"]',1,1,'normal','Continue routine monitoring and preventive maintenance. Reconcile the observed and recorded condition through inspection.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":2,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(55,'SMP-ASSET-O02-5','Printer',5,0,11,21,11,95,10,NULL,0,0,0.00,NULL,'2026-09-29',0,0,0,0,0,'[\"Poor condition\"]','[\"due_for_inspection\"]',5,4,'near_eol','Schedule inspection and monitor the supported risk factors before deciding on further action.',2031,'2026-09-29 03:06:09',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":2,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(56,'SMP-ASSET-O04-1','Chair',5,0,12,12,12,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":4,\"accountable_user_ids\":[13],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(57,'SMP-ASSET-O04-2','Table',5,0,12,12,12,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":4,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(58,'SMP-ASSET-O04-3','Filing Cabinet',5,0,12,12,12,10,10,NULL,0,0,0.00,NULL,'2026-09-29',0,0,1,0,0,'[\"Condition mismatch from physical count\"]','[\"condition_mismatch\"]',1,1,'normal','Continue routine monitoring and preventive maintenance. Reconcile the observed and recorded condition through inspection.',2031,'2026-09-29 03:00:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":4,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(59,'SMP-ASSET-O04-4','Bookshelf',5,0,12,12,12,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":4,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(60,'SMP-ASSET-O04-5','Printer',5,0,12,22,12,95,10,NULL,0,0,0.00,NULL,'2026-09-29',0,0,0,0,0,'[\"Poor condition\"]','[\"due_for_inspection\"]',5,4,'near_eol','Schedule inspection and monitor the supported risk factors before deciding on further action.',2031,'2026-09-29 03:05:22',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":4,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(61,'SMP-ASSET-O06-1','Chair',5,0,13,13,13,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":6,\"accountable_user_ids\":[15],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(62,'SMP-ASSET-O06-2','Table',5,0,13,13,13,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":6,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(63,'SMP-ASSET-O06-3','Filing Cabinet',5,0,13,13,13,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":6,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(64,'SMP-ASSET-O06-4','Bookshelf',5,0,13,13,13,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":6,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(65,'SMP-ASSET-O06-5','Printer',5,0,13,13,13,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":6,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(66,'SMP-ASSET-O01-1','Chair',5,0,10,10,10,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[10],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(67,'SMP-ASSET-O01-2','Table',5,0,10,10,10,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[22],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(68,'SMP-ASSET-O01-3','Filing Cabinet',5,0,10,10,10,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(69,'SMP-ASSET-O01-4','Bookshelf',5,0,10,10,10,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(70,'SMP-ASSET-O01-5','Printer',5,0,10,10,10,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":1,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(71,'SMP-ASSET-O08-1','Chair',5,0,14,14,14,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":8,\"accountable_user_ids\":[17],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(72,'SMP-ASSET-O08-2','Table',5,0,14,14,14,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":8,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(73,'SMP-ASSET-O08-3','Filing Cabinet',5,0,14,14,14,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":8,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(74,'SMP-ASSET-O08-4','Bookshelf',5,0,14,14,14,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":8,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(75,'SMP-ASSET-O08-5','Printer',5,0,14,14,14,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":8,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(76,'SMP-ASSET-O03-1','Chair',5,0,11,11,11,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":3,\"accountable_user_ids\":[12],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(77,'SMP-ASSET-O03-2','Table',5,0,11,11,11,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":3,\"accountable_user_ids\":[24],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(78,'SMP-ASSET-O03-3','Filing Cabinet',5,0,11,11,11,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:20',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":3,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(79,'SMP-ASSET-O03-4','Bookshelf',5,0,11,11,11,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":3,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(80,'SMP-ASSET-O03-5','Printer',5,0,12,12,12,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',2,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-29 02:00:58',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":3,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(81,'sky-1','Desktop',5,0,3,3,3,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,2,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":5,\"accountable_user_ids\":[24],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(82,'BISU-2026-12','Laptop',5,0,2,2,2,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":9,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(83,'BISU-2024-1','Laptop',5,1,39,39,39,20,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[\"Physical count verification overdue\"]','[\"physical_count_overdue\"]',2,2,'normal','Continue routine monitoring and preventive maintenance. Schedule physical verification; an overdue verification does not establish absence.',2029,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":13,\"accountable_user_ids\":[5],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(84,'BISU-2027-1','Printer',5,0,0,0,0,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[\"Acquisition date requires validation\"]','[\"invalid_acquisition_date\"]',1,1,'normal','Validate incomplete asset records before relying on the lifecycle assessment. Acquisition date requires validation; Physical-count schedule requires a valid baseline date.',NULL,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":13,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(85,'BISU-2026-13','Printer',5,0,1,1,1,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[]','[]',1,1,'normal','Continue routine monitoring and preventive maintenance.',2031,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":null,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}'),(94,'BISU-2020-1','Laptop',5,6,135,100,100,10,10,NULL,0,0,0.00,NULL,NULL,0,0,0,0,0,'[\"Physical count verification overdue\",\"Lifecycle threshold reached\"]','[\"physical_count_overdue\",\"due_for_inspection\"]',1,1,'replacement_due','Prioritize assessment for replacement or disposal review; authorized approval is required. Schedule physical verification; an overdue verification does not establish absence.',2025,'2026-09-28 05:14:21',1,80,3,12,0,0,0.00,'{\"location_assignment_type\":\"unclassified\",\"assigned_office_id\":null,\"accountable_user_ids\":[],\"observed_office_id\":null,\"observed_holder_user_id\":null,\"last_observed_location\":null,\"last_observed_at\":null,\"authorization_reference\":null,\"office_mismatch\":false,\"holder_mismatch\":false,\"custody_status\":\"not_recorded\"}');
/*!40000 ALTER TABLE `replacement_rule_latest` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `report_inspection_assignment`
--

DROP TABLE IF EXISTS `report_inspection_assignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `report_inspection_assignment` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_id` bigint(20) unsigned NOT NULL,
  `inspection_assignment_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `report_inspection_assignment_inspection_assignment_id_unique` (`inspection_assignment_id`),
  KEY `report_inspection_assignment_report_id_index` (`report_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `report_inspection_assignment`
--

LOCK TABLES `report_inspection_assignment` WRITE;
/*!40000 ALTER TABLE `report_inspection_assignment` DISABLE KEYS */;
INSERT INTO `report_inspection_assignment` VALUES (1,3,15),(2,3,16),(3,4,17),(4,5,18),(5,6,19);
/*!40000 ALTER TABLE `report_inspection_assignment` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `return_receipt_sequences`
--

LOCK TABLES `return_receipt_sequences` WRITE;
/*!40000 ALTER TABLE `return_receipt_sequences` DISABLE KEYS */;
INSERT INTO `return_receipt_sequences` VALUES (2026,1);
/*!40000 ALTER TABLE `return_receipt_sequences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `return_receipts`
--

DROP TABLE IF EXISTS `return_receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `return_receipts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `asset_return_id` int(10) unsigned NOT NULL,
  `maintenance_log_id` int(10) unsigned NOT NULL,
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
  KEY `return_receipts_receipt_date_index` (`receipt_date`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `return_receipts`
--

LOCK TABLES `return_receipts` WRITE;
/*!40000 ALTER TABLE `return_receipts` DISABLE KEYS */;
INSERT INTO `return_receipts` VALUES (1,2,14,'RRSP-2026-000001','ICS-CLARA-M-2026-04','Maria Clara','SMP-ASSET-O09-5','2026-09-29','{\"entity_name\":\"Bohol Island State University\",\"ics_number\":\"ICS-CLARA-M-2026-04\",\"returned_by\":{\"name\":\"Maria Clara\",\"position\":\"\"},\"items\":[{\"asset_id\":40,\"description\":\"Printer ? Shared office printer for forms, reports, and official communications. Assigned to COS Office. ? Serial: SMP-PRN-O09-05\",\"property_number\":\"SMP-ASSET-O09-5\",\"quantity\":1,\"remarks\":\"Return reason: sky\\nReceipt: good\\nReceiving location: Supply Office\"}],\"schema_version\":1,\"receipt_number\":\"RRSP-2026-000001\",\"receipt_date\":\"2026-09-29\",\"request_id\":14,\"issuance_id\":27,\"accountability_document_id\":23,\"received_by\":{\"user_id\":1,\"name\":\"Juan Dela Cruz\",\"position\":\"\"},\"received_at\":\"2026-09-29 02:23:09\",\"returned_date\":\"2026-09-29\",\"received_date\":\"2026-09-29\",\"receiving_location\":\"Supply Office\",\"return_reason\":\"sky\",\"receipt_notes\":\"good\"}','2026-09-28 18:23:09');
/*!40000 ALTER TABLE `return_receipts` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `scanner_api_token`
--

LOCK TABLES `scanner_api_token` WRITE;
/*!40000 ALTER TABLE `scanner_api_token` DISABLE KEYS */;
INSERT INTO `scanner_api_token` VALUES ('0233c4ad6f1343e014c07a52b2872314fc5018a8dc8e7e0ecc6971da90b93cb7',28,'2026-08-23 15:31:44','2026-08-23 03:31:44','2026-08-23 03:31:44'),('0299a2627c753f789491e40f9ff9c0b392288b30b6a8e9290d5b13c2a3128e11',28,'2026-09-13 15:56:14','2026-09-13 03:56:14','2026-09-13 03:56:14'),('05ed22422fe0737c9f208680e41b8e22af1fecaf41af21198502374932dbfa21',1,'2026-09-17 12:44:15','2026-09-17 00:44:15','2026-09-17 00:44:15'),('0703819f8669c740ae31fb063c823a8985a4c6f50ee870b77020d42e5e3bcd15',6,'2026-09-24 16:19:09','2026-09-24 04:19:09','2026-09-24 04:19:09'),('077ea28e37290a70167b7979a3021051ac3bf8a72872e5b2d90ac889e5216cb1',27,'2026-08-10 14:35:01','2026-08-10 02:35:01','2026-08-10 02:35:01'),('08ee0324e793f10cca738ac0f5cb6258f8c8d38961e49a4c95fbab2f7cbee05e',4,'2026-09-27 10:21:30','2026-09-26 22:21:30','2026-09-26 22:21:30'),('0a0bcb02d78f483d974aff4c60b9fce1c80fb0b7b42b2e5a6be1f2117aed0bb6',28,'2026-08-20 08:52:36','2026-08-19 20:52:36','2026-08-19 20:52:36'),('0ae12591ec2c1d9939373a072797e5f6d990f058cbd9166f70ae54fb73259748',1,'2026-09-01 15:10:00','2026-09-01 03:10:00','2026-09-01 03:10:00'),('0ae2d64198d9db68cbf12aaea7c341393c8afd49efe0db0ed8523afd14f2a97a',1,'2026-09-28 00:14:50','2026-09-27 12:14:50','2026-09-27 12:14:50'),('0aeec5e063db68d259c4f1ec466cf049f0d00d432add3ec8a410b28ed67a6d17',1,'2026-09-02 16:25:09','2026-09-02 04:25:09','2026-09-02 04:25:09'),('0b4c3cb7398fce626aaa4a661a4fea538f4bb5891416c6165f25bc24b73cf8a3',6,'2026-09-07 17:44:42','2026-09-07 05:44:42','2026-09-07 05:44:42'),('0c7699cfa57f3d81a264beb282589e16f6e1f9fdf6ad7768634df498ecb11de5',1,'2026-08-29 22:06:39','2026-08-29 10:06:39','2026-08-29 10:06:39'),('0dad952c01cec9b0a871e85fc3aee69626df805547c0f8eccb16db01764bfe7c',27,'2026-07-27 17:51:54','2026-07-27 05:51:54','2026-07-27 05:51:54'),('0dff5ff8e3c393cf10a45efde3806c15db37775e0df2201e65a19428a0a770c2',1,'2026-09-15 18:59:08','2026-09-15 06:59:08','2026-09-15 06:59:08'),('0f4b8b7156c9b74c00bae9e7a2b3c5f883d75439db580f4f0683404cb2fb7b6f',27,'2026-09-02 17:05:43','2026-09-02 05:05:43','2026-09-02 05:05:43'),('106b59ff985911046a8284a43afcb5576f997f90ecb23df6648e906a44f3c6c1',2,'2026-08-10 21:16:10','2026-08-10 09:16:10','2026-08-10 09:16:10'),('1356d8b809583d1ba1c99df544a9b53e09b8fb7c36b85bbf413a40b9c0d5e8a8',6,'2026-07-27 12:17:47','2026-07-27 00:17:47','2026-07-27 00:17:47'),('15e8f26b2b277c37ffc2d4091d16b184a4e7d9399cfd4b92731d47e38156c800',28,'2026-08-20 00:22:01','2026-08-19 12:22:01','2026-08-19 12:22:01'),('16151aaea670b51bc8f199402d7e6c237865c534d4dfcdb54a490b01f14ede23',28,'2026-09-26 19:55:01','2026-09-26 07:55:01','2026-09-26 07:55:01'),('172d3c73c9536ceb421b4a88ebfc39fd52ff13723eeee07f7175af0486024347',27,'2026-07-27 17:52:34','2026-07-27 05:52:34','2026-07-27 05:52:34'),('1975e63a8f6773f79fe7da2e9488bd12f5e6a118b6a03ca202d72be94f01181f',1,'2026-08-19 18:34:34','2026-08-19 06:34:34','2026-08-19 06:34:34'),('1bc18198cf926a8b1581a3ebc9b019127e8f5e98870e2ce1386c1917617adf02',28,'2026-08-23 15:33:09','2026-08-23 03:33:09','2026-08-23 03:33:09'),('1f338b4b2c9e42e9320b66507f65fa4a76f075f782a1269da21d314ee38583a5',2,'2026-08-19 20:42:40','2026-08-19 08:42:40','2026-08-19 08:42:40'),('1f9f09552d22d390b87284f575e1fe717fd7773b1ff945c42604ee8a4e151f72',1,'2026-09-05 15:30:42','2026-09-05 03:30:42','2026-09-05 03:30:42'),('200caec6f9bde5fc53c37b060a4771987fe3c15737a3e8bc9cfde762f3be13fe',2,'2026-09-02 20:19:54','2026-09-02 08:19:54','2026-09-02 08:19:54'),('2180630cb95991cffa46035734b574c88fcb0d4dda3973024541f1e23c277a60',6,'2026-08-23 15:26:49','2026-08-23 03:26:49','2026-08-23 03:26:49'),('269cb9dca29f52b1f1db291ee84d77f398dc9370c37068dd8294f3b403b07360',6,'2026-09-07 14:53:30','2026-09-07 02:53:30','2026-09-07 02:53:30'),('26fdca6806f413a7313ef78f78723985e2667bb78c2e4a216e33cbaae6ac1507',27,'2026-09-02 17:55:26','2026-09-02 05:55:26','2026-09-02 05:55:26'),('27155f654f13e5f351980822a3cbe63559d62812f7c9caa0863e776cdbe3c7ab',27,'2026-08-23 15:30:57','2026-08-23 03:30:57','2026-08-23 03:30:57'),('27ccef669f16e4490d60a8fe18ab3d121f38930a3f6ae5145241b6acf7f78ae2',28,'2026-08-23 15:25:52','2026-08-23 03:25:52','2026-08-23 03:25:52'),('283c69ddd20254ef411997f1f8074f20c45670c421281d5239e436237b7a629d',27,'2026-09-27 16:13:18','2026-09-27 04:13:18','2026-09-27 04:13:18'),('2ab8b67c3e4049e50890fc46b5aff824eb22be29e346cccb0e0f81725bed126d',27,'2026-09-29 15:55:31','2026-09-29 03:55:31','2026-09-29 03:55:31'),('2be7f7610bdb5fc8fbed018a0d4f2f39e1e6546c0b32949dafbf7c901ea35f5b',27,'2026-07-28 17:19:48','2026-07-28 05:19:48','2026-07-28 05:19:48'),('2d53516c13b41bfc5ec240166acff143082daf6f060ffd62fefce10e2b1bb50c',6,'2026-09-06 11:22:22','2026-09-05 23:22:22','2026-09-05 23:22:22'),('2e193a694b52224278bc7df5a1f98432847013c770419fa1998cde6dceb4183d',28,'2026-08-23 15:46:46','2026-08-23 03:46:46','2026-08-23 03:46:46'),('2e7036bd2089b80bef3131e190670ed8d1b93a42f95ac54e43a673b877b5f1c9',28,'2026-08-20 03:17:32','2026-08-19 15:17:32','2026-08-19 15:17:32'),('2ffc0d91cfe9791ec0a0ba44d23070657b9b8958bcdc3cab185582a45c011fd8',27,'2026-07-27 13:19:04','2026-07-27 01:19:04','2026-07-27 01:19:04'),('309979b1bda591730f1d058cc556b88637ebb8af184cd87930eb7a2568abec6c',2,'2026-09-02 21:27:53','2026-09-02 09:27:53','2026-09-02 09:27:53'),('30e6a1eb23c0dd27c526c6fac2598d2ea4cc60e196afc5cadea898afa81cf711',1,'2026-09-05 12:47:09','2026-09-05 00:47:09','2026-09-05 00:47:09'),('32388793489479d82406c46c0471f718eedf88867f4814720d417cdc56fcaa8f',1,'2026-09-05 13:43:33','2026-09-05 01:43:33','2026-09-05 01:43:33'),('3364cae1642d5edeab1a54990777f32ce98d38c87db4ec0e8ae6e02d1d8046fe',27,'2026-07-31 14:12:05','2026-07-31 02:12:05','2026-07-31 02:12:05'),('33b69d2ec988e2331e056cf37ee3b97583bf34e1ba275cca41b5cb0a560f828e',6,'2026-09-25 01:28:32','2026-09-24 13:28:32','2026-09-24 13:28:32'),('3487240dc9bff8e5f0a0ef365fdf9ece993b458d6cbfd7d6eb4550495593a094',2,'2026-09-14 13:23:48','2026-09-14 01:23:48','2026-09-14 01:23:48'),('348a807ca54c6913cc1e9dd0300f66c0f6f816ec3d73db0d652a3e7f127a107f',28,'2026-09-02 21:06:05','2026-09-02 09:06:05','2026-09-02 09:06:05'),('37ae29790c1e3c95ab989ed53d4d7f56e290da895450f98c269693ea4649edb5',1,'2026-07-27 03:34:16','2026-07-26 15:34:16','2026-07-26 15:34:16'),('39236195febced9d39bf5397c1d87760e8b497840c2a116cda932e6a9c0ef284',6,'2026-07-28 15:39:16','2026-07-28 03:39:16','2026-07-28 03:39:16'),('393df83ac30b1862ce8d5b1bfa48de1a99b688f50df0d710ad36da8e0ea1c1a4',27,'2026-09-05 15:29:55','2026-09-05 03:29:55','2026-09-05 03:29:55'),('3b9d77826fde1765e6e28064327dc7b9cd48faaab6d2e6a74945f9617ea39de9',6,'2026-07-27 03:17:54','2026-07-26 15:17:54','2026-07-26 15:17:54'),('3bc97c7f70cb35f8228c3e458d1b717aba72362743d7a866fd05011aa234ddb5',1,'2026-09-16 17:53:36','2026-09-16 05:53:36','2026-09-16 05:53:36'),('3dc4c02ae9244b8b97a2d4d8675b7beb0f05af832da3835a7540b843c318a31f',27,'2026-09-02 19:03:35','2026-09-02 07:03:35','2026-09-02 07:03:35'),('3e600a8cac6caa2ad280618e2ac98faf0a9eb37c40c3f0cc7695ce920eb69df6',28,'2026-08-29 22:27:57','2026-08-29 10:27:57','2026-08-29 10:27:57'),('3f2954098998ce2f8e5ef4c196f711969a818c8cfe70e0c159aea6a79c18f0d1',6,'2026-07-27 17:51:10','2026-07-27 05:51:10','2026-07-27 05:51:10'),('3f601fc84c69ee22e64dd3fd83d8fea7ddfe504d7bc717892a2d0df6c76db08a',6,'2026-09-28 13:53:10','2026-09-28 01:53:10','2026-09-28 01:53:10'),('3fd09a3d7f08937b82d172d18749eb02971e0db9cad54f9c3171d40cdc19df7c',6,'2026-09-02 20:40:49','2026-09-02 08:40:49','2026-09-02 08:40:49'),('40d3fee83a906534bfcac7746518f891d6e938cbaf057be429d3485cdcf3cd97',28,'2026-09-02 17:23:58','2026-09-02 05:23:58','2026-09-02 05:23:58'),('410b25d6f75c25db63b025532e4a147698a4f554d201069260e81af6927c3418',1,'2026-09-02 15:16:30','2026-09-02 03:16:30','2026-09-02 03:16:30'),('415da8ce27da8aedf26cbe4ad5b2d483c6e26e7013e436ad88eaedd51b01ddfd',6,'2026-08-29 18:45:36','2026-08-29 06:45:36','2026-08-29 06:45:36'),('4375a52fd8a43581d20c0ab7c6fa8677009c4d7f9500139c686c009e3b7dcb18',27,'2026-08-10 21:39:42','2026-08-10 09:39:42','2026-08-10 09:39:42'),('439c405437bb2acc6305d433832c823df828b0a70a63d24beff5a4c28bd4d7e2',6,'2026-08-10 13:14:35','2026-08-10 01:14:35','2026-08-10 01:14:35'),('44c65ac9351b22268f9f8c387e76eafea3865c0b8fcc34f44317732e8db0017c',28,'2026-09-02 17:08:14','2026-09-02 05:08:14','2026-09-02 05:08:14'),('45723df0616f3a47417b53b368faa400232b9d44167cbe268e255af5e844468d',28,'2026-09-10 13:16:52','2026-09-10 01:16:52','2026-09-10 01:16:52'),('4763a8e7ed8b168d26adac2155059a278ea35b49ebda0a9e99ddb8f033a31faf',27,'2026-07-28 17:02:45','2026-07-28 05:02:45','2026-07-28 05:02:45'),('482dd0b6604dcb20b7cffc3d65eb3ff5995cb1376e0ba47a29702b26963550c4',1,'2026-09-28 16:42:45','2026-09-28 04:42:45','2026-09-28 04:42:45'),('48eb6657d8f51b8d0b07ceafe3ad520ccd078c8e6008e8cf51d57b38f97b1e96',1,'2026-09-05 22:08:43','2026-09-05 10:08:43','2026-09-05 10:08:43'),('49c2e20313d85a5f204143757be89a7cf1fc0068e777e19515332030e818f0b5',4,'2026-08-29 21:39:16','2026-08-29 09:39:16','2026-08-29 09:39:16'),('4ab1cbb696216c64d1799b669827589eaad698ca0d4b271ef9457393b80f1b0e',4,'2026-08-29 15:41:55','2026-08-29 03:41:55','2026-08-29 03:41:55'),('4af4f9d0e84d71d1b1f349823a817ec462682daf09e51f6b968722be14247f7f',28,'2026-09-27 15:35:35','2026-09-27 03:35:35','2026-09-27 03:35:35'),('4b3c1fcddfd6f47e588a7c0b5fa0c8598c7d8ab8ac767d8c0d06a26a907254bb',6,'2026-09-01 18:22:29','2026-09-01 06:22:29','2026-09-01 06:22:29'),('4bfb3d4e51d2485a73b73805b5020ef395bb5da3cfdd7309700bfb99f2e7c847',4,'2026-08-19 18:38:25','2026-08-19 06:38:25','2026-08-19 06:38:25'),('4d2a946f3e040d6e9b47758365cb251ef400b20c847be0cb349fef70040be9ab',6,'2026-07-29 14:20:33','2026-07-29 02:20:33','2026-07-29 02:20:33'),('4fa090d93cbbd5081c458f2152c9ce3338ae7bb712ef5fd7aa5f638e7519efe8',1,'2026-09-10 02:17:47','2026-09-09 14:17:47','2026-09-09 14:17:47'),('5050060c1f68845f24c391f0358309d7ae8d9ca72a1877327d4ec6f6400e132e',1,'2026-08-19 19:44:00','2026-08-19 07:44:00','2026-08-19 07:44:00'),('507bdb365b33c6b73ea5f6c22e8cab1794a30a3fc925d40a145c757b10abfd88',6,'2026-07-29 14:22:50','2026-07-29 02:22:50','2026-07-29 02:22:50'),('50d11071bb4245b1640edeb85dbaa03a93692aacc8da8840f35d8693f1019ccb',6,'2026-09-27 14:57:03','2026-09-27 02:57:03','2026-09-27 02:57:03'),('50e2ca467c14d8a15013a5bff9417a2f71eb0fe763e0d48b652cae802a1eb395',1,'2026-09-02 20:57:57','2026-09-02 08:57:57','2026-09-02 08:57:57'),('516b1211d72e83c0707e8c67e128ab8e593cd21d9a931b35dc95d10091ef68a0',2,'2026-09-09 14:32:16','2026-09-09 02:32:16','2026-09-09 02:32:16'),('532364305a1017ca288a4b7b9970cc6368c5eee63689aeea1d6f14fdf3e5f2a4',4,'2026-08-19 18:35:31','2026-08-19 06:35:31','2026-08-19 06:35:31'),('53a0a1483158b08e39fcaec79c18e189ff203159fd5a58df728bfcc676cd587a',1,'2026-09-10 23:09:53','2026-09-10 11:09:53','2026-09-10 11:09:53'),('5708fd7b5632755a84c9ee2419d09f00ca33ad53772daec5da543ae0768b5f38',1,'2026-08-20 00:01:46','2026-08-19 12:01:46','2026-08-19 12:01:46'),('5846ec3ac2c3e354425cd28c2f9d43d2e8c7f24c7913c7f33a3b800963cda42a',4,'2026-08-19 19:59:23','2026-08-19 07:59:23','2026-08-19 07:59:23'),('591902181ac5b4257e063095cf3c33267e17e04fdfdaa73dbe6f64e958fc7ff8',1,'2026-09-01 17:57:15','2026-09-01 05:57:15','2026-09-01 05:57:15'),('5bc946683d07b1d3af5bb19b2ea2f8289df03163d46b64e9642f777ef30fe721',1,'2026-09-10 16:06:43','2026-09-10 04:06:43','2026-09-10 04:06:43'),('5bed6de4b225a52bdbc1b43ceaa4986586d6d4d44860a1f7e8e6ebd279db72ed',28,'2026-09-09 21:50:29','2026-09-09 09:50:29','2026-09-09 09:50:29'),('5c01158678a29fad2f50defdfb3f189b8df4f32dfed0f25344ad3a4411f46e7c',28,'2026-08-24 08:48:43','2026-08-23 20:48:43','2026-08-23 20:48:43'),('5c9e075400362c17f6533492b85d110efca4542811c9d42c7b30fd7c90fede7c',1,'2026-09-05 13:53:27','2026-09-05 01:53:27','2026-09-05 01:53:27'),('5cb38c65b294bfb2b6d050124b716e8eae53f61ae7568ad9ddbfa36dae7dd49f',6,'2026-08-10 21:34:13','2026-08-10 09:34:13','2026-08-10 09:34:13'),('61c45ab691cc467e10cf496b11c869419acdfb7bafda32c73f9009471ed3bb9b',6,'2026-09-27 14:27:44','2026-09-27 02:27:44','2026-09-27 02:27:44'),('631a65862fbfb77c239cb9ee5f13176caf55b69d608ddff93a532bab97b11e78',1,'2026-08-29 21:38:57','2026-08-29 09:38:57','2026-08-29 09:38:57'),('64cdc0d19ffb3e1503a90fd31c14e97f6ae84ed5f17419400e1d054b7056ab58',6,'2026-08-19 20:06:19','2026-08-19 08:06:19','2026-08-19 08:06:19'),('650c4586f5822c3aa9afa440903a3e64bc647cc91b83a71d4fe6e0f0a443af0b',1,'2026-08-17 21:19:50','2026-08-17 09:19:50','2026-08-17 09:19:50'),('662c5015e534f7646602df669826784b8ab1485ad147d091b19c9afd0756f4da',27,'2026-09-27 16:38:29','2026-09-27 04:38:29','2026-09-27 04:38:29'),('669a0b1130b2908fb36dfcb30571c09309ed74d7e570a31f8e617a8e44c4f478',1,'2026-07-27 03:55:30','2026-07-26 15:55:30','2026-07-26 15:55:30'),('6a3f5546c8a5942822d27216348f058161faa56e41dab75b221fe775b634d60e',6,'2026-07-27 03:27:16','2026-07-26 15:27:16','2026-07-26 15:27:16'),('6abdb701d9b6327caeb6f98fd884ede3cc83dd251580fe4e88b7e7ef37ae4385',1,'2026-08-19 19:13:18','2026-08-19 07:13:18','2026-08-19 07:13:18'),('6ad0c66d4863f2d9eff0b55b46d08bc437216d260c715be56a154a2f542e35db',27,'2026-07-28 17:12:06','2026-07-28 05:12:06','2026-07-28 05:12:06'),('6e76e067945fd82f71a8e7987a966a61e0fc57c4fdab095ee3914926dac6072f',2,'2026-09-09 15:25:10','2026-09-09 03:25:10','2026-09-09 03:25:10'),('6ebe8c4f05e91287aee7bda98e40f0bf2cc7c611c769e270214d2259fd8b0ba8',1,'2026-08-20 08:49:42','2026-08-19 20:49:42','2026-08-19 20:49:42'),('6f076761b08d65b633f0be34b4ff817a05a388355abaaa4de7695b1764f61dce',2,'2026-09-05 13:49:02','2026-09-05 01:49:02','2026-09-05 01:49:02'),('6f6bd2c96f1711855e6e4ea42c84beb7df85c76efb370911cedf1b0c3ac95899',4,'2026-08-19 20:29:49','2026-08-19 08:29:49','2026-08-19 08:29:49'),('70868f770feaa50acc835254613ef4d48389616fc4fda77e6c637bf05c870fff',28,'2026-09-05 13:34:26','2026-09-05 01:34:26','2026-09-05 01:34:26'),('71025fb7bb6643e335a864c610df36058c3ee4fc8fa77139e186c98e17852f82',2,'2026-09-27 00:47:52','2026-09-26 12:47:52','2026-09-26 12:47:52'),('71096e4b7c9a4b3cf1fd08b5fa80ce02f38c7142f79c642694c8ba5f39a71c66',29,'2026-08-29 15:51:20','2026-08-29 03:51:20','2026-08-29 03:51:20'),('715e9eaf8c15dfa50ab84e11faf4164e4354954adcbd0bffc0a6ab3c3831d0b4',6,'2026-08-23 15:30:32','2026-08-23 03:30:32','2026-08-23 03:30:32'),('736e7111d2de8b685b69883529ff998ee3ac7afe9eb570e4c719cc7c2a7d31c4',27,'2026-08-10 14:23:14','2026-08-10 02:23:14','2026-08-10 02:23:14'),('74b8c8424dce030bb3101a1d1acfc9f37fad4a97dd25739d7cf1c92e7979e8c5',27,'2026-07-28 17:09:19','2026-07-28 05:09:19','2026-07-28 05:09:19'),('760453cc4fc753bae9849c7a72d67e897d977a23e8c7a3e4893ff697a63e75b5',28,'2026-09-06 19:41:48','2026-09-06 07:41:48','2026-09-06 07:41:48'),('7641be32bca65164aaea3aaee241a283eaae9a160ffd390e89777dac06aaf38e',1,'2026-08-17 12:37:09','2026-08-17 00:37:09','2026-08-17 00:37:09'),('771eaf5a1193fbf421e84f0977d2b7883d54282f7dfec4a057d572daf7597045',1,'2026-08-24 12:23:34','2026-08-24 00:23:34','2026-08-24 00:23:34'),('77b395b43ba750a516ab73dc31a61c268007a01618decdeadffae57046e2eb51',27,'2026-09-02 19:04:55','2026-09-02 07:04:55','2026-09-02 07:04:55'),('77dc5df5549edb862e10fd941548889554256133cc74ea7f15ebf8dbec23d36a',1,'2026-09-02 17:05:55','2026-09-02 05:05:55','2026-09-02 05:05:55'),('79eb02cb569b00fd27c70ade69649759f0f9dca4f72acf431d223c5942b1d10c',2,'2026-08-19 17:26:47','2026-08-19 05:26:47','2026-08-19 05:26:47'),('7b88a6048953dfd258d442b96858e815f78e157bf4d1e9497b7bd9ecc82f76c7',28,'2026-09-14 00:25:15','2026-09-13 12:25:15','2026-09-13 12:25:15'),('7bed59871e1be34d366a86d2012539f2bb6797230c2ce1d493151af5b8489270',28,'2026-09-02 17:53:45','2026-09-02 05:53:45','2026-09-02 05:53:45'),('7c8a5f062baea9d8046bd5099011bae17b17be088f35a5918708b0d6607c8a40',6,'2026-08-10 21:21:12','2026-08-10 09:21:12','2026-08-10 09:21:12'),('7cc326b139cd69fbbcddb3b3f85a1cbc265725786b2890981c6ff93497cd68eb',6,'2026-09-02 20:43:46','2026-09-02 08:43:46','2026-09-02 08:43:46'),('7d3a936569b4041fec7758039526ffd2d356a71c24001b48344bea23a39a05bd',1,'2026-08-14 17:53:26','2026-08-14 05:53:26','2026-08-14 05:53:26'),('7f071e2253dcd093b5d27210b68d9a47455851269dd3c470f0f34abc1503be20',6,'2026-08-10 21:31:46','2026-08-10 09:31:46','2026-08-10 09:31:46'),('7f926d0771ad93f162df2e323626d9e57a6807a5b5aa0c6d33764e0aa571b010',1,'2026-08-20 02:51:46','2026-08-19 14:51:46','2026-08-19 14:51:46'),('7fa204c25293e43b656a507344ac4a66dcbe4746508b08a3bef446ab8e480d13',27,'2026-07-27 17:50:26','2026-07-27 05:50:26','2026-07-27 05:50:26'),('7fa3807c8a99727424b9a0128044930a9b80b5039a7d0410a6ef719c7686b377',6,'2026-07-27 03:50:57','2026-07-26 15:50:57','2026-07-26 15:50:57'),('7fb8da60be73c2f8c98a969d46c44d4ae1d3293a06296f57f8a04c559d0ec584',28,'2026-09-05 13:54:10','2026-09-05 01:54:10','2026-09-05 01:54:10'),('80247dc12c92c3ea132b8c5374882693c2e71c9c2f7d716e12ea885fc9f8fa2b',6,'2026-08-23 15:47:08','2026-08-23 03:47:08','2026-08-23 03:47:08'),('8061ccbde01a3ac5ab2c6c2ff8c76eaf5205de9aeb20db592b864b24d1749c94',1,'2026-08-10 13:15:47','2026-08-10 01:15:47','2026-08-10 01:15:47'),('81e30fdcc2ad997e9e269f8925da3a590600e7287e54d248468b5b7af97066de',4,'2026-08-22 20:37:40','2026-08-22 08:37:40','2026-08-22 08:37:40'),('81f9c72f599173fb7900f952afa7d86d9f0882186ded17b219912e67dc00c8b1',1,'2026-07-28 17:05:41','2026-07-28 05:05:41','2026-07-28 05:05:41'),('8218a13d1100a95e4f94af18e7f42e02fffb6529609388dc535dfd80254ff60a',28,'2026-09-02 19:56:35','2026-09-02 07:56:35','2026-09-02 07:56:35'),('83615e38ae955da727da3edb94697ac67815a62835bb6a738eb855bd5e56e1ea',28,'2026-09-02 20:01:59','2026-09-02 08:01:59','2026-09-02 08:01:59'),('839c6a446731d9d661db08648fd9d434865daaf9507bcbda731d5f93c36c0dc3',1,'2026-07-27 12:44:17','2026-07-27 00:44:17','2026-07-27 00:44:17'),('84408829d9ec6e20fbc5d85981ca2353ff057b8a7853281a72e8bac429414242',6,'2026-09-29 14:13:37','2026-09-29 02:13:37','2026-09-29 02:13:37'),('846afd324acc41500c394370d9e7f336bad7dcaa595bd2e76b35ce622e07ed35',6,'2026-09-02 20:49:16','2026-09-02 08:49:16','2026-09-02 08:49:16'),('84a1c0217672cae189980866e368478df2fc3051254950997fa6c8e42061f191',1,'2026-09-02 20:26:33','2026-09-02 08:26:33','2026-09-02 08:26:33'),('85ca0f9f834adbdb0673570df73ae3461f117d5dd2c54d3917dc0133a3246f17',27,'2026-08-24 08:49:47','2026-08-23 20:49:47','2026-08-23 20:49:47'),('85cbb393c858ed88b0828312a51a5e05faaf1384182d8cd0aba929b6e6147900',1,'2026-08-01 18:07:37','2026-08-01 06:07:37','2026-08-01 06:07:37'),('87d9c4a31693a0496ef159b0be8480f71ed9d1dac4df2e566b5d947ac50ca969',1,'2026-08-19 13:50:51','2026-08-19 01:50:51','2026-08-19 01:50:51'),('8883e7eb92ea1b3bcc38d96591ab36dee88c2531f10bd96c3035e7b58567c2b1',1,'2026-07-31 14:17:57','2026-07-31 02:17:57','2026-07-31 02:17:57'),('88b1e19fe1fb08b2c9c6577ed4f48ef7cc2a13df16210a9ca38194aa8a58042a',1,'2026-08-19 20:06:38','2026-08-19 08:06:38','2026-08-19 08:06:38'),('898d41e7be261ae8d2764f9a22ac9ba4b21e3ec2c4383318a5fce5f724b33faf',1,'2026-09-02 21:05:22','2026-09-02 09:05:22','2026-09-02 09:05:22'),('8b7fdf0af8334b3b044a2b5d133f8a9c5f0b55917b21d8a9701a66dc52bd6622',28,'2026-09-02 17:24:48','2026-09-02 05:24:48','2026-09-02 05:24:48'),('8b96743bbb73200121a883f78eed23c95fc55205319da5002abd8bece36a2c04',1,'2026-08-19 20:51:32','2026-08-19 08:51:32','2026-08-19 08:51:32'),('8ba0cc0a4363770ff0f2023f6b0d9bf4e122da08e5783a7372724d371d456240',28,'2026-08-23 15:09:58','2026-08-23 03:09:58','2026-08-23 03:09:58'),('8c2f490f61769fa5ae6bdd12ddcfd868b404736a3e3c676d86be0c56e89a4bcc',28,'2026-09-02 17:35:53','2026-09-02 05:35:53','2026-09-02 05:35:53'),('8f51403e56d1a999584df721a00ac60d839d0bc9bc37d4652564667f4da1008a',6,'2026-07-27 04:06:39','2026-07-26 16:06:39','2026-07-26 16:06:39'),('90eab2ad14e4a1ee7477be3798fb1596adf4badb67eb8bc19a744834b7415f3e',1,'2026-08-19 20:30:14','2026-08-19 08:30:14','2026-08-19 08:30:14'),('91990eb361516c35b39b5af98273c96cc780b6efeb497f7f67865621bec8b91d',27,'2026-08-23 15:28:00','2026-08-23 03:28:00','2026-08-23 03:28:00'),('948c27ae6b9093b2a4c643f8f6f741a90b5f6e94252d5312f18c7c90f0842d8d',6,'2026-09-08 14:54:36','2026-09-08 02:54:36','2026-09-08 02:54:36'),('9645fabe951fb9b65f0bf40bb3ab9b82a95bf8d97fde5671497275dd042f366d',6,'2026-07-27 15:40:24','2026-07-27 03:40:24','2026-07-27 03:40:24'),('96b9b6a6c029e05d3ca617c4f72c8a01dbdd9bca912504348f6471b6ed6afed9',6,'2026-08-10 21:24:55','2026-08-10 09:24:55','2026-08-10 09:24:55'),('96c8ca40aded2ad66e9921d0031113310b6c18efa6f29841e7b38180314fb72b',27,'2026-07-31 14:12:28','2026-07-31 02:12:28','2026-07-31 02:12:28'),('979cfc1ea8b2d61bdec8602979f6f9e6e4e257a8fe71742049f4993633e2bd66',28,'2026-09-02 21:04:39','2026-09-02 09:04:39','2026-09-02 09:04:39'),('990e6ed35cb76d61b046bcb0c66b35fda07b0cb314033ba805bc1fb51559c29d',1,'2026-08-19 19:02:39','2026-08-19 07:02:39','2026-08-19 07:02:39'),('9971c8d69a9b54d033d92b72001a3a5f8e8e16050245b5b1508a942c0fd9f2a6',6,'2026-08-29 21:41:34','2026-08-29 09:41:34','2026-08-29 09:41:34'),('9afcdc6ee64e00705f25aa1ae3711a8b10084a118baf19342f3d417ec1a89ca3',6,'2026-07-27 12:49:44','2026-07-27 00:49:44','2026-07-27 00:49:44'),('9b779d5d7cde971d2a21f5da80c721bd5c88b35f368858f3297708b593d65c16',28,'2026-09-02 17:56:14','2026-09-02 05:56:14','2026-09-02 05:56:14'),('9d68346fbbc91102dfffafb91cb03189bababc73c6e70b4eda41fe8cd59a1590',6,'2026-07-27 04:05:39','2026-07-26 16:05:39','2026-07-26 16:05:39'),('a32c0a98de72f1aabcd4d6e0ce210e37be7a6a7f7d99bb214079d190511b15de',1,'2026-07-27 03:36:51','2026-07-26 15:36:51','2026-07-26 15:36:51'),('a34a466e7c686be6f93279afbf147f764d6d419ffca0c63d68defc0b7c00d62b',6,'2026-09-25 21:01:50','2026-09-25 09:01:50','2026-09-25 09:01:50'),('a66cb66f5f2e1dff554f2a304251468c35fdd55a8e3384640002f4a5cc712a86',1,'2026-09-02 20:11:46','2026-09-02 08:11:46','2026-09-02 08:11:46'),('a7aa58a742b654b6270adf8e779e648dd355b9c8c5c98597ff8de37a5182d3b9',6,'2026-07-27 03:54:22','2026-07-26 15:54:22','2026-07-26 15:54:22'),('a8a7b77974d5646cb9d16eb3a1fe68c44ad3dc35c5a76e1467d4449739e5f7cd',27,'2026-07-28 22:29:57','2026-07-28 10:29:57','2026-07-28 10:29:57'),('a9372321fbd4e93bbae2e3506bf413a438b0cd2fbeb0e85f4c392360f8cb15a2',28,'2026-08-19 19:43:36','2026-08-19 07:43:36','2026-08-19 07:43:36'),('a94058527023e2560c332e556dbad7e180b6324f2ad113d957522eca96da9d2b',27,'2026-07-28 17:24:55','2026-07-28 05:24:55','2026-07-28 05:24:55'),('a95b4a8a37877234effd9e2e4fd6f99384a194bcb3f2f633c396919eabfa2008',4,'2026-08-22 20:32:48','2026-08-22 08:32:48','2026-08-22 08:32:48'),('a9c1d0b288496bb8f802f099c2466e7aa0a453221c710d3294d1ce297005acb0',1,'2026-09-01 18:22:13','2026-09-01 06:22:13','2026-09-01 06:22:13'),('aaa8c3c8d06ff2e6c13b319f187204ed5383e68a26b1962c02e5d6a865b92bb9',4,'2026-08-19 20:29:01','2026-08-19 08:29:01','2026-08-19 08:29:01'),('aafc998e4104238635960b1d3cdfb2ec7fc66d46efed7eec577a26143ddbe1e1',4,'2026-08-19 20:15:42','2026-08-19 08:15:42','2026-08-19 08:15:42'),('ac3ff58baabad24391f1893434b5e56a9721086b6ae9511c8b67c245cfe85c8b',6,'2026-08-17 12:49:46','2026-08-17 00:49:46','2026-08-17 00:49:46'),('ad86e14c96e2484664b3ba7db8fa1e37980d4814d92588b0f9c9807061e8b003',28,'2026-08-20 01:12:37','2026-08-19 13:12:37','2026-08-19 13:12:37'),('af0a6d36d1ae70e6e92f2f9d8905e2f62427c38fe3cc9574b4493893994953ae',28,'2026-08-23 15:08:17','2026-08-23 03:08:17','2026-08-23 03:08:17'),('aff792387f3da9dd8494a72bbe3834109f40c01c9472d0236dba53a93063ce1e',27,'2026-07-29 13:58:54','2026-07-29 01:58:54','2026-07-29 01:58:54'),('b0524e72734ed4426db51e6504f1d5a72d5e49e2855001062e1e38925d271d04',6,'2026-07-27 12:32:38','2026-07-27 00:32:38','2026-07-27 00:32:38'),('b06263902838df36919e11e7b6c637982450593b9370585050cd6aed562fd694',1,'2026-08-19 20:28:46','2026-08-19 08:28:46','2026-08-19 08:28:46'),('b09299e72c6f206bbc1aa086df9779daf4109f1bfaf828f6e343ec3670992c53',1,'2026-08-29 22:26:53','2026-08-29 10:26:53','2026-08-29 10:26:53'),('b12bc9a83eef7c3270419c79d350fb8cb82679e21ce9c073d55527a2b3d7eb28',27,'2026-08-17 12:57:09','2026-08-17 00:57:09','2026-08-17 00:57:09'),('b14ea96bcdcba647fa87d371ff9e3940584f1b4ef77092715bcf7d8e080053d8',27,'2026-07-28 16:23:26','2026-07-28 04:23:26','2026-07-28 04:23:26'),('b2de846a1d4b6a4e6160650fbf9c257e8f4cb7293e665f828a0f41383e784869',6,'2026-09-02 17:03:49','2026-09-02 05:03:49','2026-09-02 05:03:49'),('b3df7e074ab2f13da88774acd933dc20370a5e9758c4482c57fbe0a66fca6bf8',28,'2026-08-20 09:08:05','2026-08-19 21:08:05','2026-08-19 21:08:05'),('b3fcdc3f4ba4a4af240195e7bb21b6995180b8789b33c81ed2636d1965c629a2',6,'2026-08-20 13:05:26','2026-08-20 01:05:26','2026-08-20 01:05:26'),('b53ecacbf978134b76ea1aae6039789c240d8853c6fa6eb4ad31ed51e5788622',27,'2026-07-28 17:11:51','2026-07-28 05:11:51','2026-07-28 05:11:51'),('b58a6b6d2887cf06e8fa159e07521f46772cd9436132d707cb059e75d58c6664',6,'2026-08-23 15:46:36','2026-08-23 03:46:36','2026-08-23 03:46:36'),('b5a375f86847f935de9a25da2796e9d7eb48f5cf409f4232764ecc7659ad788f',27,'2026-07-27 17:49:59','2026-07-27 05:49:59','2026-07-27 05:49:59'),('b5e944d071ee1d560ef37e4bfe2a309bcef4db3fb6ee64dc05a734c1d0c9b67f',28,'2026-09-02 17:36:36','2026-09-02 05:36:36','2026-09-02 05:36:36'),('b682de75e3460bd30edd5064836ca2426b3778c7ebdf2730b152e813f407ba5b',28,'2026-08-23 15:29:13','2026-08-23 03:29:13','2026-08-23 03:29:13'),('b7eba3a075d5305bb1ea449bd23192b915fb8b3d45e934156db599d4663379ab',1,'2026-08-29 14:19:23','2026-08-29 02:19:23','2026-08-29 02:19:23'),('b9b857dfe0d281d00839031d4b493e14c9127e1791f21651d85bfda119d0738e',4,'2026-08-24 08:43:31','2026-08-23 20:43:31','2026-08-23 20:43:31'),('b9bb81228de83cebfc9aad5d7d95c1998215c9dc96f90dbb91a98d2bca8eab1b',28,'2026-08-22 20:14:49','2026-08-22 08:14:49','2026-08-22 08:14:49'),('bc28b93e71d45a88a252a457f98d574908ae65e6f7f2f34fb1ede17e456a5ca1',27,'2026-07-27 03:36:16','2026-07-26 15:36:16','2026-07-26 15:36:16'),('be6bfed12669da6bb2c0f608ed80e78fe3988ba7e3483737361f4e88deeaa461',1,'2026-09-14 00:44:49','2026-09-13 12:44:49','2026-09-13 12:44:49'),('c08985c4b63fd82f451727604e0ceaee23202baac2ff7c4b1560bd3e1a264ad6',6,'2026-08-24 08:24:43','2026-08-23 20:24:43','2026-08-23 20:24:43'),('c4adf9849fadfaca1f9df29cb8be9e23d7d0fcac70ce98c6fcd9888504781b78',6,'2026-07-28 15:39:44','2026-07-28 03:39:44','2026-07-28 03:39:44'),('c5d987b2b2de69c394d98bdfd294b6b30c750a29c466800c241f9921d96503e5',6,'2026-09-26 00:59:58','2026-09-25 12:59:58','2026-09-25 12:59:58'),('c7298eda601f36f4e7b24b4644aebd899781baf36bbfb78fc4d727a612a689f1',27,'2026-07-29 14:15:32','2026-07-29 02:15:32','2026-07-29 02:15:32'),('c72e2a807c4b1ea70ad23235560cd87152ca621fe757e1eb73d6d81c82467034',28,'2026-08-19 19:07:31','2026-08-19 07:07:31','2026-08-19 07:07:31'),('c747e26074fb0291fc00aee0c2c4587fd5eae9e08094fcd50c88dfa00ca5b649',1,'2026-07-28 22:10:27','2026-07-28 10:10:27','2026-07-28 10:10:27'),('c7ec92cbe4d28c007fa7a6a90938b124ed072ed6367cba93b055a7f8aaaed6b9',6,'2026-07-27 03:31:27','2026-07-26 15:31:27','2026-07-26 15:31:27'),('ca1d6e30527e02848d8c18d5592286292dd8e459d2b866e64e4bd7948cfe6b41',7,'2026-08-20 00:21:42','2026-08-19 12:21:42','2026-08-19 12:21:42'),('cb5e1a6592804c02f2d81fa483a002fe99cddf2321872d9a83d986e845e09b9f',6,'2026-09-01 15:04:43','2026-09-01 03:04:43','2026-09-01 03:04:43'),('cb9211f3942b7ac56ed2a8381374bfe0cd7b875ab0e6f6433b2d877eb20fc6cf',27,'2026-07-27 15:11:45','2026-07-27 03:11:45','2026-07-27 03:11:45'),('cd18d19d84038a45774e0554f90d41fb21fa08fdda0e1c339e2d7ddaa6335089',1,'2026-08-10 20:38:10','2026-08-10 08:38:10','2026-08-10 08:38:10'),('cd2a3c01d0e65986725e5893043f093606d230b393160c21221c1608be9de866',28,'2026-09-05 23:02:03','2026-09-05 11:02:03','2026-09-05 11:02:03'),('cd41d74f1db52b3b78fd8473f7aad4daad4a3c00749a96487e354fa25f69ea6b',27,'2026-07-28 17:43:44','2026-07-28 05:43:44','2026-07-28 05:43:44'),('cfbc4c928d431e3c9d0ec8807c377e497fdbd37f9742769a31b017142aa576ff',4,'2026-09-17 19:45:31','2026-09-17 07:45:31','2026-09-17 07:45:31'),('d135b119e58f921b397b13215027953b017e9575b09a4f83f269b816b913f2f0',27,'2026-07-29 13:54:39','2026-07-29 01:54:39','2026-07-29 01:54:39'),('d255df5cd2df8202907fee47d18377ec651e132453c3ceebd377a7d45774a260',4,'2026-08-29 15:50:32','2026-08-29 03:50:32','2026-08-29 03:50:32'),('d2c87042e7d966f2924af20d5aeafd22790bfb08098f73aa95a096692ad3dd64',1,'2026-07-27 12:51:09','2026-07-27 00:51:09','2026-07-27 00:51:09'),('d419e0fd844d3366409218e36182a2ed4be6ce77870c41e1e51ada44fe514c81',6,'2026-07-27 04:09:35','2026-07-26 16:09:35','2026-07-26 16:09:35'),('d7297d7f298be1a16f614c96223e88e8b4f285cf40cbc1bb76ea2dd14a9121cd',2,'2026-09-02 19:04:10','2026-09-02 07:04:10','2026-09-02 07:04:10'),('d9fb0caae7ebdc9b1f14db4d7a844fc801586b2b60ba1b3ce8c07d54f3c38851',1,'2026-09-05 23:02:49','2026-09-05 11:02:49','2026-09-05 11:02:49'),('da2cda941384e63447ae07d497b9517fd3405dc1b36877ea4ec2a1b05c807649',4,'2026-08-19 19:03:06','2026-08-19 07:03:06','2026-08-19 07:03:06'),('da3ca71081e87c116ebb1cace7a41ab6c27d3c9bbcec5a8c2e9a5fd54fbaba4b',6,'2026-09-08 11:17:21','2026-09-07 23:17:21','2026-09-07 23:17:21'),('dac5f4731cdb908128c32747605976e8ff39d98aa2c67774d0fa2d6663a98e12',27,'2026-07-28 22:10:12','2026-07-28 10:10:12','2026-07-28 10:10:12'),('db39b356500bcad29fc12343ce969dc102552b7bd634f82c1e6e750e20ee1e32',1,'2026-08-19 20:29:29','2026-08-19 08:29:29','2026-08-19 08:29:29'),('db4cb5d7257bdde26185fed4e6c11ad6de365e05c3cd3fd58086d34b92d908d5',6,'2026-07-27 03:26:49','2026-07-26 15:26:49','2026-07-26 15:26:49'),('dbfcfdb2e32ec292a4ec95933cb13efedd98236743d920b05512651edd9e14d8',28,'2026-09-09 19:47:23','2026-09-09 07:47:23','2026-09-09 07:47:23'),('dc066ff9daadda704ade76d8200025861b389d1e562417ab4f001ecf46121158',1,'2026-08-10 20:22:59','2026-08-10 08:22:59','2026-08-10 08:22:59'),('dc3df63cb62f212999a75d9890d6771580a3d73688742a62df7fd4608fcdcfde',1,'2026-09-20 13:58:39','2026-09-20 01:58:39','2026-09-20 01:58:39'),('deb977ee9a9fbedd4a8c3ba7d220f96b4d7f9f953a91b290d76c2e4105f97c52',2,'2026-09-05 15:29:30','2026-09-05 03:29:30','2026-09-05 03:29:30'),('dedf6ee8bf117e1ee0c133f5ab26dfb57a3d42a5238a9214ac717fc3e5c69995',6,'2026-07-29 14:25:15','2026-07-29 02:25:15','2026-07-29 02:25:15'),('df3713e6d8f77b06fb7bc9ed9e9281398ce562b0c041cc8f13e542da5857c60a',28,'2026-09-13 20:12:53','2026-09-13 08:12:53','2026-09-13 08:12:53'),('e00e2320267df7f56a7e53bd13fca3032d883e9da4ae8f0b3ba4f3116f2210a4',2,'2026-09-01 17:57:39','2026-09-01 05:57:39','2026-09-01 05:57:39'),('e1cc2f312584c6872aa4ee4862bbeebb018b424852deb140061f82f922126a03',1,'2026-09-02 21:06:55','2026-09-02 09:06:55','2026-09-02 09:06:55'),('e2fc14b222924171e0111707f4d34a264c727b8c51fd4ba7f8d6d0e9e24724d1',1,'2026-08-22 20:13:41','2026-08-22 08:13:41','2026-08-22 08:13:41'),('e3a18f46691ab13ef460b591605270a76f7f65a420326002b93c1eb262ea8892',6,'2026-08-22 20:19:12','2026-08-22 08:19:12','2026-08-22 08:19:12'),('e3d0e489b4d352f899b110540ccada2e74e5db4fe67e709422ca90733d356a66',6,'2026-08-22 20:32:10','2026-08-22 08:32:10','2026-08-22 08:32:10'),('e4060891e8061e71711f659613f9f63c9381a03e3149f557980b93911e637a08',1,'2026-08-23 15:24:42','2026-08-23 03:24:42','2026-08-23 03:24:42'),('e4ac809f69beb78dc6af0b13055a888037ee4572a1a488eebc1916461d78dad1',1,'2026-09-17 09:40:42','2026-09-16 21:40:42','2026-09-16 21:40:42'),('e645f05a7ec608e30199278c3a4edddda8f33d3965296e04af5381154e07d73e',6,'2026-08-20 16:32:18','2026-08-20 04:32:18','2026-08-20 04:32:18'),('e74f5b8af7e55d8f506e34f278fd986d208d95c4577af1893c1af0b4c5adfd32',6,'2026-07-27 03:54:41','2026-07-26 15:54:41','2026-07-26 15:54:41'),('e77379850d4c18c542e2daadaa179f0f2e932a73f6ce200a70903bf343904a04',6,'2026-08-24 09:39:02','2026-08-23 21:39:02','2026-08-23 21:39:02'),('e7839a5cbe2916da216c4102fa0838219f4ddfa167bda2e3787c3b4c47d0d605',6,'2026-09-08 20:17:26','2026-09-08 08:17:26','2026-09-08 08:17:26'),('e7a4ede63fadea3aafecfa06aff45f91fda49a581057d4b95584b75a0fe3a813',27,'2026-07-28 17:31:05','2026-07-28 05:31:05','2026-07-28 05:31:05'),('e8a3b8cfe2fd5efed7b58c460b83629b6949d9b24eab6d6b90bd6f3a68cd9268',1,'2026-08-10 21:29:23','2026-08-10 09:29:23','2026-08-10 09:29:23'),('e9788d5c1b8830cadfb6c82ef45ecc1e37ae54ec36a1952f3f2158ae5ff180dd',1,'2026-08-20 08:54:58','2026-08-19 20:54:58','2026-08-19 20:54:58'),('ea31af9733c78fcacd9baeaa1e97a3d4afa00facc2ce8dadc4a56a198eeffc66',1,'2026-09-02 19:05:16','2026-09-02 07:05:16','2026-09-02 07:05:16'),('ea33ab40408d0c3aca4e53ad01deae92c6ad91c1947c40482beb67c09574d253',6,'2026-09-02 15:17:20','2026-09-02 03:17:20','2026-09-02 03:17:20'),('ea77d6194b1390aa8ad8b840f9bfc2726924647d6b40373446eb55ef5841a906',1,'2026-09-05 19:05:08','2026-09-05 07:05:08','2026-09-05 07:05:08'),('eae54c38fbd8212287fb273d693949f7d3db374ea3683adcb6b24d110e9d14f4',1,'2026-09-01 18:27:56','2026-09-01 06:27:56','2026-09-01 06:27:56'),('eb29e651be44cd181c387cba15891439b335a37766a8bca45038b00b086b4801',1,'2026-08-17 19:18:54','2026-08-17 07:18:54','2026-08-17 07:18:54'),('ec0991288d8335622510e1455f4648acf2356c0cc291547b7a723750820e5c67',6,'2026-08-29 22:07:04','2026-08-29 10:07:04','2026-08-29 10:07:04'),('ef3e767a9366d0db56b4a3f252a27896875099e352981cabbaf77dfb4366b915',27,'2026-07-28 22:25:26','2026-07-28 10:25:26','2026-07-28 10:25:26'),('ef9db0d6af2acbc662c1924414e824f6e30242cda4ddda5a4d7a348107b2101f',1,'2026-09-02 20:45:48','2026-09-02 08:45:48','2026-09-02 08:45:48'),('efc9b2130a90e3d2804056f80807dd4ecfa37090983a020751be63e5ff9eb822',28,'2026-09-05 18:13:51','2026-09-05 06:13:51','2026-09-05 06:13:51'),('f023014803f14c99969cf3deea756c5ad2ff210389cc421b14a18446f0ffe241',2,'2026-08-10 20:21:24','2026-08-10 08:21:24','2026-08-10 08:21:24'),('f0baede9991c7d5822e19288d138e543621f043d9b519ce4e93d19a7a078e58b',1,'2026-08-22 20:15:30','2026-08-22 08:15:30','2026-08-22 08:15:30'),('f0fde850fa140fcb0c2ca32346ddacab67fbd7e6c4cab93d7d6ae1c8befc65da',1,'2026-08-22 20:20:21','2026-08-22 08:20:21','2026-08-22 08:20:21'),('f2b244ff7a3f80e06b14421d0c2a955fd194c3ca14c7e1148623534fe100cb72',6,'2026-07-27 15:40:05','2026-07-27 03:40:05','2026-07-27 03:40:05'),('f3e1fa894f0e9df56ea874e74507fe541281a43d5e9cfc70f6ddbb33ec61f70c',6,'2026-07-27 03:43:35','2026-07-26 15:43:35','2026-07-26 15:43:35'),('f3fc1b653b7188a70f033ffb83c11ccb7a5339dcda1bacb76f5a967757d6dfb3',1,'2026-07-27 13:17:47','2026-07-27 01:17:47','2026-07-27 01:17:47'),('f6b77c37fa5469d06d53990366a45a78fac6d45f2d9c03d8b97303977c45ffe3',1,'2026-08-10 21:05:38','2026-08-10 09:05:38','2026-08-10 09:05:38'),('f6d210e8cba38091c8516f1847630be5c8d048826915430153b3b1b358076553',1,'2026-09-01 15:04:18','2026-09-01 03:04:18','2026-09-01 03:04:18'),('f7a4d07f35ece936026995f5cc524d5460e27b1a39ce176d6d251ab1eb387b10',28,'2026-09-01 15:11:10','2026-09-01 03:11:10','2026-09-01 03:11:10'),('f8086ea764b037365cae04cb84d877f6a4daab2fb38407828534cea4588dd789',28,'2026-09-02 17:47:32','2026-09-02 05:47:32','2026-09-02 05:47:32'),('f80fa92f9a5107466f221d356205564cce3542183972112222035e8582abfcf7',6,'2026-07-27 13:05:23','2026-07-27 01:05:23','2026-07-27 01:05:23'),('f8b8ef1e6ee55e46d1dd9566c18cfb1c29ff2951e7b13894bc1c65272cc29e65',2,'2026-08-10 21:04:35','2026-08-10 09:04:35','2026-08-10 09:04:35'),('f9a3148ec5658e33febe1a0f5657ccee4d6d24483ad656f73fb821af5b85c902',1,'2026-08-24 07:18:17','2026-08-23 19:18:17','2026-08-23 19:18:17'),('f9b4cc07e4cc1eea85b5fd16e807fb093fc1a3f7a1e7e98db694e1ed861094ed',27,'2026-07-28 15:57:24','2026-07-28 03:57:24','2026-07-28 03:57:24'),('f9eba2b254385b3b5ed417711b672e3d346d2fc74349a394b105474d46c3d37d',2,'2026-08-24 08:31:31','2026-08-23 20:31:31','2026-08-23 20:31:31'),('fb44822f1994aa26f81aae440382981c47fde8c0427590b5757a7dd51ea05764',6,'2026-08-29 14:36:36','2026-08-29 02:36:36','2026-08-29 02:36:36'),('fc843f9dfe35d1b9f4e0c5bd496d911c1346c5f5e75a973e613199209e0dd40f',1,'2026-09-06 11:01:40','2026-09-05 23:01:40','2026-09-05 23:01:40'),('fe52f4b782428af4a170be15545515c546acbab9346a963e414454e8254360f9',6,'2026-09-07 17:22:28','2026-09-07 05:22:28','2026-09-07 05:22:28'),('ff7e3eb3ed594192ab962f9cff4e9f0930bba23f008a2b9c5437d7cad5b33dda',1,'2026-09-02 20:00:46','2026-09-02 08:00:46','2026-09-02 08:00:46');
/*!40000 ALTER TABLE `scanner_api_token` ENABLE KEYS */;
UNLOCK TABLES;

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
  `actor_id` int(10) unsigned NOT NULL,
  `action` varchar(255) NOT NULL,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `shared_unserviceable_report_versions_report_id_version_unique` (`report_id`,`version`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shared_unserviceable_report_versions`
--

LOCK TABLES `shared_unserviceable_report_versions` WRITE;
/*!40000 ALTER TABLE `shared_unserviceable_report_versions` DISABLE KEYS */;
INSERT INTO `shared_unserviceable_report_versions` VALUES (1,1,1,6,'submit','{\"report_number\":\"SHARED-20260929-NNHVMCFS\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"kotloi\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"submitted\",\"version\":1}','2026-09-28 18:45:01'),(2,2,1,6,'save','{\"report_number\":\"SHARED-20260929-XWWDDRNP\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Sample\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"draft\",\"version\":1}','2026-09-28 18:46:07'),(3,3,1,6,'submit','{\"report_number\":\"SHARED-20260929-QZNIVVFM\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":60,\"property_number\":\"SMP-ASSET-O04-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Harpooner.\",\"date_acquired\":\"2026-02-21\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":12,\"clerk_condition_id\":5,\"remarks\":\"guba\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0},{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"submitted\",\"version\":1}','2026-09-28 18:52:51'),(4,3,2,1,'accept','{\"report_number\":\"SHARED-20260929-QZNIVVFM\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":60,\"property_number\":\"SMP-ASSET-O04-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Harpooner.\",\"date_acquired\":\"2026-02-21\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":12,\"clerk_condition_id\":5,\"remarks\":\"guba\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":15},{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":16}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspection\",\"version\":2,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:02:08+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:02:08'),(5,3,3,28,'inspection_completed','{\"report_number\":\"SHARED-20260929-QZNIVVFM\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":60,\"property_number\":\"SMP-ASSET-O04-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Harpooner.\",\"date_acquired\":\"2026-02-21\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":12,\"clerk_condition_id\":5,\"remarks\":\"guba\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":15,\"inspection_findings\":\"for disposal\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"},{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":16}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspection\",\"version\":3,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:02:08+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:05:19'),(6,3,4,28,'inspection_completed','{\"report_number\":\"SHARED-20260929-QZNIVVFM\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\"},\"rows\":[{\"asset_id\":60,\"property_number\":\"SMP-ASSET-O04-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Harpooner.\",\"date_acquired\":\"2026-02-21\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":12,\"clerk_condition_id\":5,\"remarks\":\"guba\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":15,\"inspection_findings\":\"for disposal\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"},{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":16,\"inspection_findings\":\"for disposal\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspected\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:02:08+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:06:07'),(7,4,1,6,'submit','{\"report_number\":\"SHARED-20260929-IGLBI06S\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":95,\"property_number\":\"BISU-2026-14\",\"description\":\"Andrew\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"65000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":15,\"clerk_condition_id\":5,\"remarks\":\"\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"ppe\",\"depreciation\":65000,\"impairment\":null,\"carrying_amount\":null}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"submitted\",\"version\":1}','2026-09-28 19:22:13'),(8,4,2,1,'accept','{\"report_number\":\"SHARED-20260929-IGLBI06S\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":95,\"property_number\":\"BISU-2026-14\",\"description\":\"Andrew\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"65000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":15,\"clerk_condition_id\":5,\"remarks\":\"\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"ppe\",\"depreciation\":65000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":17}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspection\",\"version\":2,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:23:37+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:23:37'),(9,4,3,28,'inspection_completed','{\"report_number\":\"SHARED-20260929-IGLBI06S\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\"},\"rows\":[{\"asset_id\":95,\"property_number\":\"BISU-2026-14\",\"description\":\"Andrew\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"65000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":15,\"clerk_condition_id\":5,\"remarks\":\"\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"ppe\",\"depreciation\":65000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":17,\"inspection_findings\":\"unservicesable\",\"unserviceable_reason\":\"not functionable\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspected\",\"version\":3,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:23:37+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:24:53'),(10,4,4,1,'finalize','{\"report_number\":\"SHARED-20260929-IGLBI06S\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":95,\"property_number\":\"BISU-2026-14\",\"description\":\"Andrew\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"65000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":15,\"clerk_condition_id\":5,\"remarks\":\"\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"ppe\",\"depreciation\":65000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":17,\"inspection_findings\":\"unservicesable\",\"unserviceable_reason\":\"not functionable\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:23:37+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:26:21'),(11,5,1,6,'submit','{\"report_number\":\"SHARED-20260929-TEDPAA3T\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":96,\"property_number\":\"BISU-2026-15\",\"description\":\"Andrew E\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":14,\"clerk_condition_id\":5,\"remarks\":\"sample\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":1,\"physical_verification_id\":1,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"submitted\",\"version\":1}','2026-09-28 19:43:18'),(12,5,2,1,'accept','{\"report_number\":\"SHARED-20260929-TEDPAA3T\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":96,\"property_number\":\"BISU-2026-15\",\"description\":\"Andrew E\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":14,\"clerk_condition_id\":5,\"remarks\":\"sample\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":1,\"physical_verification_id\":1,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":18}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspection\",\"version\":2,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:44:17+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:44:17'),(13,5,3,28,'inspection_completed','{\"report_number\":\"SHARED-20260929-TEDPAA3T\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\"},\"rows\":[{\"asset_id\":96,\"property_number\":\"BISU-2026-15\",\"description\":\"Andrew E\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":14,\"clerk_condition_id\":5,\"remarks\":\"sample\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":1,\"physical_verification_id\":1,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":18,\"inspection_findings\":\"guba\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspected\",\"version\":3,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:44:17+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:45:08'),(14,5,4,1,'finalize','{\"report_number\":\"SHARED-20260929-TEDPAA3T\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":96,\"property_number\":\"BISU-2026-15\",\"description\":\"Andrew E\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":14,\"clerk_condition_id\":5,\"remarks\":\"sample\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":1,\"physical_verification_id\":1,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":18,\"inspection_findings\":\"guba\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:44:17+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:45:51'),(15,6,1,6,'submit','{\"report_number\":\"SHARED-20260929-MMSKF5IC\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":97,\"property_number\":\"BISU-2026-16\",\"description\":\"brylle\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":17,\"clerk_condition_id\":5,\"remarks\":\"\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":5,\"physical_verification_id\":null,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"submitted\",\"version\":1}','2026-09-28 19:50:52'),(16,6,2,1,'accept','{\"report_number\":\"SHARED-20260929-MMSKF5IC\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":97,\"property_number\":\"BISU-2026-16\",\"description\":\"brylle\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":17,\"clerk_condition_id\":5,\"remarks\":\"\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":5,\"physical_verification_id\":null,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":19}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspection\",\"version\":2,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:51:38+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:51:38'),(17,6,3,28,'inspection_completed','{\"report_number\":\"SHARED-20260929-MMSKF5IC\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\"},\"rows\":[{\"asset_id\":97,\"property_number\":\"BISU-2026-16\",\"description\":\"brylle\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":17,\"clerk_condition_id\":5,\"remarks\":\"\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":5,\"physical_verification_id\":null,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":19,\"inspection_findings\":\"sample\",\"unserviceable_reason\":\"sample\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspected\",\"version\":3,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:51:38+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:52:19'),(18,6,4,1,'finalize','{\"report_number\":\"SHARED-20260929-MMSKF5IC\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":97,\"property_number\":\"BISU-2026-16\",\"description\":\"brylle\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":17,\"clerk_condition_id\":5,\"remarks\":\"\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":5,\"physical_verification_id\":null,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":19,\"inspection_findings\":\"sample\",\"unserviceable_reason\":\"sample\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:51:38+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:52:56');
/*!40000 ALTER TABLE `shared_unserviceable_report_versions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shared_unserviceable_reports`
--

DROP TABLE IF EXISTS `shared_unserviceable_reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `shared_unserviceable_reports` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_number` varchar(255) NOT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `status` varchar(255) NOT NULL DEFAULT 'draft',
  `version` int(10) unsigned NOT NULL DEFAULT 1,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `shared_unserviceable_reports_report_number_unique` (`report_number`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shared_unserviceable_reports`
--

LOCK TABLES `shared_unserviceable_reports` WRITE;
/*!40000 ALTER TABLE `shared_unserviceable_reports` DISABLE KEYS */;
INSERT INTO `shared_unserviceable_reports` VALUES (1,'SHARED-20260929-NNHVMCFS',6,'submitted',1,'{\"report_number\":\"SHARED-20260929-NNHVMCFS\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"kotloi\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"submitted\",\"version\":1}','2026-09-28 18:45:01','2026-09-28 18:45:01'),(2,'SHARED-20260929-XWWDDRNP',6,'draft',1,'{\"report_number\":\"SHARED-20260929-XWWDDRNP\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Sample\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\"},\"rows\":[{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"draft\",\"version\":1}','2026-09-28 18:46:07','2026-09-28 18:46:07'),(3,'SHARED-20260929-QZNIVVFM',6,'inspected',4,'{\"report_number\":\"SHARED-20260929-QZNIVVFM\",\"form_type\":\"semi\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\"},\"rows\":[{\"asset_id\":60,\"property_number\":\"SMP-ASSET-O04-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Harpooner.\",\"date_acquired\":\"2026-02-21\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":12,\"clerk_condition_id\":5,\"remarks\":\"guba\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":15,\"inspection_findings\":\"for disposal\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"},{\"asset_id\":55,\"property_number\":\"SMP-ASSET-O02-5\",\"description\":\"Shared office printer for forms, reports, and official communications. Assigned to Guidance.\",\"date_acquired\":\"2026-03-13\",\"asset_value\":\"18500.00\",\"fund_source\":\"GF\",\"article_name\":\"Printer\",\"source_id\":11,\"clerk_condition_id\":5,\"remarks\":\"unserviceable\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"semi\",\"depreciation\":null,\"impairment\":18500,\"carrying_amount\":0,\"inspection_assignment_id\":16,\"inspection_findings\":\"for disposal\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"inspected\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:02:08+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 18:52:51','2026-09-28 19:06:07'),(4,'SHARED-20260929-IGLBI06S',6,'finalized',4,'{\"report_number\":\"SHARED-20260929-IGLBI06S\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":95,\"property_number\":\"BISU-2026-14\",\"description\":\"Andrew\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"65000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":15,\"clerk_condition_id\":5,\"remarks\":\"\",\"source_type\":\"inventory_count\",\"quantity\":1,\"form_type\":\"ppe\",\"depreciation\":65000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":17,\"inspection_findings\":\"unservicesable\",\"unserviceable_reason\":\"not functionable\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:23:37+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:22:13','2026-09-28 19:26:21'),(5,'SHARED-20260929-TEDPAA3T',6,'finalized',4,'{\"report_number\":\"SHARED-20260929-TEDPAA3T\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":96,\"property_number\":\"BISU-2026-15\",\"description\":\"Andrew E\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":14,\"clerk_condition_id\":5,\"remarks\":\"sample\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":1,\"physical_verification_id\":1,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":18,\"inspection_findings\":\"guba\",\"unserviceable_reason\":\"not functioning\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:44:17+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:43:18','2026-09-28 19:45:51'),(6,'SHARED-20260929-MMSKF5IC',6,'finalized',4,'{\"report_number\":\"SHARED-20260929-MMSKF5IC\",\"form_type\":\"ppe\",\"as_at\":\"2026-09-29\",\"fields\":{\"entity\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"fund_cluster\":\"GF\",\"accountable_officer\":\"Carla Inventory\",\"designation\":\"sample\",\"station\":\"BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1\",\"inspector\":\"Inspi Kotloi\",\"approved_by\":\"sample\",\"approver_designation\":\"sample\",\"witness\":\"sample\"},\"rows\":[{\"asset_id\":97,\"property_number\":\"BISU-2026-16\",\"description\":\"brylle\",\"date_acquired\":\"2026-09-29\",\"asset_value\":\"55000.00\",\"fund_source\":\"GF\",\"article_name\":\"Laptop\",\"source_id\":17,\"clerk_condition_id\":5,\"remarks\":\"\",\"inventory_count_session_id\":7,\"source_type\":\"inventory_count\",\"quantity\":1,\"scan_condition_id\":5,\"physical_verification_id\":null,\"form_type\":\"ppe\",\"depreciation\":55000,\"impairment\":null,\"carrying_amount\":null,\"inspection_assignment_id\":19,\"inspection_findings\":\"sample\",\"unserviceable_reason\":\"sample\",\"inspector_condition_id\":5,\"inspected_by\":28,\"inspection_date\":\"2026-09-29\",\"appraised_value\":null,\"recommended_action\":\"For disposal review\"}],\"stage\":\"candidate\",\"inventory_sessions\":[{\"id\":7,\"name\":\"Inventory 2026\"}],\"status\":\"finalized\",\"version\":4,\"acceptance\":{\"accepted_by\":1,\"accepted_at\":\"2026-09-29T03:51:38+00:00\",\"inspector_id\":28,\"inspector_name\":\"Inspi Kotloi\",\"scheduled_date\":\"2026-09-29\",\"instructions\":\"inspect\"}}','2026-09-28 19:50:52','2026-09-28 19:52:56');
/*!40000 ALTER TABLE `shared_unserviceable_reports` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `status`
--

LOCK TABLES `status` WRITE;
/*!40000 ALTER TABLE `status` DISABLE KEYS */;
INSERT INTO `status` VALUES (1,'In Stock','Item is in the Supply Office and available for issuance.'),(2,'Issued','Item is currently assigned to an End User (Faculty/Staff).'),(3,'Under Inspection','Item was returned by End User and is awaiting inspection.'),(4,'Maintenance','Item is damaged or currently under repair.'),(5,'Condemned','Item is beyond repair and ready for disposal.'),(6,'Lost','Item cannot be located or was reported lost.'),(7,'Disposed','Item has been permanently removed via auction, destruction, or donation.'),(8,'Pending','Request has been submitted but not yet approved by Supply Officer.'),(9,'Approved','Request is approved; item is ready for pickup.'),(11,'Rejected','Request was denied by the Supply Officer.'),(12,'Cancelled','Request was cancelled by the End User.'),(13,'Ongoing','The physical count is currently happening.'),(14,'Completed','The physical count is finished and reports are generated.'),(15,'Discrepancy Found','Count finished but numbers do not match records.'),(16,'Active','User can log in and access the system.'),(17,'Disabled','User account is locked. Cannot log in (e.g. Resigned/Suspended).'),(18,'Match','Physical count result matches system records.'),(19,'Mismatch','Physical count result does not match system records.'),(20,'Missing','Item was not found during physical count.'),(21,'Unverified','Item has not yet been physically verified.');
/*!40000 ALTER TABLE `status` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `supplier`
--

LOCK TABLES `supplier` WRITE;
/*!40000 ALTER TABLE `supplier` DISABLE KEYS */;
INSERT INTO `supplier` VALUES (1,'Billones Store','Bato, Guindulman, Bohol','09090909099'),(2,'Kotloi Store','Mabini Bohol','6451652'),(3,'Rams','dafwfwq','256165168'),(4,'ROGER E. AMOLATO','BACONG, ANDA, BOHOL','09085087234');
/*!40000 ALTER TABLE `supplier` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `system_settings`
--

LOCK TABLES `system_settings` WRITE;
/*!40000 ALTER TABLE `system_settings` DISABLE KEYS */;
INSERT INTO `system_settings` VALUES ('aging_threshold_percent','70','2026-02-25 05:05:57'),('allow_multiple_scans','0','2026-02-25 05:05:57'),('allow_reopen_completed_session','0','2026-02-25 05:05:57'),('auto_close_session_days','30','2026-02-25 05:05:57'),('campus_name','BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS1','2026-02-25 05:06:14'),('contact_email','admin@bisu.local','2026-02-25 05:05:57'),('critical_risk_threshold_percent','90','2026-02-25 05:05:57'),('default_useful_life_years','5','2026-02-25 05:05:57'),('enable_2fa','0','2026-02-25 05:05:57'),('enable_email_notifications','0','2026-02-25 05:05:57'),('enable_in_app_notifications','1','2026-02-25 05:05:57'),('enable_predictive_alerts','1','2026-02-25 05:05:57'),('force_password_change_days','90','2026-02-25 05:05:57'),('logo_url','/logo.png','2026-02-25 05:05:57'),('maximum_login_attempts','5','2026-02-25 05:05:57'),('minimum_password_length','8','2026-02-25 05:05:57'),('notify_asset_critical','1','2026-02-25 05:05:57'),('notify_count_session_completed','1','2026-02-25 05:05:57'),('notify_issuance_submitted','1','2026-02-25 05:05:57'),('physical_count_frequency','Annual','2026-02-25 05:05:57'),('session_timeout_minutes','30','2026-02-25 05:05:57'),('system_name','Physical Count of Property & Equipment Inventory Management System','2026-02-25 05:05:57'),('version_number','1.0.0','2026-02-25 05:05:57');
/*!40000 ALTER TABLE `system_settings` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `transaction_type`
--

LOCK TABLES `transaction_type` WRITE;
/*!40000 ALTER TABLE `transaction_type` DISABLE KEYS */;
INSERT INTO `transaction_type` VALUES (1,'Issuance','Releasing item to end user'),(2,'Return','Receiving item from end user'),(3,'Disposal','Removing item from inventory'),(4,'Transfer','Moving item between users');
/*!40000 ALTER TABLE `transaction_type` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `unit_of_measure`
--

LOCK TABLES `unit_of_measure` WRITE;
/*!40000 ALTER TABLE `unit_of_measure` DISABLE KEYS */;
INSERT INTO `unit_of_measure` VALUES (7,'pair'),(3,'piece'),(2,'set'),(1,'unit');
/*!40000 ALTER TABLE `unit_of_measure` ENABLE KEYS */;
UNLOCK TABLES;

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
  `created_by` bigint(20) unsigned NOT NULL,
  `snapshot` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`snapshot`)),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `unserviceable_reports_report_number_unique` (`report_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `unserviceable_reports`
--

LOCK TABLES `unserviceable_reports` WRITE;
/*!40000 ALTER TABLE `unserviceable_reports` DISABLE KEYS */;
/*!40000 ALTER TABLE `unserviceable_reports` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `user`
--

LOCK TABLES `user` WRITE;
/*!40000 ALTER TABLE `user` DISABLE KEYS */;
INSERT INTO `user` VALUES (1,'juan_custodian','$2y$12$RctfDr2MK7ByqETjOwk./.7r8fP2Q1oXBwBRFATkal1.11upxc792','Juan',NULL,'Dela Cruz',NULL,NULL,NULL,NULL,2,16,NULL,NULL,'1783049260_OIP.webp'),(2,'maria_clara','$2y$12$PG9jfH2xTDu6uXFobz2Vl.RMpACAhOgNkrEyes12ZmqHFET2Rl2XG','Maria','','Clara','',NULL,NULL,NULL,3,16,NULL,NULL,'1771996592_360_F_208991906_Co8SrBh4rBjWcjfsYvO94hG0p7ehPqwR.jpg'),(3,'jose_rizal','password123','Jose',NULL,'Rizal',NULL,NULL,NULL,NULL,3,16,NULL,NULL,'default_profile.png'),(4,'admin','$2y$12$tOq4GCREP.b0HZIcabz7SOT25ML14fVECrLXhECTJLSGByetGnKnG','System','','Administrator','System Administrator',NULL,'09090909099','admin@bisu.local',1,16,NULL,NULL,'default_profile.png'),(5,'roger.amolato','password123','Amolato','Escobido','Amolato','Instructor I',NULL,'09085087234','roger.amolato@bisu.edu.ph',3,16,1,NULL,'default_profile.png'),(6,'clerk_inventory','$2y$12$GYKxbEUkDWpT.f2zjzyMfONQHT97gBn8lZKf/GeSIsCEZojDpaABq','Carla','','Inventory','Clerk Inventory',NULL,NULL,'clerk.inventory@bisu.local',4,16,NULL,NULL,'default_profile.png'),(7,'inspector_one','$2y$12$u2QzW9qOs5yiqxIXhuN2Suw4jCTnh3v4XK6xX9uRM7aznj6nSxBai','Ivan','','Inspector','Property Custodian',NULL,NULL,'inspector.one@bisu.local',2,16,NULL,NULL,'default_profile.png'),(10,'sample_enduser01','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Angela','R.','Santos','Administrative Aide I',NULL,'09170000001','sample.enduser01@bisu.local',3,16,1,NULL,'default_profile.png'),(11,'sample_enduser02','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Brian','L.','Mendoza','Administrative Assistant II',NULL,'09170000002','sample.enduser02@bisu.local',3,16,2,NULL,'default_profile.png'),(12,'sample_enduser03','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Carla','T.','Fernandez','Office Clerk',NULL,'09170000003','sample.enduser03@bisu.local',3,16,3,NULL,'default_profile.png'),(13,'sample_enduser04','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Daniel','P.','Reyes','Program Staff',NULL,'09170000004','sample.enduser04@bisu.local',3,16,4,NULL,'default_profile.png'),(14,'sample_enduser05','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Elaine','M.','Garcia','Records Aide',NULL,'09170000005','sample.enduser05@bisu.local',3,16,5,NULL,'default_profile.png'),(15,'sample_enduser06','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Francis','D.','Navarro','Faculty Support Staff',NULL,'09170000006','sample.enduser06@bisu.local',3,16,6,NULL,'default_profile.png'),(16,'sample_enduser07','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Grace','A.','Torres','Administrative Assistant I',NULL,'09170000007','sample.enduser07@bisu.local',3,16,7,NULL,'default_profile.png'),(17,'sample_enduser08','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Harold','S.','Lopez','Student Services Staff',NULL,'09170000008','sample.enduser08@bisu.local',3,16,8,NULL,'default_profile.png'),(18,'sample_enduser09','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Ivy','C.','Martinez','Laboratory Custodian',NULL,'09170000009','sample.enduser09@bisu.local',3,16,9,1,'default_profile.png'),(19,'sample_enduser10','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','James','V.','Aquino','College Office Staff',NULL,'09170000010','sample.enduser10@bisu.local',3,16,10,3,'default_profile.png'),(20,'sample_enduser11','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Karen','B.','Dela Cruz','Administrative Assistant III',NULL,'09170000011','sample.enduser11@bisu.local',3,16,11,4,'default_profile.png'),(21,'sample_enduser12','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Leo','N.','Ramos','Guidance Staff',NULL,'09170000012','sample.enduser12@bisu.local',3,16,12,2,'default_profile.png'),(22,'sample_enduser13','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Mia','E.','Villanueva','Scholarship Staff',NULL,'09170000013','sample.enduser13@bisu.local',3,16,1,NULL,'default_profile.png'),(23,'sample_enduser14','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Noel','J.','Perez','Office Aide',NULL,'09170000014','sample.enduser14@bisu.local',3,16,2,NULL,'default_profile.png'),(24,'sample_enduser15','$2y$12$.H5s.d08/jSrrEbqP7OnzecfqfI4xhPbef7zhUXE67jM7iyLsFhrK','Olivia','F.','Castro','Administrative Officer I',NULL,'09170000015','sample.enduser15@bisu.local',3,16,3,NULL,'default_profile.png'),(25,'tech_legacy_1','$2y$12$dTxqwvdjie0ao1BBkkId0ui7Lh/DWxioyvPaLgs5EUyWO1V.lhmjC','ramwell','','CutiePie','Technician','non_it','15613215','',6,16,NULL,NULL,NULL),(26,'tech_legacy_2','$2y$12$ZIZocXBZfk.ih84LYSHy3eXIt568T2xi57yovreqyxL5W7lw2m9YW','kotloi','','Gwapo','Technician','it','45652165','',6,16,NULL,NULL,NULL),(27,'tech_legacy_3','$2y$12$knMC1KdSzFNAFu81OPKAPO2NBWPVkQ08ylqdb/ke20f8NkAlWavQa','cheche','','sdadw','Technician','it','415132189','',6,16,NULL,NULL,NULL),(28,'Inspector','$2y$12$s3SUmJ8r2HB9cHC8i/FtA.ndoCqBwvA0LMhP5b4mUafi2HNCCHObq','Inspi','osda','Kotloi','Inspector',NULL,'516165065','Inspector@sample.com',7,16,NULL,NULL,'default_profile.png'),(29,'headtech','$2y$12$iuyurer1Kf4B.ouHqutRRuR.8JWw4FSqEgzMWlkitHGPT7UUzboUO','Sir Loy','K','Kotloi','Head Technician','it','64551685513','Loy@bisu.local',8,16,NULL,NULL,'default_profile.png');
/*!40000 ALTER TABLE `user` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `user_feature_permission`
--

LOCK TABLES `user_feature_permission` WRITE;
/*!40000 ALTER TABLE `user_feature_permission` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_feature_permission` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `user_type`
--

LOCK TABLES `user_type` WRITE;
/*!40000 ALTER TABLE `user_type` DISABLE KEYS */;
INSERT INTO `user_type` VALUES (1,'Admin'),(2,'Property Custodian'),(3,'End User'),(4,'Clerk Inventory'),(6,'Technician'),(7,'Inspector'),(8,'Head Technician - IT'),(9,'Head Technician - Non-IT');
/*!40000 ALTER TABLE `user_type` ENABLE KEYS */;
UNLOCK TABLES;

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
-- Dumping data for table `user_type_feature_permission`
--

LOCK TABLES `user_type_feature_permission` WRITE;
/*!40000 ALTER TABLE `user_type_feature_permission` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_type_feature_permission` ENABLE KEYS */;
UNLOCK TABLES;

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

-- Dump completed on 2026-09-29 13:30:20
