-- Posts are filed under the same taxonomy the catalog uses (product_categories),
-- so "Modern Turbans" means one thing across the shop and the blog. A JSON array
-- of category slugs, read back with json_each like related_products.
ALTER TABLE `blog_posts` ADD `related_categories` text;
