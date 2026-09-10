-- File the seeded posts under the catalog categories they actually discuss, so
-- the blog filters and the post-to-shop links have something to work with.
-- Only touches posts that are still uncategorised: an editor's filing wins.
UPDATE blog_posts SET related_categories='["silk-scarves","everyday-modal","air-chiffon"]'
WHERE slug='five-ways-one-square-scarf' AND related_categories IS NULL;--> statement-breakpoint
UPDATE blog_posts SET related_categories='["silk-scarves","everyday-modal","air-chiffon"]'
WHERE slug='silk-modal-or-chiffon' AND related_categories IS NULL;--> statement-breakpoint
UPDATE blog_posts SET related_categories='["modern-turbans"]'
WHERE slug='the-ready-turban' AND related_categories IS NULL;--> statement-breakpoint
UPDATE blog_posts SET related_categories='["modern-hijabs","everyday-modal"]'
WHERE slug='how-to-stop-a-scarf-slipping' AND related_categories IS NULL;--> statement-breakpoint
UPDATE blog_posts SET related_categories='["silk-scarves"]'
WHERE slug='caring-for-silk' AND related_categories IS NULL;
