-- Per-post overrides for the two tags that decide how a post looks in a search
-- result. Empty means "derive it from the title and excerpt", which is what
-- every existing row wants.
ALTER TABLE `blog_posts` ADD `seo_title` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `blog_posts` ADD `seo_description` text DEFAULT '' NOT NULL;
