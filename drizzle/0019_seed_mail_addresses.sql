-- The standard set for a store. INSERT OR IGNORE so anything already created by
-- hand keeps its forwarding and active flag untouched, and so a re-run is a no-op.
-- forward_to stays NULL: mail is stored and visible under Received until an admin
-- points each address at a real inbox.
INSERT OR IGNORE INTO `mail_addresses` (`local_part`,`forward_to`,`active`,`created_at`,`updated_at`)
VALUES
  ('noreply', NULL, 1, datetime('now'), datetime('now')),
  ('admin',   NULL, 1, datetime('now'), datetime('now')),
  ('contact', NULL, 1, datetime('now'), datetime('now')),
  ('support', NULL, 1, datetime('now'), datetime('now')),
  ('hello',   NULL, 1, datetime('now'), datetime('now')),
  ('orders',  NULL, 1, datetime('now'), datetime('now')),
  ('info',    NULL, 1, datetime('now'), datetime('now'));
