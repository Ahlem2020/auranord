-- Per-product discount. The stored price stays the list price so the strike-through
-- has something to show and an ended sale is one field back to 0.
ALTER TABLE `product_overrides` ADD `discount_percent` real DEFAULT 0 NOT NULL;
