import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminBlogForm } from "../../../components/admin-blog-form";
import { editorData } from "../editor-data";
export const dynamic="force-dynamic";
export default async function NewPostPage({searchParams}:{searchParams:Promise<{slug?:string}>}){const{slug}=await searchParams;
// Older links (and anything bookmarked) used ?slug= to edit; send them to the
// readable URL rather than serving the editor from two addresses.
if(slug)redirect(`/admin/blog/${encodeURIComponent(slug)}`);
const{products,categories}=await editorData();
return <><header className="admin-page-head compact"><div><p className="overline">Editorial</p><h1>New post</h1><p>Write the piece, link the products it styles, then publish when it reads right.</p></div><Link className="admin-secondary" href="/admin/blog">Back to posts</Link></header><AdminBlogForm products={products} categories={categories}/></>}
