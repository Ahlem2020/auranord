-- The blog opens with five pieces written for the catalog we actually sell:
-- styling, fabric, fit and care, each linked to the products it talks about.
-- DO NOTHING rather than an upsert, so a post edited in the admin is never
-- overwritten by a re-run of this migration.

--> statement-breakpoint
INSERT INTO blog_posts(slug,title,excerpt,body,cover_image,cover_alt,related_products,author,published,published_at,created_at,updated_at)
VALUES('five-ways-one-square-scarf','Five ways to wear one square scarf','One square metre of silk, five silhouettes. None of them need pins, and none of them need practice.','A square of good fabric is the most flexible thing in a wardrobe. Folded once it is a headscarf, folded twice a neckerchief, left open a shawl. The five below need no pins and no practice, only a mirror and about thirty seconds each.

The neck knot. Fold the square into a bias band, wrap it once and tie a small knot slightly off centre. Sitting the knot to one side is what keeps it from reading like a uniform.

The head wrap. Fold to a triangle, lay the long edge across the forehead, cross the ends at the nape and bring them forward. Tuck rather than tie. A tuck holds better against fine hair than a knot does.

The shoulder drape. Leave the square open, fold once on the diagonal and let it fall across one shoulder. Over a coat it reads as a lapel; over knitwear, as a collar.

The bag accent. Thread a narrow band through the handle, tie once, let the tails hang uneven. It is the quickest way to make a plain bag look considered.

The hair tie. Fold to a band, wrap a low ponytail and finish flat. Silk holds hair without the friction an elastic leaves behind, which is the whole point.

Every one of these is the same piece of fabric. That is the argument for owning one good square instead of five ordinary ones.','/product-color-trio.png','Three Aura Nord square scarves folded side by side in sage, cocoa and pearl','["arctic-pearl-silk", "dune-modal", "cocoa-air"]','studio@auranord.se',1,'2026-08-28T09:00:00.000Z','2026-08-28T09:00:00.000Z','2026-08-28T09:00:00.000Z')
ON CONFLICT(slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO blog_posts(slug,title,excerpt,body,cover_image,cover_alt,related_products,author,published,published_at,created_at,updated_at)
VALUES('silk-modal-or-chiffon','Silk, modal or chiffon: choosing the right fall','Three fabrics, three ways of moving. A short guide to which one suits the day you are dressing for.','Fabric decides more than colour does. Two scarves in the same shade will sit completely differently depending on what they are woven from, so it is worth knowing what you are reaching for.

Silk has weight and lustre. It falls in long, liquid folds and holds a knot without stiffening, which is why it drapes so well across a shoulder. It has a soft grip against itself, so a tie stays where you put it. Reserve it for the days you want the piece to be the outfit.

Modal is the everyday choice. Spun from beech pulp, it is matte, breathable and forgiving, and it keeps its shape through a full day of being adjusted. If you wrap and re-wrap on the move, this is the fabric that tolerates it.

Chiffon is air. It is the lightest of the three and the most transparent, which makes it the one to layer. In warm weather it is the only thing that does not feel like an extra garment.

A useful rule: silk for occasion, modal for routine, chiffon for heat. Most wardrobes want one of each rather than three of the same.','/products-neutrals.png','Aura Nord scarves in neutral tones laid flat to show the difference in weave and drape','["arctic-pearl-silk", "dune-modal", "aurora-burgundy"]','studio@auranord.se',1,'2026-08-14T09:00:00.000Z','2026-08-14T09:00:00.000Z','2026-08-14T09:00:00.000Z')
ON CONFLICT(slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO blog_posts(slug,title,excerpt,body,cover_image,cover_alt,related_products,author,published,published_at,created_at,updated_at)
VALUES('the-ready-turban','The ready turban, and why it needs no practice','A finished shape, sewn once so you never have to tie it. What a pre-tied turban solves, and when to choose one.','A turban tied from a length of fabric is a skill. It takes practice, it takes pins, and it comes undone at the least convenient moment. A ready turban removes all three problems by settling the shape at the sewing stage instead of on your head.

The form is fixed, so it sits identically every time. There is no fifteen minutes in front of a mirror before leaving, and no quiet adjusting through the afternoon. You put it on the way you put on a hat.

It also solves the volume question. A hand-tied wrap gains bulk with every pass of fabric; a sewn form places that volume deliberately, usually at the crown or in a single knot or bow, and leaves the rest clean.

Choose one when mornings are short, when you want the same silhouette twice, or when you are new to head coverings and want a result before you have the technique. Choose a length of fabric instead when the point is that no two days look alike.

Neither is more correct than the other. They answer different questions.','/product-sage-turban.png','An Aura Nord pre-tied turban in sage, shown from the side to show the sewn crown','["nord-sage-turban", "atelier-bow-turban"]','studio@auranord.se',1,'2026-07-31T09:00:00.000Z','2026-07-31T09:00:00.000Z','2026-07-31T09:00:00.000Z')
ON CONFLICT(slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO blog_posts(slug,title,excerpt,body,cover_image,cover_alt,related_products,author,published,published_at,created_at,updated_at)
VALUES('how-to-stop-a-scarf-slipping','How to stop a scarf slipping, without pins','Slipping is almost always a friction problem, not a tying problem. Four fixes, in the order worth trying them.','Most scarves that slide are not badly tied. They are tied correctly onto a surface that gives them nothing to hold, and the fix is friction rather than force.

Start underneath. A thin cotton or bamboo underscarf gives silk something to grip, and it does more for stability than any knot will. This alone solves the problem for most people.

Then look at the fabric. Silk and chiffon are slippery by nature and want a tuck rather than a knot: fold the end under itself and press it into the layer beneath, so the weight of the fabric holds it. Modal grips on its own and takes a knot happily.

Third, mind the tension. A wrap pulled tight sits on the smoothest part of the head and slides sooner. Slightly looser, with the weight sitting lower at the nape, actually stays put longer.

Last, consider the shape you have chosen. A long rectangle needs more securing than a square, and a square needs more than a pre-tied form. If you have tried the first three and still spend the day adjusting, the honest answer is that a ready turban will hold when nothing else does.

Pins are a fifth option. They work, and they also make holes in good fabric, which is why they belong at the end of this list rather than the start.','/editorial-hijab.png','A model wearing an Aura Nord scarf draped and tucked at the nape','["nordic-drape-instant-hijab", "dune-modal"]','studio@auranord.se',1,'2026-07-17T09:00:00.000Z','2026-07-17T09:00:00.000Z','2026-07-17T09:00:00.000Z')
ON CONFLICT(slug) DO NOTHING;
--> statement-breakpoint
INSERT INTO blog_posts(slug,title,excerpt,body,cover_image,cover_alt,related_products,author,published,published_at,created_at,updated_at)
VALUES('caring-for-silk','Caring for silk so it outlives the season','Silk is a protein fibre, closer to hair than to cotton. Treat it that way and a good scarf lasts for years.','Silk is spun protein, structurally closer to hair than to cotton, and almost everything about caring for it follows from that one fact.

Wash it cool and by hand. Lukewarm water, a few minutes, a drop of shampoo or a detergent made for wool. Hot water and ordinary biological powder break the fibre down, which is what turns lustre into dullness after a handful of washes.

Do not wring it. Press the water out between two towels, then dry flat and away from direct sun. Sunlight fades dye faster than washing does, and a radiator makes the fibre brittle.

Iron on the lowest setting, on the reverse, while the fabric is still slightly damp. If it has dried completely, lay a cotton cloth between the iron and the silk rather than spraying it, since water dropped onto dry silk can leave a ring.

Store it flat or loosely rolled, never on a wire hanger and never in a sealed plastic box. Silk needs air, and a folded scarf left creased for a year keeps the crease.

None of this takes long. Ten minutes of care every few months is the difference between a scarf that looks like an investment and one that looks like it was worn last summer.','/product-pearl-silk.png','Pearl-toned Aura Nord silk photographed close up to show its lustre','["arctic-pearl-silk", "aurora-burgundy"]','studio@auranord.se',1,'2026-07-03T09:00:00.000Z','2026-07-03T09:00:00.000Z','2026-07-03T09:00:00.000Z')
ON CONFLICT(slug) DO NOTHING;
