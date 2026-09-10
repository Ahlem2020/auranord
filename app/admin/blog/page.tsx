import Link from "next/link";
import { AdminDeleteButton } from "../../components/admin-actions";
import { listBlogPosts } from "../../../lib/store-db";
import { readingMinutes, wordCount } from "../../../lib/blog";
export const dynamic="force-dynamic";
export default async function BlogPage(){const posts=await listBlogPosts();const live=posts.filter(post=>post.published).length;
return <><header className="admin-page-head compact"><div><p className="overline">Editorial</p><h1>Blog</h1><p>Write the journal that sits alongside the collection. Drafts stay invisible until you publish them.</p></div><Link className="admin-primary" href="/admin/blog/new">New post</Link></header>
<section className="admin-summary-strip"><span><b>{posts.length}</b> posts</span><span><b>{live}</b> published</span><span><b>{posts.length-live}</b> drafts</span><span><b>{posts.reduce((total,post)=>total+wordCount(post.body),0).toLocaleString("en-GB")}</b> words written</span></section>
<section className="admin-panel"><div className="panel-head"><div><p className="overline">Library</p><h2>All posts</h2></div><span>{posts.length} posts</span></div>
<div className="admin-blog-list">{posts.map(post=><article key={post.slug}><span className="blog-thumb" style={post.coverImage?{backgroundImage:`url(${post.coverImage})`}:undefined} role={post.coverAlt?"img":undefined} aria-label={post.coverAlt||undefined}/><div><h3>{post.title}</h3><p>{post.excerpt||"No excerpt yet"}</p><small>/blog/{post.slug} · {readingMinutes(post.body)} min read · {post.relatedProducts.length} linked {post.relatedProducts.length===1?"piece":"pieces"} · {new Date(post.publishedAt||post.updatedAt).toLocaleDateString("en-GB")}</small></div><i className={post.published?"status confirmed":"status"}>{post.published?"Published":"Draft"}</i><Link className="admin-row-action" href={`/admin/blog/${encodeURIComponent(post.slug)}`}>Edit →</Link><AdminDeleteButton url={`/api/admin/blog?slug=${encodeURIComponent(post.slug)}`} confirmText={`Delete “${post.title}”?`} label="Delete"/></article>)}
{posts.length===0&&<p className="admin-footnote">No posts yet. <Link href="/admin/blog/new">Write the first one →</Link></p>}</div></section></>}
