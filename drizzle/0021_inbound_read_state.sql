ALTER TABLE `mail_inbound` ADD `read_at` text;--> statement-breakpoint
CREATE INDEX `mail_inbound_unread_idx` ON `mail_inbound` (`read_at`,`received_at`);
