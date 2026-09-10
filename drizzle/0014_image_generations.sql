-- Every generated image, with the review that tunes the next run.
CREATE TABLE `image_generations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`media_id` text NOT NULL,
	`model` text NOT NULL,
	`color` text NOT NULL,
	`hex` text NOT NULL,
	`reference_key` text NOT NULL,
	`spec` text,
	`duration_ms` integer NOT NULL DEFAULT 0,
	`rating` integer,
	`feedback` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL
);--> statement-breakpoint
CREATE INDEX `generations_reference_idx` ON `image_generations` (`reference_key`,`created_at`);--> statement-breakpoint
CREATE INDEX `generations_model_idx` ON `image_generations` (`model`,`rating`);
