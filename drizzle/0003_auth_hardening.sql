-- Immutable security audit trail for successful administrator mutations.
CREATE TABLE `auth_audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_email` text NOT NULL,
	`action` text NOT NULL,
	`target` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_audit_actor_created_idx` ON `auth_audit_log` (`actor_email`,`created_at`);--> statement-breakpoint
CREATE INDEX `auth_audit_action_created_idx` ON `auth_audit_log` (`action`,`created_at`);
