-- Pre-migration backup of affected tables. Restore only into an empty recovery database.
SET FOREIGN_KEY_CHECKS=0;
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
INSERT INTO `inventory_count_session` (`inventory_count_session_id`,`inventory_year`,`start_date`,`end_date`,`remarks`,`status_id`,`started_by_user_id`,`session_name`,`scope_type`,`scope_id`,`scope_value`,`created_by_user_id`,`assigned_clerk_user_id`,`assigned_inspector_user_id`,`started_at`,`ended_at`,`created_at`,`updated_at`,`scope_meta`,`scheduled_start_date`,`scheduled_end_date`,`parent_inventory_session_id`) VALUES ('2',NULL,NULL,NULL,'','16',NULL,'sample','office','1','Registrar Office','1','6',NULL,'2026-08-29 08:16:10',NULL,'2026-03-30 05:06:51','2026-08-29 08:18:30','{\"office_ids\":[1],\"offices\":[{\"office_id\":1,\"office_name\":\"Registrar Office\",\"department_id\":null,\"department_name\":null}]}',NULL,NULL,NULL);
INSERT INTO `inventory_count_session` (`inventory_count_session_id`,`inventory_year`,`start_date`,`end_date`,`remarks`,`status_id`,`started_by_user_id`,`session_name`,`scope_type`,`scope_id`,`scope_value`,`created_by_user_id`,`assigned_clerk_user_id`,`assigned_inspector_user_id`,`started_at`,`ended_at`,`created_at`,`updated_at`,`scope_meta`,`scheduled_start_date`,`scheduled_end_date`,`parent_inventory_session_id`) VALUES ('4',NULL,NULL,NULL,'','12',NULL,'CBM and CFMS Office Inventory','office',NULL,'CBM Office, CFMS Office','1','6',NULL,NULL,NULL,'2026-04-06 13:31:14','2026-04-06 13:31:14','{\"office_ids\":[10,11],\"offices\":[{\"office_id\":10,\"office_name\":\"CBM Office\",\"department_id\":3,\"department_name\":\"College of Business and Management\"},{\"office_id\":11,\"office_name\":\"CFMS Office\",\"department_id\":4,\"department_name\":\"College of Fisheries and Marine Sciences\"}]}',NULL,NULL,NULL);
INSERT INTO `inventory_count_session` (`inventory_count_session_id`,`inventory_year`,`start_date`,`end_date`,`remarks`,`status_id`,`started_by_user_id`,`session_name`,`scope_type`,`scope_id`,`scope_value`,`created_by_user_id`,`assigned_clerk_user_id`,`assigned_inspector_user_id`,`started_at`,`ended_at`,`created_at`,`updated_at`,`scope_meta`,`scheduled_start_date`,`scheduled_end_date`,`parent_inventory_session_id`) VALUES ('5',NULL,NULL,NULL,'','13',NULL,'Guidance, Harpooner and Registrar Inventory','office',NULL,'Guidance, Harpooner, +1 more','1','6',NULL,'2026-09-07 23:23:43',NULL,'2026-04-06 13:32:32','2026-09-07 23:23:43','{\"office_ids\":[2,4,1],\"offices\":[{\"office_id\":2,\"office_name\":\"Guidance\",\"department_id\":null,\"department_name\":null},{\"office_id\":4,\"office_name\":\"Harpooner\",\"department_id\":null,\"department_name\":null},{\"office_id\":1,\"office_name\":\"Registrar Office\",\"department_id\":null,\"department_name\":null}]}',NULL,NULL,NULL);
INSERT INTO `inventory_count_session` (`inventory_count_session_id`,`inventory_year`,`start_date`,`end_date`,`remarks`,`status_id`,`started_by_user_id`,`session_name`,`scope_type`,`scope_id`,`scope_value`,`created_by_user_id`,`assigned_clerk_user_id`,`assigned_inspector_user_id`,`started_at`,`ended_at`,`created_at`,`updated_at`,`scope_meta`,`scheduled_start_date`,`scheduled_end_date`,`parent_inventory_session_id`) VALUES ('6',NULL,NULL,NULL,'','12',NULL,'COS inventory','department','1','College of Sciences','1','6',NULL,NULL,NULL,'2026-04-07 07:00:49','2026-04-07 07:00:49','{\"department_id\":1,\"department_name\":\"College of Sciences\"}',NULL,NULL,NULL);
INSERT INTO `inventory_count_session` (`inventory_count_session_id`,`inventory_year`,`start_date`,`end_date`,`remarks`,`status_id`,`started_by_user_id`,`session_name`,`scope_type`,`scope_id`,`scope_value`,`created_by_user_id`,`assigned_clerk_user_id`,`assigned_inspector_user_id`,`started_at`,`ended_at`,`created_at`,`updated_at`,`scope_meta`,`scheduled_start_date`,`scheduled_end_date`,`parent_inventory_session_id`) VALUES ('7','2026',NULL,NULL,NULL,'16',NULL,'Inventory 2026','all',NULL,'All Assets','6','6',NULL,'2026-09-07 03:47:19',NULL,'2026-09-07 03:47:19','2026-09-08 10:20:06','{}',NULL,NULL,NULL);
CREATE TABLE `audit_trail` (
  `audit_trail_id` int(11) NOT NULL AUTO_INCREMENT,
  `action` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT current_timestamp(),
  `user_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`audit_trail_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `audit_trail_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=35 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('1','Added new asset: BISU-2026-1','2026-02-10 19:53:07','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('2','Added new asset: BISU-2026-2','2026-02-10 20:18:55','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('3','Added new asset: BISU-2026-3','2026-02-11 08:17:52','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('4','Started inspection assignment #1','2026-08-19 12:39:41','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('5','Started inspection assignment #1','2026-08-19 12:40:49','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('6','Started inspection assignment #1','2026-08-19 13:45:23','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('7','Started inspection assignment #1','2026-08-19 13:45:47','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('8','Completed inspection assignment #1','2026-08-19 20:54:06','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('9','Scanned QR for inspection assignment #1','2026-09-02 05:56:40','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('10','Started inspection assignment #2','2026-09-02 07:57:14','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('11','Completed inspection assignment #2','2026-09-02 08:11:14','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('12','Started inspection assignment #3','2026-09-02 09:04:47','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('13','Completed inspection assignment #3','2026-09-02 09:05:03','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('14','Scanned QR for inspection assignment #3','2026-09-02 09:06:35','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('15','Started inspection assignment #4','2026-09-05 06:14:02','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('16','Disposal case #1 marked as candidate.','2026-09-05 10:09:31','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('17','Disposal case #1 marked as candidate.','2026-09-05 10:10:19','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('18','Finalized disposal #1 for disposal case #1.','2026-09-05 11:00:31','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('19','Assigned inspection #5 for return request #13.','2026-09-06 05:45:12','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('20','Sent return request #13 for inspection before approval.','2026-09-06 05:45:12','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('21','Started inspection assignment #5','2026-09-06 07:23:16','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('22','Completed inspection assignment #5','2026-09-06 07:23:47','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('23','Approved inspected return #13; awaiting physical receipt.','2026-09-06 07:25:20','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('24','Received asset for return request #13.','2026-09-06 07:28:38','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('25','Started inspection assignment #6','2026-09-10 02:10:40','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('26','Completed inspection assignment #6','2026-09-10 02:11:05','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('27','Started inspection assignment #7','2026-09-10 02:28:04','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('28','Started inspection assignment #9','2026-09-10 03:25:50','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('29','Assigned inspection #10 for return request #14.','2026-09-10 04:05:49','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('30','Sent return request #14 for inspection before approval.','2026-09-10 04:05:49','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('31','Started inspection assignment #10','2026-09-10 04:06:10','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('32','Completed inspection assignment #10','2026-09-10 04:06:30','28');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('33','Approved inspected return #14; awaiting physical receipt.','2026-09-10 04:06:59','1');
INSERT INTO `audit_trail` (`audit_trail_id`,`action`,`timestamp`,`user_id`) VALUES ('34','Started inspection assignment #11','2026-09-13 04:02:59','28');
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
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('5','1','2026-03-10',NULL,'2026-03-08 23:59:59','Repair','resolved','The touch pad is not working','26','kotloi','45652165','0.00','0.00','asdawfddadsd','2','Naka off ang touchpad sa settings',NULL,'2026-03-09 00:05:39','2026-06-09 12:22:30');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('6','1','2026-03-08',NULL,'2026-07-25 23:59:59','Repair','resolved','sdadawdwa','27','cheche sdadw','415132189','0.00','20.69',NULL,'2','desktop cleaning',NULL,'2026-03-09 00:30:03','2026-07-25 11:44:23');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('7','13','2026-03-09',NULL,'2026-03-09 23:59:59','Repair','resolved','di na mo andar','26','kotloi','45652165','1000.00','10.75','padung nako','2','wa ra d i toy gasolina',NULL,'2026-03-09 13:14:17','2026-06-09 12:22:30');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('8','1','2026-03-11',NULL,NULL,'Repair','declined','naguba',NULL,NULL,NULL,'0.00','0.00',NULL,'2',NULL,NULL,'2026-03-11 13:45:29','2026-05-23 10:56:05');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('9','43','2026-07-23',NULL,'2026-07-24 23:59:59','Checkup','resolved','Checkup started from asset QR scan','25','ramwell CutiePie','15613215','0.00','44.93',NULL,NULL,'functioning properly',NULL,'2026-07-23 11:04:14','2026-07-24 06:26:32');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('10','9','2026-07-25','2026-07-25 03:43:31',NULL,'Checkup','ongoing','Checkup started from asset QR scan','27','cheche sdadw','415132189','0.00','0.00',NULL,NULL,NULL,NULL,'2026-07-25 11:43:31','2026-07-25 11:43:31');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('11','25','2026-07-28','2026-07-28 05:44:07',NULL,'Repair','ongoing','Repair started from asset QR scan','27','cheche sdadw','415132189','0.00','0.00',NULL,NULL,NULL,NULL,'2026-07-28 13:44:07','2026-07-28 13:44:07');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('12','13','2026-09-05',NULL,'2026-09-05 03:58:45','Return Request','resolved','guba',NULL,NULL,NULL,'0.00','0.00',NULL,'2','Return request accepted by Property Custodian. Asset forwarded for returned-asset inspection.',NULL,'2026-09-05 09:52:55','2026-09-05 11:58:45');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('13','1','2026-09-06',NULL,'2026-09-06 07:28:38','Return Request','resolved','aedawadaw',NULL,NULL,NULL,'0.00','0.00',NULL,'2','Inspected asset physically received. Return completed.',NULL,'2026-09-06 12:32:42','2026-09-06 15:28:38');
INSERT INTO `asset_maintenance_log` (`maintenance_log_id`,`asset_id`,`maintenance_date`,`downtime_started_at`,`resolved_at`,`maintenance_type`,`maintenance_status`,`fault_type`,`technician_user_id`,`technician_name`,`technician_contact`,`repair_cost`,`downtime_hours`,`remarks`,`requested_by_user_id`,`work_done`,`follow_up_maintenance_date`,`created_at`,`updated_at`) VALUES ('14','40','2026-09-10',NULL,NULL,'Return Request','scheduled','sky',NULL,NULL,NULL,'0.00','0.00',NULL,'2','Inspection reviewed. Return approved; awaiting physical receipt.',NULL,'2026-09-10 12:01:33','2026-09-10 12:06:59');
SET FOREIGN_KEY_CHECKS=1;
