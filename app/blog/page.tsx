import type{Metadata}from"next";import Link from"next/link";import{StoreHeader}from"../components/store-header";import{StoreFooter}from"../components/store-footer";import{getProductCategories,getPublishedPosts}from"../../lib/store-db";import{metaDescription,readingMinutes}from"../../lib/blog";import{jsonLd}from"../../lib/json-ld";import{SITE_URL}from"../../lib/site";
export const dynamic="force-dynamic";
const DESCRIPTION="Styling notes, fabric stories and the thinking behind Aura Nord scarves, hijabs and turbans.";

// The filtered view is a real page — its own title and canonical — so a reader
// who lands on "Silk Scarves" from search gets that list, not the whole blog.
export async function generateMetadata({searchParams}:{searchParams:Promise<{category?:string}>}):Promise<Metadata>{const{category}=await searchParams;const named=category?(await getProductCategories()).find(entry=>entry.slug===category):undefined;
if(!named)return{title:"Blog",description:DESCRIPTION,alternates:{canonical:"/blog",types:{"application/rss+xml":`${SITE_URL}/blog/rss.xml`}},openGraph:{title:"Aura Nord Blog",description:DESCRIPTION,url:"/blog",type:"website"}};
const description=`Styling notes and fabric stories about ${named.name.toLowerCase()} from Aura Nord.`;
const filled=(await getPublishedPosts()).some(post=>post.relatedCategories.includes(named.slug));
return{title:`${named.name} — Blog`,description,alternates:{canonical:`/blog?category=${named.slug}`},...(filled?{}:{robots:{index:false,follow:true}}),openGraph:{title:`${named.name} · Aura Nord Blog`,description,url:`/blog?category=${named.slug}`,type:"website"}}}

const longDate=(value:string|null)=>value?new Date(value).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"}):"";

export default async function BlogIndex({searchParams}:{searchParams:Promise<{category?:string}>}){const[{category},everyPost,allCategories]=await Promise.all([searchParams,getPublishedPosts(),getProductCategories()]);
// Only categories that actually have a post are worth offering as a filter.
const used=new Set(everyPost.flatMap(post=>post.relatedCategories));
const categories=allCategories.filter(entry=>used.has(entry.slug));
// Resolve against every category, not just the ones with posts, or an empty
// category would silently render the whole blog under its name.
const active=category?allCategories.find(entry=>entry.slug===category):undefined;
const posts=active?everyPost.filter(post=>post.relatedCategories.includes(active.slug)):everyPost;
const[lead,...rest]=posts;
const graph={"@context":"https://schema.org","@type":"Blog",name:active?`Aura Nord Blog — ${active.name}`:"Aura Nord Blog",description:DESCRIPTION,url:`${SITE_URL}/blog${active?`?category=${active.slug}`:""}`,publisher:{"@type":"Organization",name:"Aura Nord",url:SITE_URL},blogPost:posts.slice(0,10).map(post=>({"@type":"BlogPosting",headline:post.title.slice(0,110),url:`${SITE_URL}/blog/${post.slug}`,datePublished:post.publishedAt??undefined,description:metaDescription(post)}))};
return <main className="site-shell aura-site"><StoreHeader/>
{posts.length>0&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(graph)}}/>}
<section className="shop-hero"><p className="overline">{active?`Blog · ${active.name}`:"Aura Nord blog"}</p><h1>{active?<>Notes on <em>{active.name.toLowerCase()}</em></>:<>Notes on <em>wearing it</em></>}</h1><p>{active?active.description||DESCRIPTION:DESCRIPTION}</p>{active&&<Link className="aura-text-link" href={`/collections/${active.slug}`}>Shop {active.name} ↗</Link>}</section>
{categories.length>0&&<nav className="blog-filters" aria-label="Blog categories"><Link href="/blog" className={active?"":"active"} aria-current={active?undefined:"page"}>All posts</Link>{categories.map(entry=><Link key={entry.slug} href={`/blog?category=${entry.slug}`} className={active?.slug===entry.slug?"active":""} aria-current={active?.slug===entry.slug?"page":undefined}>{entry.name}</Link>)}</nav>}
{posts.length===0?<section className="blog-empty"><h2>{active?`Nothing filed under ${active.name} yet.`:"The first entry is on its way."}</h2><p>{active?"Other posts are waiting in the rest of the blog.":"Nothing published yet — the blog opens with the next collection."}</p><Link className="aura-button dark" href={active?"/blog":"/shop"}>{active?"All posts":"Explore the collection"}</Link></section>:<>
<Link className="blog-lead" href={`/blog/${lead.slug}`}><div className="blog-lead-image" style={lead.coverImage?{backgroundImage:`url(${lead.coverImage})`}:undefined} role={lead.coverAlt?"img":undefined} aria-label={lead.coverAlt||undefined}/><div><p className="overline">Latest</p><h2>{lead.title}</h2><p>{lead.excerpt}</p><span>{longDate(lead.publishedAt)} · {readingMinutes(lead.body)} min read · Read the piece ↗</span></div></Link>
{rest.length>0&&<section className="blog-grid">{rest.map(post=><Link key={post.slug} className="blog-card" href={`/blog/${post.slug}`}><div className="blog-card-image" style={post.coverImage?{backgroundImage:`url(${post.coverImage})`}:undefined} role={post.coverAlt?"img":undefined} aria-label={post.coverAlt||undefined}/><small>{longDate(post.publishedAt)} · {readingMinutes(post.body)} min</small><h3>{post.title}</h3><p>{post.excerpt}</p></Link>)}</section>}
</>}<StoreFooter/></main>}
