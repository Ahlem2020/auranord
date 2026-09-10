-- Checkout rules were hardcoded in both the cart and the orders API; store them once.
INSERT OR IGNORE INTO store_settings(key,value,updated_at) VALUES('free_delivery_threshold','500','2026-08-26T00:00:00.000Z');
INSERT OR IGNORE INTO store_settings(key,value,updated_at) VALUES('delivery_fee','25','2026-08-26T00:00:00.000Z');
INSERT OR IGNORE INTO store_settings(key,value,updated_at) VALUES('promo_code','AURA10','2026-08-26T00:00:00.000Z');
INSERT OR IGNORE INTO store_settings(key,value,updated_at) VALUES('promo_percent','10','2026-08-26T00:00:00.000Z');
