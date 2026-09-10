-- The RFC822 Message-ID of the received mail, kept separately from Resend's
-- email_id (which is only used for webhook idempotency). Replies quote this in
-- In-Reply-To and References so they thread in the recipient's client.
ALTER TABLE `mail_inbound` ADD `rfc_message_id` text;
