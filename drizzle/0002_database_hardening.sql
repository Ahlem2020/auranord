ALTER TABLE `orders` ADD `checkout_channel` text DEFAULT 'guest' NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD `base_currency` text DEFAULT 'TND' NOT NULL;
--> statement-breakpoint
ALTER TABLE `orders` ADD `idempotency_key` text;
--> statement-breakpoint
UPDATE `orders`
SET `checkout_channel` = CASE
	WHEN CASE
		WHEN json_valid(`shipping_json`) THEN json_extract(`shipping_json`, '$.accountType')
		ELSE NULL
	END = 'client' THEN 'client'
	ELSE 'guest'
END;
--> statement-breakpoint
ALTER TABLE `mail_outbox` ADD `attempt_count` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `mail_outbox` ADD `last_error` text;
--> statement-breakpoint
ALTER TABLE `mail_outbox` ADD `sent_at` text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `orders_customer_idx` ON `orders` (`customer_email`);
--> statement-breakpoint
CREATE INDEX `customers_created_idx` ON `customers` (`created_at`);
--> statement-breakpoint
CREATE INDEX `customers_email_normalized_idx` ON `customers` (lower(`email`));
--> statement-breakpoint
CREATE INDEX `orders_created_idx` ON `orders` (`created_at`);
--> statement-breakpoint
CREATE INDEX `orders_customer_created_idx` ON `orders` (lower(`customer_email`),`created_at`);
--> statement-breakpoint
CREATE INDEX `orders_tracking_idx` ON `orders` (upper(`id`),lower(`customer_email`));
--> statement-breakpoint
CREATE INDEX `orders_channel_created_idx` ON `orders` (`checkout_channel`,`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_idempotency_key_idx` ON `orders` (`idempotency_key`) WHERE `idempotency_key` IS NOT NULL;
--> statement-breakpoint
CREATE INDEX `mail_outbox_created_idx` ON `mail_outbox` (`created_at`);
--> statement-breakpoint
CREATE INDEX `mail_outbox_status_created_idx` ON `mail_outbox` (`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `product_overrides_updated_idx` ON `product_overrides` (`updated_at`);
--> statement-breakpoint
CREATE INDEX `ratings_product_created_idx` ON `product_ratings` (`product_slug`,`created_at`);
--> statement-breakpoint
CREATE INDEX `views_customer_viewed_idx` ON `product_views` (`customer_email`,`viewed_at`);
