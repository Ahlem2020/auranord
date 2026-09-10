-- Per-product overrides for how a piece reads in a search result, and a switch
-- to keep one out of the index without unpublishing it. Empty means "derive it
-- from the product name and description", which is what every existing row wants.
ALTER TABLE `product_overrides` ADD `seo_title` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `product_overrides` ADD `seo_description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `product_overrides` ADD `noindex` integer DEFAULT false NOT NULL;
