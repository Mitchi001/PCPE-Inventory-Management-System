-- Empty retired acquisition tables from pcpe_inventory_db; backed up 2026-09-14T01:19:33+00:00
SET NAMES utf8mb4;

CREATE TABLE `iar_report_asset` (
  `asset_id` int(10) unsigned NOT NULL,
  `iar_report_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`asset_id`),
  KEY `iar_report_asset_iar_report_id_index` (`iar_report_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `iar_inspection_confirmation` (
  `inspection_id` int(10) unsigned NOT NULL,
  `confirmed_by_user_id` int(10) unsigned NOT NULL,
  `confirmed_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`inspection_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `iar_report` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `report_number` varchar(100) NOT NULL,
  `delivery_id` int(10) unsigned NOT NULL,
  `report_date` date NOT NULL,
  `acceptance_type` varchar(10) NOT NULL,
  `created_by_user_id` int(10) unsigned NOT NULL,
  `snapshot` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `iar_report_report_number_unique` (`report_number`),
  KEY `iar_report_delivery_id_index` (`delivery_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_order_expected_asset` (
  `asset_id` int(10) unsigned NOT NULL,
  `purchase_order_line_id` bigint(20) unsigned NOT NULL,
  `accepted_unit_id` bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY (`asset_id`),
  UNIQUE KEY `purchase_order_expected_asset_accepted_unit_id_unique` (`accepted_unit_id`),
  KEY `purchase_order_expected_asset_purchase_order_line_id_index` (`purchase_order_line_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_order_source` (
  `delivery_id` int(10) unsigned NOT NULL,
  `purchase_order_id` bigint(20) unsigned NOT NULL,
  `linked_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`delivery_id`),
  UNIQUE KEY `purchase_order_source_purchase_order_id_unique` (`purchase_order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_delivery_unit` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `delivery_id` int(10) unsigned NOT NULL,
  `purchase_order_line_id` bigint(20) unsigned NOT NULL,
  `outcome` varchar(20) NOT NULL,
  `condition_rate_id` int(10) unsigned NOT NULL,
  `serial_number` varchar(150) DEFAULT NULL,
  `findings` text NOT NULL,
  `asset_id` int(10) unsigned DEFAULT NULL,
  `iar_report_id` bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_delivery_unit_asset_id_unique` (`asset_id`),
  KEY `purchase_delivery_unit_delivery_id_index` (`delivery_id`),
  KEY `purchase_delivery_unit_purchase_order_line_id_index` (`purchase_order_line_id`),
  KEY `purchase_delivery_unit_iar_report_id_index` (`iar_report_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_delivery` (
  `delivery_id` int(10) unsigned NOT NULL,
  `purchase_order_id` bigint(20) unsigned NOT NULL,
  `receipt_reference` varchar(100) NOT NULL,
  `receipt_type` varchar(20) NOT NULL,
  `invoice_date` date NOT NULL,
  `inspection_date` date NOT NULL,
  `inspector_user_id` int(10) unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`delivery_id`),
  UNIQUE KEY `purchase_delivery_reference_unique` (`purchase_order_id`,`receipt_reference`),
  KEY `purchase_delivery_purchase_order_id_index` (`purchase_order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_order_line` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_order_id` bigint(20) unsigned NOT NULL,
  `article_id` int(10) unsigned NOT NULL,
  `classification_id` int(10) unsigned NOT NULL,
  `description` text NOT NULL,
  `specifications` text NOT NULL,
  `expected_quantity` int(10) unsigned NOT NULL,
  `unit_cost` decimal(15,2) NOT NULL,
  `unit_of_measure_id` int(10) unsigned NOT NULL,
  `unit` varchar(50) NOT NULL,
  `location_id` int(10) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `purchase_order_line_purchase_order_id_index` (`purchase_order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `purchase_order` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `po_number` varchar(100) NOT NULL,
  `po_date` date NOT NULL,
  `supplier_id` int(10) unsigned NOT NULL,
  `office_id` int(10) unsigned DEFAULT NULL,
  `inspector_user_id` int(10) unsigned NOT NULL,
  `fund_source` varchar(10) NOT NULL,
  `fund_cluster` varchar(100) NOT NULL,
  `responsibility_center` varchar(100) NOT NULL,
  `created_by_user_id` int(10) unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_order_po_number_unique` (`po_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
