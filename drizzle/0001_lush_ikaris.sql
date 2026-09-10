CREATE TABLE `product_overrides` (
	`slug` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`name` text NOT NULL,
	`collection` text NOT NULL,
	`price` real NOT NULL,
	`material` text NOT NULL,
	`colors_json` text NOT NULL,
	`images_json` text NOT NULL,
	`description` text NOT NULL,
	`stock` integer NOT NULL,
	`dimensions` text NOT NULL,
	`care` text NOT NULL,
	`finish` text NOT NULL,
	`opacity` text NOT NULL,
	`details_json` text NOT NULL,
	`badge` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `product_ratings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_slug` text NOT NULL,
	`customer_email` text NOT NULL,
	`rating` integer NOT NULL,
	`review` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ratings_product_customer_idx` ON `product_ratings` (`product_slug`,`customer_email`);--> statement-breakpoint
CREATE INDEX `ratings_product_idx` ON `product_ratings` (`product_slug`);--> statement-breakpoint
CREATE TABLE `product_views` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`customer_email` text NOT NULL,
	`product_slug` text NOT NULL,
	`viewed_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `views_customer_idx` ON `product_views` (`customer_email`);--> statement-breakpoint
CREATE INDEX `views_product_idx` ON `product_views` (`product_slug`);--> statement-breakpoint
CREATE TABLE `store_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
