CREATE TABLE `promo_codes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`kind` text DEFAULT 'percent' NOT NULL,
	`value` real NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`expires_at` text,
	`max_uses` integer DEFAULT 0 NOT NULL,
	`used_count` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `promo_codes_code_idx` ON `promo_codes` (upper(`code`));--> statement-breakpoint
-- Carry the single store_settings pair over so the live code keeps working, then
-- retire the pair: promo_codes is now the only place a code is defined.
INSERT INTO promo_codes(code,kind,value,active,expires_at,max_uses,used_count,created_at,updated_at)
SELECT upper(trim(s.value)),'percent',
	COALESCE((SELECT CAST(value AS REAL) FROM store_settings WHERE key='promo_percent'),10),
	1,NULL,0,0,'2026-09-02T00:00:00.000Z','2026-09-02T00:00:00.000Z'
FROM store_settings s WHERE s.key='promo_code' AND trim(s.value)<>'';--> statement-breakpoint
DELETE FROM store_settings WHERE key IN ('promo_code','promo_percent');--> statement-breakpoint
ALTER TABLE `orders` ADD `tracking_carrier` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `tracking_number` text;--> statement-breakpoint
CREATE TABLE `order_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` text NOT NULL,
	`status` text NOT NULL,
	`note` text,
	`created_by` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `order_events_order_idx` ON `order_events` (`order_id`,`created_at`);--> statement-breakpoint
-- Backfill so no existing order shows an empty timeline.
INSERT INTO order_events(order_id,status,note,created_by,created_at) SELECT id,status,NULL,NULL,created_at FROM orders;
