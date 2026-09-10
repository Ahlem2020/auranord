CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`method` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`amount` real NOT NULL,
	`currency` text DEFAULT 'TND' NOT NULL,
	`reference` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_order_idx` ON `payments` (`order_id`);--> statement-breakpoint
CREATE INDEX `payments_status_created_idx` ON `payments` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `payments_method_created_idx` ON `payments` (`method`,`created_at`);--> statement-breakpoint
INSERT INTO `payments` (`id`,`order_id`,`method`,`status`,`amount`,`currency`,`reference`,`created_at`,`updated_at`)
SELECT 'PAY-MIGRATED-' || `id`,`id`,COALESCE(json_extract(`shipping_json`,'$.paymentMethod'),'cod'),'pending',`total`,COALESCE(`base_currency`,'TND'),NULL,`created_at`,`created_at`
FROM `orders`;--> statement-breakpoint
CREATE TABLE `product_categories` (
	`slug` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`display_order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_categories_name_idx` ON `product_categories` (lower("name"));--> statement-breakpoint
CREATE INDEX `product_categories_order_idx` ON `product_categories` (`display_order`,`name`);--> statement-breakpoint
INSERT INTO `product_categories` (`slug`,`name`,`description`,`active`,`display_order`,`created_at`,`updated_at`) VALUES
('silk-scarves','Silk Scarves','Luminous silk and satin scarves.',true,10,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('everyday-modal','Everyday Modal','Breathable modal essentials for daily styling.',true,20,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('air-chiffon','Air Chiffon','Lightweight chiffon with elegant movement.',true,30,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('modern-turbans','Modern Turbans','Ready-to-wear sculpted turbans and personalized styles.',true,40,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);--> statement-breakpoint
ALTER TABLE `product_overrides` ADD `styles_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `product_overrides` ADD `tones_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `product_overrides` ADD `hair_options_json` text DEFAULT '[]' NOT NULL;
