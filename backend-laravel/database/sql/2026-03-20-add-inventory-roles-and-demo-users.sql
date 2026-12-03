-- Adds Clerk Inventory role plus sample account.
-- Safe to run multiple times on the legacy PCPE database.

INSERT INTO `user_type` (`user_type_id`, `role`)
SELECT 4, 'Clerk Inventory'
WHERE NOT EXISTS (
  SELECT 1 FROM `user_type` WHERE `user_type_id` = 4 OR `role` = 'Clerk Inventory'
);

INSERT INTO `user`
  (`user_id`, `username`, `password`, `first_name`, `middle_name`, `last_name`, `position`, `contact_number`, `email`, `user_type_id`, `status_id`, `office_id`, `department_id`, `profile_image`)
SELECT
  next_ids.next_user_id,
  'clerk_inventory',
  'password123',
  'Carla',
  '',
  'Inventory',
  'Clerk Inventory',
  NULL,
  'clerk.inventory@bisu.local',
  4,
  16,
  NULL,
  NULL,
  'default_profile.png'
FROM (
  SELECT COALESCE(MAX(`user_id`), 0) + 1 AS next_user_id
  FROM `user`
) AS next_ids
WHERE NOT EXISTS (
  SELECT 1 FROM `user` WHERE `username` = 'clerk_inventory'
);
