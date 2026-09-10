ALTER TABLE `mail_outbox` ADD `headers_json` text;--> statement-breakpoint
ALTER TABLE `subscribers` ADD `unsubscribe_token` text;--> statement-breakpoint
ALTER TABLE `subscribers` ADD `unsubscribed_at` text;--> statement-breakpoint
UPDATE `subscribers` SET `unsubscribe_token` = lower(hex(randomblob(16))) WHERE `unsubscribe_token` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `subscribers_unsubscribe_token_idx` ON `subscribers` (`unsubscribe_token`);--> statement-breakpoint
CREATE INDEX `subscribers_active_idx` ON `subscribers` (`unsubscribed_at`);--> statement-breakpoint
CREATE TABLE `campaigns` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`subject` text NOT NULL,
	`heading` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`recipient_count` integer DEFAULT 0 NOT NULL,
	`sent_count` integer DEFAULT 0 NOT NULL,
	`failed_count` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`sent_at` text
);
--> statement-breakpoint
CREATE INDEX `campaigns_created_idx` ON `campaigns` (`created_at`);
