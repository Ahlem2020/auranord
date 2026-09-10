-- Per-product size options; empty means the product is one-size.
ALTER TABLE `product_overrides` ADD COLUMN `sizes_json` text DEFAULT '[]' NOT NULL;
