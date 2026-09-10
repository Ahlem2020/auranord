-- Attachment metadata only. Resend hands out a download_url that expires after an
-- hour, so the bytes are fetched on demand rather than copied into D1.
ALTER TABLE `mail_inbound` ADD `attachments_json` text;
