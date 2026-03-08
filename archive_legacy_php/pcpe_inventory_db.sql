-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Feb 22, 2026 at 02:14 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `pcpe_inventory_db`
--

-- --------------------------------------------------------

--
-- Table structure for table `asset`
--

CREATE TABLE `asset` (
  `asset_id` int(11) NOT NULL,
  `property_number` varchar(100) NOT NULL,
  `asset_name` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `date_acquired` date DEFAULT NULL,
  `unit` varchar(50) DEFAULT NULL,
  `unit_value` decimal(15,2) DEFAULT NULL,
  `actual_useful_life` int(11) DEFAULT NULL,
  `residual_value` decimal(15,2) DEFAULT NULL,
  `qr_code_string` varchar(255) DEFAULT NULL,
  `po_number` varchar(100) DEFAULT NULL,
  `invoice_number` varchar(100) DEFAULT NULL,
  `last_verified_date` date DEFAULT NULL,
  `location_id` int(11) DEFAULT NULL,
  `status_id` int(11) DEFAULT NULL,
  `office_id` int(11) DEFAULT NULL,
  `asset_classification_id` int(11) DEFAULT NULL,
  `supplier_id` int(11) DEFAULT NULL,
  `condition_rate_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `asset`
--

INSERT INTO `asset` (`asset_id`, `property_number`, `asset_name`, `description`, `date_acquired`, `unit`, `unit_value`, `actual_useful_life`, `residual_value`, `qr_code_string`, `po_number`, `invoice_number`, `last_verified_date`, `location_id`, `status_id`, `office_id`, `asset_classification_id`, `supplier_id`, `condition_rate_id`) VALUES
(1, 'BISU-2026-1', 'Dell', 'black, 16GB RAM, 2T SSD', '2026-02-10', NULL, 89000.00, NULL, NULL, 'BISU-BISU-2026-1', NULL, NULL, NULL, NULL, 2, 1, 2, 1, 1),
(3, 'BISU-2026-2', 'Tubigan', 'para sa mga giuhaw', '2026-02-22', NULL, 25000.00, NULL, NULL, 'BISU-BISU-2026-2', NULL, NULL, NULL, NULL, 1, NULL, 4, 1, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `asset_classification`
--

CREATE TABLE `asset_classification` (
  `asset_classification_id` int(11) NOT NULL,
  `category_id` int(11) NOT NULL,
  `classification_name` varchar(100) DEFAULT NULL,
  `standard_useful_life` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `asset_classification`
--

INSERT INTO `asset_classification` (`asset_classification_id`, `category_id`, `classification_name`, `standard_useful_life`) VALUES
(1, 8, 'Desktop Computer', 5),
(2, 8, 'Laptop', 5),
(3, 10, 'Air Conditioning Unit', 10),
(4, 10, 'Water Dispenser', 5),
(5, 11, 'Service Vehicle (Van)', 7),
(6, 9, 'Office Table / Desk', 10);

-- --------------------------------------------------------

--
-- Table structure for table `asset_condition_logs`
--

CREATE TABLE `asset_condition_logs` (
  `condition_log_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `condition_rate_id` int(11) NOT NULL,
  `remarks` text DEFAULT NULL,
  `image_proof` varchar(255) DEFAULT NULL,
  `date_updated` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `asset_prediction`
--

CREATE TABLE `asset_prediction` (
  `prediction_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `predicted_maintenance_cost` decimal(10,2) DEFAULT NULL,
  `predicted_replacement_year` year(4) DEFAULT NULL,
  `prediction_confidence` float DEFAULT NULL,
  `generated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `asset_transfer_logs`
--

CREATE TABLE `asset_transfer_logs` (
  `asset_transfer_logs_id` int(11) NOT NULL,
  `transfer_date` datetime DEFAULT current_timestamp(),
  `remarks` text DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `transfer_from` int(11) DEFAULT NULL,
  `transfer_to` int(11) DEFAULT NULL,
  `approved_by` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `audit_trail`
--

CREATE TABLE `audit_trail` (
  `audit_trail_id` int(11) NOT NULL,
  `action` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT current_timestamp(),
  `user_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `audit_trail`
--

INSERT INTO `audit_trail` (`audit_trail_id`, `action`, `timestamp`, `user_id`) VALUES
(1, 'Added new asset: BISU-2026-1', '2026-02-10 19:53:07', 1),
(2, 'Added new asset: BISU-2026-2', '2026-02-10 20:18:55', 1),
(3, 'Added new asset: BISU-2026-3', '2026-02-11 08:17:52', 1);

-- --------------------------------------------------------

--
-- Table structure for table `category`
--

CREATE TABLE `category` (
  `category_id` int(11) NOT NULL,
  `category_name` varchar(100) DEFAULT NULL,
  `category_code` varchar(50) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `category`
--

INSERT INTO `category` (`category_id`, `category_name`, `category_code`) VALUES
(8, 'ICT Equipment', 'ICTE'),
(9, 'Office Furniture and Fixtures', 'OFFI'),
(10, 'Machinery and Equipment', 'MACH'),
(11, 'Transportation Equipment', 'TRAN');

-- --------------------------------------------------------

--
-- Table structure for table `condition_rate`
--

CREATE TABLE `condition_rate` (
  `condition_rate_id` int(11) NOT NULL,
  `condition_label` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `condition_rate`
--

INSERT INTO `condition_rate` (`condition_rate_id`, `condition_label`, `description`) VALUES
(1, 'New', NULL),
(2, 'Good', NULL),
(3, 'Fair', NULL),
(4, 'Aging', NULL),
(5, 'Needs Replacement', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `department`
--

CREATE TABLE `department` (
  `department_id` int(11) NOT NULL,
  `department_name` varchar(100) NOT NULL,
  `department_head` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `department`
--

INSERT INTO `department` (`department_id`, `department_name`, `department_head`) VALUES
(1, 'College of Sciences', NULL);

-- --------------------------------------------------------

--
-- Table structure for table `disposal`
--

CREATE TABLE `disposal` (
  `disposal_id` int(11) NOT NULL,
  `date_disposed` date DEFAULT NULL,
  `iirup_number` varchar(100) DEFAULT NULL,
  `appraised_value` decimal(15,2) DEFAULT NULL,
  `or_number` varchar(100) DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `disposal_type_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `disposal_type`
--

CREATE TABLE `disposal_type` (
  `disposal_type_id` int(11) NOT NULL,
  `mode_of_disposal` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `inventory_count`
--

CREATE TABLE `inventory_count` (
  `inventory_count_id` int(11) NOT NULL,
  `inventory_count_session_id` int(11) NOT NULL,
  `asset_id` int(11) NOT NULL,
  `scanned_location_id` int(11) DEFAULT NULL,
  `observed_condition_rate_id` int(11) DEFAULT NULL,
  `scan_datetime` datetime DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `scanned_by_user_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `inventory_count_session`
--

CREATE TABLE `inventory_count_session` (
  `inventory_count_session_id` int(11) NOT NULL,
  `inventory_year` year(4) DEFAULT NULL,
  `start_date` datetime DEFAULT NULL,
  `end_date` datetime DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `status_id` int(11) DEFAULT NULL,
  `started_by_user_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `issuance`
--

CREATE TABLE `issuance` (
  `issuance_id` int(11) NOT NULL,
  `reference_par_number` varchar(100) DEFAULT NULL,
  `condition_at_issuance` varchar(100) DEFAULT NULL,
  `date_returned` date DEFAULT NULL,
  `transaction_type` varchar(50) DEFAULT NULL,
  `user_id` int(11) DEFAULT NULL,
  `transaction_type_id` int(11) DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL,
  `issuance_date` datetime DEFAULT current_timestamp(),
  `status_id` int(11) NOT NULL DEFAULT 4
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `issuance`
--

INSERT INTO `issuance` (`issuance_id`, `reference_par_number`, `condition_at_issuance`, `date_returned`, `transaction_type`, `user_id`, `transaction_type_id`, `asset_id`, `issuance_date`, `status_id`) VALUES
(1, NULL, NULL, NULL, 'Issuance', 2, NULL, 1, '2026-02-11 13:19:40', 2);

-- --------------------------------------------------------

--
-- Table structure for table `location`
--

CREATE TABLE `location` (
  `location_id` int(11) NOT NULL,
  `room_name` varchar(100) DEFAULT NULL,
  `building` varchar(100) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `maintenance_logs`
--

CREATE TABLE `maintenance_logs` (
  `maintenance_logs_id` int(11) NOT NULL,
  `repair_date` date DEFAULT NULL,
  `issue_description` text DEFAULT NULL,
  `action_taken` text DEFAULT NULL,
  `cost_of_repair` decimal(15,2) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `asset_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `notification`
--

CREATE TABLE `notification` (
  `notification_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `title` varchar(100) NOT NULL,
  `message` text NOT NULL,
  `is_read` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `office`
--

CREATE TABLE `office` (
  `office_id` int(11) NOT NULL,
  `office_name` varchar(100) NOT NULL,
  `head_of_office` int(11) DEFAULT NULL,
  `department_id` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `office`
--

INSERT INTO `office` (`office_id`, `office_name`, `head_of_office`, `department_id`) VALUES
(1, 'Registrar Office', NULL, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `status`
--

CREATE TABLE `status` (
  `status_id` int(11) NOT NULL,
  `status_type_id` int(11) DEFAULT NULL,
  `status_label` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `status`
--

INSERT INTO `status` (`status_id`, `status_type_id`, `status_label`, `description`) VALUES
(1, 1, 'In Stock', 'Item is in the Supply Office and available for issuance.'),
(2, 1, 'Issued', 'Item is currently assigned to an End User (Faculty/Staff).'),
(3, 1, 'Under Inspection', 'Item was returned by End User and is awaiting inspection.'),
(4, 1, 'Maintenance', 'Item is damaged or currently under repair.'),
(5, 1, 'Condemned', 'Item is beyond repair and ready for disposal.'),
(6, 1, 'Lost', 'Item cannot be located or was reported lost.'),
(7, 1, 'Disposed', 'Item has been permanently removed via auction, destruction, or donation.'),
(8, 2, 'Pending', 'Request has been submitted but not yet approved by Supply Officer.'),
(9, 2, 'Approved', 'Request is approved; item is ready for pickup.'),
(11, 2, 'Rejected', 'Request was denied by the Supply Officer.'),
(12, 2, 'Cancelled', 'Request was cancelled by the End User.'),
(13, 3, 'Ongoing', 'The physical count is currently happening.'),
(14, 3, 'Completed', 'The physical count is finished and reports are generated.'),
(15, 3, 'Discrepancy Found', 'Count finished but numbers do not match records.'),
(16, 4, 'Active', 'User can log in and access the system.'),
(17, 4, 'Disabled', 'User account is locked. Cannot log in (e.g. Resigned/Suspended).'),
(18, 5, 'Match', 'Physical count result matches system records.'),
(19, 5, 'Mismatch', 'Physical count result does not match system records.'),
(20, 5, 'Missing', 'Item was not found during physical count.'),
(21, 5, 'Unverified', 'Item has not yet been physically verified.');

-- --------------------------------------------------------

--
-- Table structure for table `status_type`
--

CREATE TABLE `status_type` (
  `status_type_id` int(11) NOT NULL,
  `type_name` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `status_type`
--

INSERT INTO `status_type` (`status_type_id`, `type_name`, `description`) VALUES
(1, 'Asset Status', 'Describes the physical condition or location of the equipment (e.g. Working, Lost).'),
(2, 'Issuance Status', 'Describes the progress of a borrowing request (e.g. Pending, Approved).'),
(3, 'Inventory Count Status', 'Describes the state of an audit process (e.g. Ongoing, Completed).'),
(4, 'User Status', 'Describes if a user account is active or disabled.'),
(5, 'Inventory Count Result', 'Describes the result of item-level physical verification during inventory count.');

-- --------------------------------------------------------

--
-- Table structure for table `supplier`
--

CREATE TABLE `supplier` (
  `supplier_id` int(11) NOT NULL,
  `supplier_name` varchar(255) NOT NULL,
  `address` text DEFAULT NULL,
  `contact_number` varchar(50) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `supplier`
--

INSERT INTO `supplier` (`supplier_id`, `supplier_name`, `address`, `contact_number`) VALUES
(1, 'Billones Store', 'Bato, Guindulman, Bohol', '09090909099');

-- --------------------------------------------------------

--
-- Table structure for table `transaction_type`
--

CREATE TABLE `transaction_type` (
  `transaction_type_id` int(11) NOT NULL,
  `type_name` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `transaction_type`
--

INSERT INTO `transaction_type` (`transaction_type_id`, `type_name`, `description`) VALUES
(1, 'Issuance', 'Releasing item to end user'),
(2, 'Return', 'Receiving item from end user'),
(3, 'Disposal', 'Removing item from inventory'),
(4, 'Transfer', 'Moving item between users');

-- --------------------------------------------------------

--
-- Table structure for table `user`
--

CREATE TABLE `user` (
  `user_id` int(11) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `middle_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `position` varchar(100) DEFAULT NULL,
  `contact_number` varchar(20) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `user_type_id` int(11) DEFAULT NULL,
  `status_id` int(11) DEFAULT 11,
  `office_id` int(11) DEFAULT NULL,
  `department_id` int(11) DEFAULT NULL,
  `profile_image` varchar(255) DEFAULT 'default_profile.png'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `user`
--

INSERT INTO `user` (`user_id`, `username`, `password`, `first_name`, `middle_name`, `last_name`, `position`, `contact_number`, `email`, `user_type_id`, `status_id`, `office_id`, `department_id`, `profile_image`) VALUES
(1, 'juan_custodian', 'password123', 'Juan', NULL, 'Dela Cruz', NULL, NULL, NULL, 2, 16, NULL, NULL, '1771737169_464627654_122190985568223286_3188046235726378087_n.jpg'),
(2, 'maria_clara', 'password123', 'Maria', '', 'Clara', '', NULL, NULL, 3, 16, NULL, NULL, '1771737517_C360_2016-02-05-16-09-56-571.jpg'),
(3, 'jose_rizal', 'pas123', 'Jose', NULL, 'Rizal', NULL, NULL, NULL, 3, 16, NULL, NULL, 'default_profile.png'),
(4, 'admin', 'admin123', 'System', NULL, 'Administrator', 'System Administrator', NULL, 'admin@bisu.local', 1, 16, NULL, NULL, 'default_profile.png');

-- --------------------------------------------------------

--
-- Table structure for table `user_type`
--

CREATE TABLE `user_type` (
  `user_type_id` int(11) NOT NULL,
  `role` varchar(50) NOT NULL,
  `description` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `user_type`
--

INSERT INTO `user_type` (`user_type_id`, `role`, `description`) VALUES
(1, 'Admin', 'System administrator with full access to technical settings and user management.'),
(2, 'Property Custodian', 'In charge of the physical count, inventory updates, and maintenance tracking.'),
(3, 'End User', 'Faculty or staff responsible for specific equipment issued to them.');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `asset`
--
ALTER TABLE `asset`
  ADD PRIMARY KEY (`asset_id`),
  ADD UNIQUE KEY `property_number` (`property_number`),
  ADD KEY `location_id` (`location_id`),
  ADD KEY `status_id` (`status_id`),
  ADD KEY `office_id` (`office_id`),
  ADD KEY `asset_classification_id` (`asset_classification_id`),
  ADD KEY `supplier_id` (`supplier_id`),
  ADD KEY `condition_rate_id` (`condition_rate_id`);

--
-- Indexes for table `asset_classification`
--
ALTER TABLE `asset_classification`
  ADD PRIMARY KEY (`asset_classification_id`),
  ADD KEY `fk_class_category` (`category_id`);

--
-- Indexes for table `asset_condition_logs`
--
ALTER TABLE `asset_condition_logs`
  ADD PRIMARY KEY (`condition_log_id`),
  ADD KEY `fk_acl_asset` (`asset_id`),
  ADD KEY `fk_acl_user` (`user_id`),
  ADD KEY `fk_acl_condition` (`condition_rate_id`);

--
-- Indexes for table `asset_prediction`
--
ALTER TABLE `asset_prediction`
  ADD PRIMARY KEY (`prediction_id`),
  ADD KEY `fk_ap_asset` (`asset_id`);

--
-- Indexes for table `asset_transfer_logs`
--
ALTER TABLE `asset_transfer_logs`
  ADD PRIMARY KEY (`asset_transfer_logs_id`),
  ADD KEY `asset_id` (`asset_id`);

--
-- Indexes for table `audit_trail`
--
ALTER TABLE `audit_trail`
  ADD PRIMARY KEY (`audit_trail_id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `category`
--
ALTER TABLE `category`
  ADD PRIMARY KEY (`category_id`);

--
-- Indexes for table `condition_rate`
--
ALTER TABLE `condition_rate`
  ADD PRIMARY KEY (`condition_rate_id`);

--
-- Indexes for table `department`
--
ALTER TABLE `department`
  ADD PRIMARY KEY (`department_id`),
  ADD KEY `fk_dept_head` (`department_head`);

--
-- Indexes for table `disposal`
--
ALTER TABLE `disposal`
  ADD PRIMARY KEY (`disposal_id`),
  ADD KEY `asset_id` (`asset_id`),
  ADD KEY `disposal_type_id` (`disposal_type_id`);

--
-- Indexes for table `disposal_type`
--
ALTER TABLE `disposal_type`
  ADD PRIMARY KEY (`disposal_type_id`);

--
-- Indexes for table `inventory_count`
--
ALTER TABLE `inventory_count`
  ADD PRIMARY KEY (`inventory_count_id`),
  ADD UNIQUE KEY `unique_session_asset` (`inventory_count_session_id`,`asset_id`),
  ADD KEY `fk_ic_asset` (`asset_id`),
  ADD KEY `fk_ic_location` (`scanned_location_id`),
  ADD KEY `fk_ic_condition` (`observed_condition_rate_id`),
  ADD KEY `fk_ic_user` (`scanned_by_user_id`);

--
-- Indexes for table `inventory_count_session`
--
ALTER TABLE `inventory_count_session`
  ADD PRIMARY KEY (`inventory_count_session_id`),
  ADD KEY `idx_ics_status_id` (`status_id`),
  ADD KEY `idx_ics_started_by_user_id` (`started_by_user_id`);

--
-- Indexes for table `issuance`
--
ALTER TABLE `issuance`
  ADD PRIMARY KEY (`issuance_id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `asset_id` (`asset_id`),
  ADD KEY `fk_trans_type` (`transaction_type_id`);

--
-- Indexes for table `location`
--
ALTER TABLE `location`
  ADD PRIMARY KEY (`location_id`);

--
-- Indexes for table `maintenance_logs`
--
ALTER TABLE `maintenance_logs`
  ADD PRIMARY KEY (`maintenance_logs_id`),
  ADD KEY `asset_id` (`asset_id`);

--
-- Indexes for table `notification`
--
ALTER TABLE `notification`
  ADD PRIMARY KEY (`notification_id`),
  ADD KEY `fk_notif_user` (`user_id`);

--
-- Indexes for table `office`
--
ALTER TABLE `office`
  ADD PRIMARY KEY (`office_id`),
  ADD KEY `fk_office_department` (`department_id`),
  ADD KEY `fk_office_head` (`head_of_office`);

--
-- Indexes for table `status`
--
ALTER TABLE `status`
  ADD PRIMARY KEY (`status_id`),
  ADD KEY `fk_status_type` (`status_type_id`);

--
-- Indexes for table `status_type`
--
ALTER TABLE `status_type`
  ADD PRIMARY KEY (`status_type_id`);

--
-- Indexes for table `supplier`
--
ALTER TABLE `supplier`
  ADD PRIMARY KEY (`supplier_id`);

--
-- Indexes for table `transaction_type`
--
ALTER TABLE `transaction_type`
  ADD PRIMARY KEY (`transaction_type_id`);

--
-- Indexes for table `user`
--
ALTER TABLE `user`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD KEY `user_type_id` (`user_type_id`),
  ADD KEY `office_id` (`office_id`),
  ADD KEY `fk_user_department` (`department_id`),
  ADD KEY `fk_user_status` (`status_id`);

--
-- Indexes for table `user_type`
--
ALTER TABLE `user_type`
  ADD PRIMARY KEY (`user_type_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `asset`
--
ALTER TABLE `asset`
  MODIFY `asset_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `asset_classification`
--
ALTER TABLE `asset_classification`
  MODIFY `asset_classification_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `asset_condition_logs`
--
ALTER TABLE `asset_condition_logs`
  MODIFY `condition_log_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `asset_prediction`
--
ALTER TABLE `asset_prediction`
  MODIFY `prediction_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `asset_transfer_logs`
--
ALTER TABLE `asset_transfer_logs`
  MODIFY `asset_transfer_logs_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `audit_trail`
--
ALTER TABLE `audit_trail`
  MODIFY `audit_trail_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `category`
--
ALTER TABLE `category`
  MODIFY `category_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=14;

--
-- AUTO_INCREMENT for table `condition_rate`
--
ALTER TABLE `condition_rate`
  MODIFY `condition_rate_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `department`
--
ALTER TABLE `department`
  MODIFY `department_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `disposal`
--
ALTER TABLE `disposal`
  MODIFY `disposal_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `disposal_type`
--
ALTER TABLE `disposal_type`
  MODIFY `disposal_type_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `inventory_count`
--
ALTER TABLE `inventory_count`
  MODIFY `inventory_count_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `inventory_count_session`
--
ALTER TABLE `inventory_count_session`
  MODIFY `inventory_count_session_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `issuance`
--
ALTER TABLE `issuance`
  MODIFY `issuance_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `location`
--
ALTER TABLE `location`
  MODIFY `location_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `maintenance_logs`
--
ALTER TABLE `maintenance_logs`
  MODIFY `maintenance_logs_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `notification`
--
ALTER TABLE `notification`
  MODIFY `notification_id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `office`
--
ALTER TABLE `office`
  MODIFY `office_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `status`
--
ALTER TABLE `status`
  MODIFY `status_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=22;

--
-- AUTO_INCREMENT for table `status_type`
--
ALTER TABLE `status_type`
  MODIFY `status_type_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `supplier`
--
ALTER TABLE `supplier`
  MODIFY `supplier_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `transaction_type`
--
ALTER TABLE `transaction_type`
  MODIFY `transaction_type_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `user`
--
ALTER TABLE `user`
  MODIFY `user_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `user_type`
--
ALTER TABLE `user_type`
  MODIFY `user_type_id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `asset`
--
ALTER TABLE `asset`
  ADD CONSTRAINT `asset_ibfk_2` FOREIGN KEY (`location_id`) REFERENCES `location` (`location_id`),
  ADD CONSTRAINT `asset_ibfk_3` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  ADD CONSTRAINT `asset_ibfk_4` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`),
  ADD CONSTRAINT `asset_ibfk_5` FOREIGN KEY (`asset_classification_id`) REFERENCES `asset_classification` (`asset_classification_id`),
  ADD CONSTRAINT `asset_ibfk_6` FOREIGN KEY (`supplier_id`) REFERENCES `supplier` (`supplier_id`),
  ADD CONSTRAINT `asset_ibfk_7` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`);

--
-- Constraints for table `asset_classification`
--
ALTER TABLE `asset_classification`
  ADD CONSTRAINT `fk_class_category` FOREIGN KEY (`category_id`) REFERENCES `category` (`category_id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `asset_condition_logs`
--
ALTER TABLE `asset_condition_logs`
  ADD CONSTRAINT `fk_acl_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`),
  ADD CONSTRAINT `fk_acl_condition` FOREIGN KEY (`condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`),
  ADD CONSTRAINT `fk_acl_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`);

--
-- Constraints for table `asset_prediction`
--
ALTER TABLE `asset_prediction`
  ADD CONSTRAINT `fk_ap_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`);

--
-- Constraints for table `asset_transfer_logs`
--
ALTER TABLE `asset_transfer_logs`
  ADD CONSTRAINT `asset_transfer_logs_ibfk_1` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`);

--
-- Constraints for table `audit_trail`
--
ALTER TABLE `audit_trail`
  ADD CONSTRAINT `audit_trail_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`);

--
-- Constraints for table `department`
--
ALTER TABLE `department`
  ADD CONSTRAINT `fk_dept_head` FOREIGN KEY (`department_head`) REFERENCES `user` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `disposal`
--
ALTER TABLE `disposal`
  ADD CONSTRAINT `disposal_ibfk_1` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`),
  ADD CONSTRAINT `disposal_ibfk_2` FOREIGN KEY (`disposal_type_id`) REFERENCES `disposal_type` (`disposal_type_id`);

--
-- Constraints for table `inventory_count`
--
ALTER TABLE `inventory_count`
  ADD CONSTRAINT `fk_ic_asset` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ic_condition` FOREIGN KEY (`observed_condition_rate_id`) REFERENCES `condition_rate` (`condition_rate_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_ic_location` FOREIGN KEY (`scanned_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_ic_session` FOREIGN KEY (`inventory_count_session_id`) REFERENCES `inventory_count_session` (`inventory_count_session_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_ic_user` FOREIGN KEY (`scanned_by_user_id`) REFERENCES `user` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `issuance`
--
ALTER TABLE `issuance`
  ADD CONSTRAINT `fk_trans_type` FOREIGN KEY (`transaction_type_id`) REFERENCES `transaction_type` (`transaction_type_id`),
  ADD CONSTRAINT `issuance_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`),
  ADD CONSTRAINT `issuance_ibfk_2` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`);

--
-- Constraints for table `maintenance_logs`
--
ALTER TABLE `maintenance_logs`
  ADD CONSTRAINT `maintenance_logs_ibfk_1` FOREIGN KEY (`asset_id`) REFERENCES `asset` (`asset_id`);

--
-- Constraints for table `notification`
--
ALTER TABLE `notification`
  ADD CONSTRAINT `fk_notif_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`);

--
-- Constraints for table `office`
--
ALTER TABLE `office`
  ADD CONSTRAINT `fk_office_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`),
  ADD CONSTRAINT `fk_office_head` FOREIGN KEY (`head_of_office`) REFERENCES `user` (`user_id`) ON DELETE SET NULL;

--
-- Constraints for table `status`
--
ALTER TABLE `status`
  ADD CONSTRAINT `fk_status_type` FOREIGN KEY (`status_type_id`) REFERENCES `status_type` (`status_type_id`);

--
-- Constraints for table `user`
--
ALTER TABLE `user`
  ADD CONSTRAINT `fk_user_department` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`),
  ADD CONSTRAINT `fk_user_status` FOREIGN KEY (`status_id`) REFERENCES `status` (`status_id`),
  ADD CONSTRAINT `user_ibfk_1` FOREIGN KEY (`user_type_id`) REFERENCES `user_type` (`user_type_id`),
  ADD CONSTRAINT `user_ibfk_2` FOREIGN KEY (`office_id`) REFERENCES `office` (`office_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
