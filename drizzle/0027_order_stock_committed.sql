-- Does this order currently hold stock? Checkout only started moving stock on
-- 2 September 2026, so cancelling anything older would credit pieces that were
-- never taken. The flag makes that explicit instead of inferring it from a date.
ALTER TABLE `orders` ADD `stock_committed` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
-- Every row that exists at migration time predates the change. The deploy stops
-- the container before migrating, so no order can be written in between.
UPDATE `orders` SET `stock_committed` = 0;
