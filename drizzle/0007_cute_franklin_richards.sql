PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`customer_email` text NOT NULL,
	`customer_name` text NOT NULL,
	`status` text DEFAULT 'confirmed' NOT NULL,
	`checkout_channel` text DEFAULT 'guest' NOT NULL,
	`base_currency` text DEFAULT 'SEK' NOT NULL,
	`idempotency_key` text,
	`total` real NOT NULL,
	`items_json` text NOT NULL,
	`shipping_json` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_orders`("id", "customer_email", "customer_name", "status", "checkout_channel", "base_currency", "idempotency_key", "total", "items_json", "shipping_json", "created_at") SELECT "id", "customer_email", "customer_name", "status", "checkout_channel", "base_currency", "idempotency_key", "total", "items_json", "shipping_json", "created_at" FROM `orders`;--> statement-breakpoint
DROP TABLE `orders`;--> statement-breakpoint
ALTER TABLE `__new_orders` RENAME TO `orders`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `orders_customer_idx` ON `orders` (`customer_email`);--> statement-breakpoint
CREATE INDEX `orders_created_idx` ON `orders` (`created_at`);--> statement-breakpoint
CREATE INDEX `orders_customer_created_idx` ON `orders` (lower(`customer_email`),`created_at`);--> statement-breakpoint
CREATE INDEX `orders_tracking_idx` ON `orders` (upper(`id`),lower(`customer_email`));--> statement-breakpoint
CREATE INDEX `orders_channel_created_idx` ON `orders` (`checkout_channel`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_idempotency_key_idx` ON `orders` (`idempotency_key`) WHERE idempotency_key IS NOT NULL;--> statement-breakpoint
CREATE TABLE `__new_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`method` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`amount` real NOT NULL,
	`currency` text DEFAULT 'SEK' NOT NULL,
	`reference` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_payments`("id", "order_id", "method", "status", "amount", "currency", "reference", "created_at", "updated_at") SELECT "id", "order_id", "method", "status", "amount", "currency", "reference", "created_at", "updated_at" FROM `payments`;--> statement-breakpoint
DROP TABLE `payments`;--> statement-breakpoint
ALTER TABLE `__new_payments` RENAME TO `payments`;--> statement-breakpoint
CREATE UNIQUE INDEX `payments_order_idx` ON `payments` (`order_id`);--> statement-breakpoint
CREATE INDEX `payments_status_created_idx` ON `payments` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `payments_method_created_idx` ON `payments` (`method`,`created_at`);