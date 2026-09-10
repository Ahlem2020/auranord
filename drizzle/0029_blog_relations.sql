-- Alt text is the only thing a search engine and a screen reader can read out of
-- a cover image, and related_products is what ties an editorial post back to the
-- catalog: a JSON array of product slugs, queried with json_each.
ALTER TABLE `blog_posts` ADD `cover_alt` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `blog_posts` ADD `related_products` text;
