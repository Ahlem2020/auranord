-- Draft/published state plus an optional future go-live time.
ALTER TABLE `product_overrides` ADD COLUMN `status` text DEFAULT 'published' NOT NULL;--> statement-breakpoint
ALTER TABLE `product_overrides` ADD COLUMN `publish_at` text;--> statement-breakpoint
CREATE INDEX `product_overrides_status_idx` ON `product_overrides` (`status`,`publish_at`);
