-- Email verification. Only the hash of the emailed token is stored, the same way
-- sessions and password resets already work, so a leaked database row cannot be
-- replayed as a verification link.
ALTER TABLE `auth_users` ADD `email_verified_at` text;--> statement-breakpoint
ALTER TABLE `auth_users` ADD `verification_token_hash` text;--> statement-breakpoint
-- Accounts that already exist are grandfathered as verified. They were created
-- before there was anything to verify against, and marking them unverified would
-- flag every established customer as suspect on the day this ships.
UPDATE `auth_users` SET `email_verified_at` = `created_at` WHERE `email_verified_at` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `auth_users_verification_token_idx` ON `auth_users` (`verification_token_hash`);
