import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminBlogForm } from "../../../components/admin-blog-form";
import { editorData } from "../editor-data";
export const dynamic="force-dynamic";
// Editing a post reads as /admin/blog/<slug>. Creating one stays on
// /admin/blog/new — a static segment wins over this dynamic one in Next.
export default async function EditPostPage({params}:{params:Promise<{slug:string}>}){const{slug}=await params;const{posts,products,categories}=await editorData();const post=posts.find(entry=>entry.slug===slug);if(!post)notFound();
return <><header className="admin-page-head compact"><div><p className="overline">Editorial</p><h1>Edit post</h1><p>Last saved {new Date(post.updatedAt).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}</p></div><div className="admin-head-actions">{post.published&&<a className="admin-secondary" href={`/blog/${post.slug}`} target="_blank" rel="noreferrer">View post ↗</a>}<Link className="admin-secondary" href="/admin/blog">Back to posts</Link></div></header><AdminBlogForm post={post} products={products} categories={categories}/></>}
