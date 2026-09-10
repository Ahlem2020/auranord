-- Admins curate which client reviews appear on the storefront.
ALTER TABLE `product_ratings` ADD COLUMN `featured` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `ratings_featured_idx` ON `product_ratings` (`product_slug`,`featured`);
