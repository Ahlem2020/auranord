"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadImage } from "../../lib/compress-image";
import { postHtml, readingMinutes, wordCount } from "../../lib/blog";
import { slugify } from "../../lib/validation";
import type { BlogPost } from "../../lib/store-db";

type CatalogPiece = { slug: string; name: string; collection: string };
type Category = { slug: string; name: string };

// Wrap the selection, or drop a placeholder when nothing is selected. Plain
// textarea surgery: a contenteditable rich-text surface would mean owning
// paste sanitising, undo and selection restoration for no extra capability.
const TOOLS = [
  { label: "H2", title: "Heading", wrap: ["<h2>", "</h2>"], placeholder: "Section heading" },
  { label: "H3", title: "Subheading", wrap: ["<h3>", "</h3>"], placeholder: "Subheading" },
  { label: "B", title: "Bold", wrap: ["<strong>", "</strong>"], placeholder: "bold text" },
  { label: "I", title: "Italic", wrap: ["<em>", "</em>"], placeholder: "italic text" },
  { label: "Link", title: "Link", wrap: ['<a href="/shop">', "</a>"], placeholder: "link text" },
  { label: "List", title: "Bulleted list", wrap: ["<ul>\n  <li>", "</li>\n</ul>"], placeholder: "First item" },
  { label: "Quote", title: "Quote", wrap: ["<blockquote>", "</blockquote>"], placeholder: "Quoted line" },
  { label: "¶", title: "Paragraph", wrap: ["<p>", "</p>"], placeholder: "Paragraph text" },
] as const;

export function AdminBlogForm({ post, products, categories }: { post?: BlogPost; products: CatalogPiece[]; categories: Category[] }) {
  const [cover, setCover] = useState(post?.coverImage || "");
  const [related, setRelated] = useState<string[]>(post?.relatedProducts ?? []);
  const [filed, setFiled] = useState<string[]>(post?.relatedCategories ?? []);
  const [title, setTitle] = useState(post?.title || "");
  const [permalink, setPermalink] = useState(post?.slug || "");
  const [body, setBody] = useState(post?.body || "");
  const [published, setPublished] = useState(Boolean(post?.published));
  const [preview, setPreview] = useState(false);
  const [editingLink, setEditingLink] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  const slug = permalink.trim() ? slugify(permalink) : slugify(title);
  const words = wordCount(body);

  function applyTool(tool: (typeof TOOLS)[number]) {
    const field = editor.current;
    if (!field) return;
    const { selectionStart: from, selectionEnd: to } = field;
    const selected = body.slice(from, to) || tool.placeholder;
    const next = `${body.slice(0, from)}${tool.wrap[0]}${selected}${tool.wrap[1]}${body.slice(to)}`;
    setBody(next);
    // Put the caret around the wrapped text so typing replaces the placeholder.
    const start = from + tool.wrap[0].length;
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start, start + selected.length);
    });
  }

  async function pickCover(files: FileList | File[]) {
    const file = Array.from(files)[0];
    if (!file) return;
    setUploading(true);
    try {
      setCover(await uploadImage(file));
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not upload the cover");
    }
    setUploading(false);
  }

  async function submit(form: FormData) {
    setSaving(true);
    setMessage("Saving…");
    const response = await fetch("/api/admin/blog", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        slug: post?.slug ?? "",
        permalink,
        title,
        excerpt: form.get("excerpt"),
        body,
        coverImage: cover,
        coverAlt: form.get("coverAlt"),
        seoTitle: form.get("seoTitle"),
        seoDescription: form.get("seoDescription"),
        relatedProducts: related,
        relatedCategories: filed,
        published,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; slug?: string };
    setSaving(false);
    if (!response.ok) return setMessage(data.error || "Could not save the post");
    setMessage("Saved.");
    // A new post becomes an existing one: land on its own editor URL.
    if (!post && data.slug) return router.replace(`/admin/blog/${encodeURIComponent(data.slug)}`);
    router.refresh();
  }

  return <form action={submit} className="blog-editor">
    <div className="blog-editor-main">
      <label className="editor-title"><span className="sr-only">Post title</span>
        <input name="title" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={140} placeholder="Add title" autoComplete="off"/>
      </label>
      <p className="editor-permalink">Permalink: <code>/blog/{slug || "…"}</code>
        {post
          ? <em> · fixed once published, so live links keep working</em>
          : editingLink
            ? <input className="editor-permalink-input" value={permalink} onChange={(event) => setPermalink(event.target.value)} onBlur={() => setEditingLink(false)} placeholder={slugify(title)} aria-label="Permalink" autoFocus/>
            : <button type="button" onClick={() => { setPermalink(permalink || slugify(title)); setEditingLink(true); }}>Edit</button>}
      </p>

      <div className="editor-toolbar" role="toolbar" aria-label="Formatting">
        {TOOLS.map((tool) => <button key={tool.label} type="button" title={tool.title} onClick={() => applyTool(tool)} disabled={preview}>{tool.label}</button>)}
        <button type="button" className={preview ? "active" : ""} onClick={() => setPreview(!preview)} aria-pressed={preview}>{preview ? "Edit" : "Preview"}</button>
      </div>

      {preview
        ? <div className="editor-preview blog-prose" dangerouslySetInnerHTML={{ __html: postHtml(body) }}/>
        : <textarea ref={editor} className="editor-body" value={body} onChange={(event) => setBody(event.target.value)} rows={22} maxLength={40000} spellCheck placeholder={"<p>Write the post here.</p>\n\n<h2>A section</h2>\n<p>HTML is allowed — headings, lists, links, quotes and images.</p>"}/>}

      <p className="editor-count">{words} words · {readingMinutes(body)} min read · headings, lists, links, quotes and images are kept; scripts and styles are stripped on save</p>

      <label className="editor-field">Excerpt<textarea name="excerpt" rows={2} maxLength={280} placeholder="One line for the blog grid, the carousel and search results" defaultValue={post?.excerpt || ""}/></label>

      <section className="editor-seo">
        <h2>Search appearance</h2>
        <p className="editor-note">How the post reads in a search result. Leave empty to use the title and excerpt.</p>
        <div className="editor-seo-fields">
          <label className="editor-field">SEO title<input name="seoTitle" maxLength={70} placeholder={title || "Post title"} defaultValue={post?.seoTitle || ""}/></label>
          <label className="editor-field">Meta description<textarea name="seoDescription" rows={2} maxLength={200} placeholder="What a search result should say about this post" defaultValue={post?.seoDescription || ""}/></label>
        </div>
      </section>
    </div>

    <aside className="blog-editor-side">
      <section className="editor-box">
        <h2>Publish</h2>
        <label className="editor-status"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)}/><span>{published ? "Published — visible to everyone" : "Draft — only you can see it"}</span></label>
        {post?.publishedAt && <p className="editor-note">First published {new Date(post.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>}
        <div className="editor-actions">
          <button className="admin-primary" disabled={saving || uploading}>{saving ? "Saving…" : post ? "Update post" : "Create post"}</button>
          {post?.published && <a className="admin-secondary" href={`/blog/${post.slug}`} target="_blank" rel="noreferrer">View ↗</a>}
        </div>
        {message && <p className="admin-form-message">{message}</p>}
      </section>

      <section className="editor-box">
        <h2>Cover image</h2>
        <button type="button" className="variant-thumb editor-cover" style={cover ? { backgroundImage: `url(${cover})` } : undefined} onClick={() => fileInput.current?.click()} title={cover ? "Replace cover" : "Add cover"}>{uploading ? "…" : cover ? "" : "+"}</button>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={(event) => { if (event.target.files) pickCover(event.target.files); event.target.value = ""; }}/>
        <label className="editor-field">Description<input name="coverAlt" maxLength={160} required={Boolean(cover)} placeholder="A sage silk scarf tied as a headwrap" defaultValue={post?.coverAlt || ""}/></label>
        {cover && <button type="button" className="admin-danger editor-remove" onClick={() => setCover("")}>Remove cover</button>}
      </section>

      <section className="editor-box">
        <h2>Categories</h2>
        <p className="editor-note">The same categories the shop uses, so a reader can go from the post to the right part of the catalog. Up to four.</p>
        <div className="editor-pieces">{categories.map((category) => {
          const picked = filed.includes(category.slug);
          return <label key={category.slug} className={picked ? "picked" : ""}>
            <input type="checkbox" checked={picked} disabled={!picked && filed.length >= 4} onChange={() => setFiled((current) => picked ? current.filter((value) => value !== category.slug) : [...current, category.slug])}/>
            <span>{category.name}</span>
          </label>;
        })}{categories.length === 0 && <p className="editor-note">No active categories yet.</p>}</div>
      </section>

      <section className="editor-box">
        <h2>Pieces in this story</h2>
        <p className="editor-note">Up to six. They appear under the post, and the post appears on each product page.</p>
        <div className="editor-pieces">{products.map((product) => {
          const picked = related.includes(product.slug);
          return <label key={product.slug} className={picked ? "picked" : ""}>
            <input type="checkbox" checked={picked} disabled={!picked && related.length >= 6} onChange={() => setRelated((current) => picked ? current.filter((value) => value !== product.slug) : [...current, product.slug])}/>
            <span>{product.name}<small>{product.collection}</small></span>
          </label>;
        })}{products.length === 0 && <p className="editor-note">No published products to link yet.</p>}</div>
      </section>

    </aside>
  </form>;
}
