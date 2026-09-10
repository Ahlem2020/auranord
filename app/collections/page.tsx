import type{Metadata}from"next";import Link from"next/link";import{SITE_URL}from"../../lib/site";import{jsonLd}from"../../lib/json-ld";import{StoreHeader}from"../components/store-header";import{StoreFooter}from"../components/store-footer";import{getProductCategories,getPublishedProducts}from"../../lib/store-db";
export const dynamic="force-dynamic";
const DESCRIPTION="Silk scarves, everyday modal, air chiffon, modern hijabs and pre-tied turbans — every Aura Nord collection in one place.";
export const metadata:Metadata={title:"Collections",description:DESCRIPTION,alternates:{canonical:"/collections"},openGraph:{title:"Collections · Aura Nord",description:DESCRIPTION,url:"/collections",type:"website"}};

// A hub page: one crawlable link per collection, so every category is reachable
// from the footer in a single hop rather than only through a client-side filter.
export default async function CollectionsIndex(){const[categories,products]=await Promise.all([getProductCategories(),getPublishedProducts()]);
const active=categories.filter(entry=>entry.active);
const cover=(name:string)=>products.find(product=>product.collection.toLowerCase()===name.toLowerCase());
const graph={"@context":"https://schema.org","@type":"CollectionPage",name:"Collections",description:DESCRIPTION,url:`${SITE_URL}/collections`,isPartOf:{"@id":`${SITE_URL}/#website`},mainEntity:{"@type":"ItemList",numberOfItems:active.length,itemListElement:active.map((entry,index)=>({"@type":"ListItem",position:index+1,url:`${SITE_URL}/collections/${entry.slug}`,name:entry.name}))}};
return <main className="site-shell aura-site"><StoreHeader/>
<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(graph)}}/>
<nav className="blog-crumbs collection-crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Collections</span></nav>
<section className="shop-hero"><p className="overline">Aura Nord</p><h1>Collections</h1><p>{DESCRIPTION}</p></section>
<section className="collection-index">{active.map(entry=>{const piece=cover(entry.name);return <Link key={entry.slug} className="collection-tile" href={`/collections/${entry.slug}`}><div className="collection-tile-image" style={piece?{backgroundImage:`url(${piece.image})`,backgroundPosition:piece.position}:undefined} role="img" aria-label={`${entry.name} collection`}/><div><h2>{entry.name}</h2><p>{entry.description||`${entry.productCount} pieces`}</p><span>{entry.productCount} {entry.productCount===1?"piece":"pieces"} →</span></div></Link>})}</section>
<StoreFooter/></main>}
