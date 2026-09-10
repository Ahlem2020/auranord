CREATE TABLE `mail_addresses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`local_part` text NOT NULL,
	`forward_to` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mail_addresses_local_idx` ON `mail_addresses` (lower(`local_part`));--> statement-breakpoint
CREATE TABLE `mail_inbound` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` text,
	`from_email` text NOT NULL,
	`to_email` text NOT NULL,
	`local_part` text,
	`subject` text NOT NULL,
	`body_text` text,
	`body_html` text,
	`raw_json` text,
	`forwarded_to` text,
	`received_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `mail_inbound_received_idx` ON `mail_inbound` (`received_at`);--> statement-breakpoint
CREATE INDEX `mail_inbound_local_idx` ON `mail_inbound` (`local_part`,`received_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `mail_inbound_message_idx` ON `mail_inbound` (`message_id`);
