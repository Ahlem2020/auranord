-- Publish the generated Aura Nord product photography as two catalog products.
-- OR IGNORE preserves any administrator edits on repeat deployments.
INSERT OR IGNORE INTO `product_categories` (
  `slug`, `name`, `description`, `active`, `display_order`, `created_at`, `updated_at`
) VALUES (
  'modern-hijabs',
  'Modern Hijabs',
  'Ready-to-wear full-coverage hijabs for effortless everyday styling.',
  true,
  35,
  '2026-08-30T20:05:00.000Z',
  '2026-08-30T20:05:00.000Z'
);

INSERT OR IGNORE INTO `product_overrides` (
  `slug`, `product_id`, `name`, `collection`, `price`, `material`,
  `colors_json`, `images_json`, `variants_json`, `description`, `stock`,
  `dimensions`, `care`, `finish`, `opacity`, `details_json`, `styles_json`,
  `tones_json`, `hair_options_json`, `sizes_json`, `badge`, `updated_at`
) VALUES (
  'atelier-bow-turban',
  'AN-111',
  'Atelier Bow Turban',
  'Modern Turbans',
  229,
  'Premium matte stretch jersey',
  '["Champagne","Black","Burgundy","Wine","Plum","Cocoa","Navy","Sage","Rose","Taupe","Mauve","Ivory","Espresso"]',
  '["/products/aura-bow-turban/champagne.webp","/products/aura-bow-turban/black.webp","/products/aura-bow-turban/burgundy.webp","/products/aura-bow-turban/wine.webp","/products/aura-bow-turban/plum.webp","/products/aura-bow-turban/cocoa.webp","/products/aura-bow-turban/navy.webp","/products/aura-bow-turban/sage.webp","/products/aura-bow-turban/rose.webp","/products/aura-bow-turban/taupe.webp","/products/aura-bow-turban/mauve.webp","/products/aura-bow-turban/ivory.webp","/products/aura-bow-turban/espresso.webp"]',
  '[{"name":"Champagne","value":"#CAB58D","image":"/products/aura-bow-turban/champagne.webp"},{"name":"Black","value":"#24231F","image":"/products/aura-bow-turban/black.webp"},{"name":"Burgundy","value":"#742A3A","image":"/products/aura-bow-turban/burgundy.webp"},{"name":"Wine","value":"#632637","image":"/products/aura-bow-turban/wine.webp"},{"name":"Plum","value":"#593348","image":"/products/aura-bow-turban/plum.webp"},{"name":"Cocoa","value":"#684738","image":"/products/aura-bow-turban/cocoa.webp"},{"name":"Navy","value":"#303B56","image":"/products/aura-bow-turban/navy.webp"},{"name":"Sage","value":"#9AA67B","image":"/products/aura-bow-turban/sage.webp"},{"name":"Rose","value":"#B77F89","image":"/products/aura-bow-turban/rose.webp"},{"name":"Taupe","value":"#907D6C","image":"/products/aura-bow-turban/taupe.webp"},{"name":"Mauve","value":"#95717D","image":"/products/aura-bow-turban/mauve.webp"},{"name":"Ivory","value":"#EEE5D6","image":"/products/aura-bow-turban/ivory.webp"},{"name":"Espresso","value":"#3E2B24","image":"/products/aura-bow-turban/espresso.webp"}]',
  'A refined ready-to-wear jersey turban with layered crown folds and a softly sculpted bow for polished styling in seconds.',
  18,
  'Flexible one-size fit',
  'Cool hand wash · Reshape flat',
  'Pre-tied sculptural bow',
  'Opaque',
  '["Ready-to-wear construction","Soft stretch comfort lining","Layered crown folds with a sculpted bow"]',
  '["Sculpted bow"]',
  '[]',
  '[]',
  '[]',
  'New',
  '2026-08-30T20:05:00.000Z'
);

INSERT OR IGNORE INTO `product_overrides` (
  `slug`, `product_id`, `name`, `collection`, `price`, `material`,
  `colors_json`, `images_json`, `variants_json`, `description`, `stock`,
  `dimensions`, `care`, `finish`, `opacity`, `details_json`, `styles_json`,
  `tones_json`, `hair_options_json`, `sizes_json`, `badge`, `updated_at`
) VALUES (
  'nordic-drape-instant-hijab',
  'AN-112',
  'Nordic Drape Instant Hijab',
  'Modern Hijabs',
  198,
  'Premium stretch jersey modal',
  '["Champagne","Black","Burgundy","Wine","Plum","Cocoa","Navy","Sage","Rose","Taupe","Mauve","Ivory","Espresso"]',
  '["/products/nordic-drape-hijab/champagne.webp","/products/nordic-drape-hijab/black.webp","/products/nordic-drape-hijab/burgundy.webp","/products/nordic-drape-hijab/wine.webp","/products/nordic-drape-hijab/plum.webp","/products/nordic-drape-hijab/cocoa.webp","/products/nordic-drape-hijab/navy.webp","/products/nordic-drape-hijab/sage.webp","/products/nordic-drape-hijab/rose.webp","/products/nordic-drape-hijab/taupe.webp","/products/nordic-drape-hijab/mauve.webp","/products/nordic-drape-hijab/ivory.webp","/products/nordic-drape-hijab/espresso.webp"]',
  '[{"name":"Champagne","value":"#CAB58D","image":"/products/nordic-drape-hijab/champagne.webp"},{"name":"Black","value":"#24231F","image":"/products/nordic-drape-hijab/black.webp"},{"name":"Burgundy","value":"#742A3A","image":"/products/nordic-drape-hijab/burgundy.webp"},{"name":"Wine","value":"#632637","image":"/products/nordic-drape-hijab/wine.webp"},{"name":"Plum","value":"#593348","image":"/products/nordic-drape-hijab/plum.webp"},{"name":"Cocoa","value":"#684738","image":"/products/nordic-drape-hijab/cocoa.webp"},{"name":"Navy","value":"#303B56","image":"/products/nordic-drape-hijab/navy.webp"},{"name":"Sage","value":"#9AA67B","image":"/products/nordic-drape-hijab/sage.webp"},{"name":"Rose","value":"#B77F89","image":"/products/nordic-drape-hijab/rose.webp"},{"name":"Taupe","value":"#907D6C","image":"/products/nordic-drape-hijab/taupe.webp"},{"name":"Mauve","value":"#95717D","image":"/products/nordic-drape-hijab/mauve.webp"},{"name":"Ivory","value":"#EEE5D6","image":"/products/nordic-drape-hijab/ivory.webp"},{"name":"Espresso","value":"#3E2B24","image":"/products/nordic-drape-hijab/espresso.webp"}]',
  'A full-coverage instant hijab with a smooth face opening, softly wrapped neck and an integrated shoulder drape for effortless everyday wear.',
  24,
  'Flexible one-size fit · Shoulder-length drape',
  'Cool hand wash · Dry flat',
  'Integrated full-coverage bib',
  'Opaque',
  '["Ready-to-wear in seconds","Soft breathable stretch jersey","Integrated neck and shoulder coverage"]',
  '["Full-coverage instant drape"]',
  '[]',
  '[]',
  '[]',
  'New',
  '2026-08-30T20:05:00.000Z'
);
