import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { adminAuditStatement, database } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { boundedText, isSameOriginPath, readJsonObject, slugify } from "../../../../lib/validation";
import { plainTextOf, sanitizeHtml } from "../../../../lib/blog";

async function authorizeAdmin(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return { ok: false as const, response: unsafe };
  return authorizeApiRequest(request, { requiredRole: "admin", returnTo: "/admin/blog" });
}

export async function POST(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  // A post body is the one long field in the admin: 40 KB is roughly 6000 words.
  const parsed = await readJsonObject(request, 40_960);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid post details" }, { status: 400 });
  }

  const title = boundedText(parsed.value.title, 140, 3);
  const excerpt = boundedText(parsed.value.excerpt ?? "", 280, 0);
  const submittedBody = boundedText(parsed.value.body, 40_000, 1);
  // Sanitize before the length check so markup cannot pad an empty post past it.
  const body = submittedBody ? sanitizeHtml(submittedBody) : "";
  if (!title || excerpt === null || plainTextOf(body).length < 20) {
    return NextResponse.json(
      { error: "A post needs a title and at least a paragraph of writing" },
      { status: 400 },
    );
  }

  // Covers are uploaded through /api/admin/upload, so the only shape accepted is
  // the same-origin path that endpoint hands back.
  const cover = typeof parsed.value.coverImage === "string" ? parsed.value.coverImage.trim() : "";
  if (cover && !isSameOriginPath(cover)) {
    return NextResponse.json({ error: "Upload the cover image again" }, { status: 400 });
  }

  // Alt text is what a screen reader and an image crawler read; a cover without
  // it is worse than no cover, so a described image is required once one exists.
  const coverAlt = boundedText(parsed.value.coverAlt ?? "", 160, 0);
  if (coverAlt === null || (cover && !coverAlt)) {
    return NextResponse.json(
      { error: "Describe the cover image so it can be read aloud and indexed" },
      { status: 400 },
    );
  }

  // Product slugs the post styles. Format is checked here; whether the product
  // still exists is settled at render time, so a deleted piece just drops out.
  const submittedCategories = Array.isArray(parsed.value.relatedCategories) ? parsed.value.relatedCategories : [];
  const categories = [...new Set(submittedCategories.filter((value): value is string => typeof value === "string").map((value) => value.trim()))];
  if (categories.length > 4 || categories.some((value) => !/^[a-z0-9-]{1,120}$/.test(value))) {
    return NextResponse.json({ error: "File the post under up to four categories" }, { status: 400 });
  }

  const seoTitle = boundedText(parsed.value.seoTitle ?? "", 70, 0);
  const seoDescription = boundedText(parsed.value.seoDescription ?? "", 200, 0);
  if (seoTitle === null || seoDescription === null) {
    return NextResponse.json(
      { error: "Keep the SEO title under 70 and the description under 200 characters" },
      { status: 400 },
    );
  }

  const submitted = Array.isArray(parsed.value.relatedProducts) ? parsed.value.relatedProducts : [];
  const related = [...new Set(submitted.filter((value): value is string => typeof value === "string").map((value) => value.trim()))];
  if (related.length > 6 || related.some((value) => !/^[a-z0-9-]{1,120}$/.test(value))) {
    return NextResponse.json({ error: "Pick up to six catalog pieces" }, { status: 400 });
  }

  // Editing keeps the original slug so published links never break on a retitle.
  const existingSlug = boundedText(parsed.value.slug ?? "", 120, 0) || "";
  const requestedSlug = slugify(boundedText(parsed.value.permalink ?? "", 120, 0) || "");
  const slug = existingSlug || requestedSlug || slugify(title);
  if (!slug) {
    return NextResponse.json({ error: "That title cannot be turned into a link" }, { status: 400 });
  }

  const published = parsed.value.published === true;
  const db = await database();
  if (!existingSlug) {
    const clash = await db.prepare("SELECT 1 FROM blog_posts WHERE slug=?").bind(slug).first();
    if (clash) {
      return NextResponse.json(
        { error: "A post already uses that link. Change the title or the permalink." },
        { status: 409 },
      );
    }
  }
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "INSERT INTO blog_posts(slug,title,excerpt,body,cover_image,cover_alt,related_products,related_categories,seo_title,seo_description,author,published,published_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title,excerpt=excluded.excerpt,body=excluded.body,cover_image=excluded.cover_image,cover_alt=excluded.cover_alt,related_products=excluded.related_products,related_categories=excluded.related_categories,seo_title=excluded.seo_title,seo_description=excluded.seo_description,published=excluded.published,published_at=COALESCE(blog_posts.published_at,excluded.published_at),updated_at=excluded.updated_at",
      )
      .bind(
        slug,
        title,
        excerpt,
        body,
        cover || null,
        coverAlt,
        related.length ? JSON.stringify(related) : null,
        categories.length ? JSON.stringify(categories) : null,
        seoTitle,
        seoDescription,
        authorization.user.email,
        published,
        published ? now : null,
        now,
        now,
      ),
    adminAuditStatement(db, authorization.user.email, "blog.post.upsert", slug, now),
  ]);

  return NextResponse.json(
    { ok: true, slug },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function DELETE(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
  if (!slug) {
    return NextResponse.json({ error: "A post slug is required" }, { status: 400 });
  }

  const db = await database();
  const post = await db.prepare("SELECT id FROM blog_posts WHERE slug=?").bind(slug).first();
  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  await db.batch([
    db.prepare("DELETE FROM blog_posts WHERE slug=?").bind(slug),
    adminAuditStatement(db, authorization.user.email, "blog.post.delete", slug, now),
  ]);

  return NextResponse.json(
    { ok: true, slug },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
