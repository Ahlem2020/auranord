import type{Metadata}from"next";import Link from"next/link";import{notFound}from"next/navigation";import{cookies}from"next/headers";import{SITE_URL}from"../../../lib/site";import{StoreHeader}from"../../components/store-header";import{StoreFooter}from"../../components/store-footer";import{PriceTag}from"../../components/price-tag";import{Newsletter}from"../../components/newsletter";import{getProductCategories,getPublishedPost,getPublishedPosts,getPublishedProducts,getStoreSettings}from"../../../lib/store-db";import{metaDescription,postHtml,readingMinutes,wordCount}from"../../../lib/blog";import{jsonLd}from"../../../lib/json-ld";import{dict,LANG_COOKIE,pickLang}from"../../../lib/i18n";import{getCheckoutRules}from"../../../lib/store-db";
export const dynamic="force-dynamic";

const FALLBACK_OG="/og.png";
const absolute=(path:string)=>new URL(path,SITE_URL).toString();
const longDate=(value:string)=>new Date(value).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});

export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{const{slug}=await params;const post=await getPublishedPost(slug);if(!post)return{title:"Post not found",robots:{index:false,follow:true},openGraph:{images:[]},twitter:{images:[]}};
const description=metaDescription(post);const images=[absolute(post.coverImage||FALLBACK_OG)];
return{title:post.seoTitle||post.title,description,alternates:{canonical:`/blog/${post.slug}`},
openGraph:{title:post.title,description,images,url:`/blog/${post.slug}`,type:"article",siteName:"Aura Nord",publishedTime:post.publishedAt??undefined,modifiedTime:post.updatedAt},
twitter:{card:"summary_large_image",title:post.title,description,images}}}

export default async function BlogPostPage({params}:{params:Promise<{slug:string}>}){const{slug}=await params;const post=await getPublishedPost(slug);if(!post)notFound();
const[everyPost,catalog,allCategories,currency,rules,cookieStore]=await Promise.all([getPublishedPosts(),getPublishedProducts(),getProductCategories(),getStoreSettings(),getCheckoutRules(),cookies()]);
const filed=post.relatedCategories.map(slug=>allCategories.find(entry=>entry.slug===slug)).filter(entry=>entry!==undefined);
const lang=pickLang(cookieStore.get(LANG_COOKIE)?.value);const t=dict[lang];
const bodyHtml=postHtml(post.body);
const minutes=readingMinutes(post.body);
// Keep the admin's ordering, and drop anything unpublished or since deleted.
const linked=post.relatedProducts.map(productSlug=>catalog.find(product=>product.slug===productSlug)).filter(product=>product!==undefined);
const categoryNames=new Set(filed.map(entry=>entry.name.toLowerCase()));
const fromCategories=catalog.filter(product=>categoryNames.has(product.collection.toLowerCase())&&!linked.some(piece=>piece.slug===product.slug));
// Linked pieces first, then anything else from the same categories, then the
// rest of the catalog — an article always has something to sell alongside it.
const pieces=[...linked,...fromCategories,...catalog.filter(product=>!linked.includes(product)&&!fromCategories.includes(product))].slice(0,4);
const more=everyPost.filter(other=>other.slug!==post.slug).slice(0,3);
const description=metaDescription(post);
const graph={"@context":"https://schema.org","@graph":[
{"@type":"BlogPosting","@id":`${SITE_URL}/blog/${post.slug}#post`,headline:post.title.slice(0,110),description,datePublished:post.publishedAt??undefined,dateModified:post.updatedAt,wordCount:wordCount(post.body),timeRequired:`PT${minutes}M`,inLanguage:"en",...(filed.length?{articleSection:filed.map(entry=>entry.name),keywords:filed.map(entry=>entry.name).join(", ")}:{}),mainEntityOfPage:{"@type":"WebPage","@id":`${SITE_URL}/blog/${post.slug}`},author:{"@type":"Organization",name:"Aura Nord",url:SITE_URL},publisher:{"@type":"Organization",name:"Aura Nord",url:SITE_URL,logo:{"@type":"ImageObject",url:absolute("/favicon-512.png")}},image:[absolute(post.coverImage||FALLBACK_OG)],...(pieces.length?{mentions:pieces.map(product=>({"@type":"Product",name:product.name,url:absolute(`/shop/${product.slug}`)}))}:{})},
{"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Home",item:SITE_URL},{"@type":"ListItem",position:2,name:"Blog",item:`${SITE_URL}/blog`},{"@type":"ListItem",position:3,name:post.title,item:`${SITE_URL}/blog/${post.slug}`}]}]};

return <main className="site-shell aura-site"><StoreHeader/>
<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(graph)}}/>
<nav className="blog-crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/blog">Blog</Link><span aria-hidden="true">/</span><span aria-current="page">{post.title}</span></nav>
<div className="blog-layout"><article className="blog-article">
<header><p className="overline">Blog</p><h1>{post.title}</h1><p className="blog-meta">{post.publishedAt&&<><time dateTime={new Date(post.publishedAt).toISOString()}>{longDate(post.publishedAt)}</time><span aria-hidden="true"> · </span></>}{minutes} min read</p>{filed.length>0&&<p className="blog-tags">{filed.map(entry=><Link key={entry.slug} href={`/blog?category=${entry.slug}`}>{entry.name}</Link>)}</p>}</header>
{/* eslint-disable-next-line @next/next/no-img-element -- covers are arbitrary uploads served from the media route, which the image optimizer cannot fetch */}
{post.coverImage&&<img className="blog-article-image" src={post.coverImage} alt={post.coverAlt} width={1600} height={900} decoding="async"/>}
{post.excerpt&&<p className="blog-lead-in">{post.excerpt}</p>}
<div className="blog-prose" dangerouslySetInnerHTML={{__html:bodyHtml}}/>

<p className="blog-post-foot"><Link className="aura-text-link" href="/blog">← All posts</Link>{filed.length>0&&<Link className="aura-text-link" href={`/collections/${filed[0].slug}`}>Shop {filed[0].name} ↗</Link>}</p>
</article>
<aside className="blog-aside">
{pieces.length>0&&<section className="aside-shop"><p className="overline">{linked.length?"Wear the story":"From the collection"}</p><h2>{linked.length?"Pieces in this post":"Pieces to wear it with"}</h2><div className="aside-products">{pieces.map(product=><Link className="aside-product" href={`/shop/${product.slug}`} key={product.slug}><span className="aside-thumb" style={{backgroundImage:`url(${product.image})`,backgroundPosition:product.position}}>{product.discountPercent>0&&<i className="sale-chip">−{product.discountPercent}%</i>}</span><span className="aside-copy"><small>{product.collection}</small><b>{product.name}</b><strong><PriceTag product={product} currency={currency}/></strong><em>{product.stock>0?"Shop this piece →":t.soldOut}</em></span></Link>)}</div><Link className="aura-button dark aside-cta" href={filed.length?`/shop?category=${filed[0].slug}`:"/shop"}>{filed.length?`Shop ${filed[0].name}`:t.chooseFromCollection}</Link><ul className="aside-notes"><li>✓ {rules.freeDeliveryThreshold>0?`Free delivery over ${rules.freeDeliveryThreshold} SEK`:t.deliveryNote}</li><li>✓ {t.guestCheckout}</li><li>✓ {t.giftWrap}</li></ul></section>}
<section className="aside-join"><p className="overline">{t.joinList}</p><p className="aside-join-note">{t.joinListNote}</p><Newsletter lang={lang}/></section>
</aside>
</div>
{more.length>0&&<section className="blog-more"><div className="section-head"><div><p className="overline">Keep reading</p><h2>More from the blog</h2></div></div><div className="blog-grid">{more.map(other=><Link key={other.slug} className="blog-card" href={`/blog/${other.slug}`}><div className="blog-card-image" style={other.coverImage?{backgroundImage:`url(${other.coverImage})`}:undefined} role={other.coverAlt?"img":undefined} aria-label={other.coverAlt||undefined}/><small>{other.publishedAt?longDate(other.publishedAt):""} · {readingMinutes(other.body)} min</small><h3>{other.title}</h3><p>{other.excerpt}</p></Link>)}</div></section>}
<StoreFooter/></main>}
