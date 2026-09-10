-- Every address accepts mail except noreply, which is a send-only identity.
-- Written as a migration rather than a hand edit so local and production reach the
-- same state; 0019 is already applied and must not be rewritten.
UPDATE `mail_addresses`
   SET `active` = 1, `updated_at` = datetime('now')
 WHERE lower(`local_part`) <> 'noreply';
--> statement-breakpoint
UPDATE `mail_addresses`
   SET `active` = 0, `updated_at` = datetime('now')
 WHERE lower(`local_part`) = 'noreply';
