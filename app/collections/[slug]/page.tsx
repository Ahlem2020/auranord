import type { Metadata } from "next"; import Link from "next/link"; import { notFound } from "next/navigation"; import { cookies } from "next/headers"; import { SITE_URL } from "../../../lib/site"; import { jsonLd } from "../../../lib/json-ld"; import { StoreHeader } from "../../components/store-header"; import { StoreFooter } from "../../components/store-footer"; import { PriceTag } from "../../components/price-tag"; import { getProductCategories, getPublishedPosts, getPublishedProducts, getStoreSettings } from "../../../lib/store-db"; import { dict, LANG_COOKIE, pickLang } from "../../../lib/i18n"; import type { Product } from "../../../lib/catalog";
export const dynamic = "force-dynamic";

// A category is a landing page, not a filter: its own URL, its own H1, its own
// description edited in the admin, and real links to every piece on it. The
// /shop filters stay client-side view state and canonicalise to /shop.
const PAGE_SIZE = 24;

async function loadCategory(slug: string) { const [categories, products] = await Promise.all([getProductCategories(), getPublishedProducts()]); const category = categories.find(entry => entry.slug === slug && entry.active); if (!category) return null; const items = products.filter(product => product.collection.toLowerCase() === category.name.toLowerCase()); return { category, items, siblings: categories.filter(entry => entry.active && entry.slug !== slug && entry.productCount > 0) } }

const pageNumber = (raw: string | undefined, total: number) => { const parsed = Number(raw); const pages = Math.max(1, Math.ceil(total / PAGE_SIZE)); return { page: Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= pages ? parsed : 1, pages } };

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }): Promise<Metadata> {
    const [{ slug }, { page: rawPage }] = await Promise.all([params, searchParams]); const found = await loadCategory(slug);
    if (!found) return { title: "Collection not found", robots: { index: false, follow: true } };
    const { category, items } = found; const { page, pages } = pageNumber(rawPage, items.length);
    // Each page of a paginated category canonicalises to itself: pointing page two
    // at page one hides everything that only appears on page two.
    const path = page > 1 ? `/collections/${category.slug}?page=${page}` : `/collections/${category.slug}`;
    const suffix = page > 1 ? ` — page ${page} of ${pages}` : "";
    const description = category.description?.trim() || `${category.name} from Aura Nord: ${items.length} pieces in silk, modal and chiffon, delivered across Sweden with PostNord.`;
    return { title: `${category.name}${suffix}`, description, alternates: { canonical: path }, openGraph: { title: `${category.name} · Aura Nord`, description, url: path, type: "website", images: items[0] ? [new URL(items[0].image, SITE_URL).toString()] : undefined }, twitter: { card: "summary_large_image", title: `${category.name} · Aura Nord`, description, images: items[0] ? [new URL(items[0].image, SITE_URL).toString()] : undefined } }
}

function card(product: Product, currency: Awaited<ReturnType<typeof getStoreSettings>>, newLabel: string) {
    return <article className="shop-product aura-product" key={product.id}><Link href={`/shop/${product.slug}`}><div className="shop-product-image" style={{ backgroundImage: `url(${product.image})`, backgroundPosition: product.position }} role="img" aria-label={`${product.name} in ${product.color}`}>{product.discountPercent > 0 ? <span className="sale-chip">−{product.discountPercent}%</span> : product.badge && <span>{product.badge}</span>}<small className="rating">{product.ratingCount ? `★ ${product.rating.toFixed(1)}` : newLabel}</small></div></Link><div className="product-meta"><div><small>{product.collection} · {product.color}</small><h3><Link href={`/shop/${product.slug}`}>{product.name}</Link></h3><p>{product.material}</p></div><strong><PriceTag product={product} currency={currency} /></strong></div></article>
}

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
    const [{ slug }, { page: rawPage }] = await Promise.all([params, searchParams]);
    const found = await loadCategory(slug); if (!found) notFound();
    const { category, items, siblings } = found;
    const [currency, cookieStore, posts] = await Promise.all([getStoreSettings(), cookies(), getPublishedPosts()]);
    const t = dict[pickLang(cookieStore.get(LANG_COOKIE)?.value)];
    const { page, pages } = pageNumber(rawPage, items.length);
    const shown = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const related = posts.filter(post => post.relatedCategories.includes(category.slug)).slice(0, 3);
    const url = (n: number) => n > 1 ? `/collections/${category.slug}?page=${n}` : `/collections/${category.slug}`;
    const graph = {
        "@context": "https://schema.org", "@graph": [
            {
                "@type": "CollectionPage", "@id": `${SITE_URL}${url(page)}#collection`, name: category.name, description: category.description || undefined, url: `${SITE_URL}${url(page)}`, isPartOf: { "@id": `${SITE_URL}/#website` },
                mainEntity: { "@type": "ItemList", numberOfItems: items.length, itemListElement: shown.map((product, index) => ({ "@type": "ListItem", position: (page - 1) * PAGE_SIZE + index + 1, url: `${SITE_URL}/shop/${product.slug}`, name: product.name })) }
            },
            { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: SITE_URL }, { "@type": "ListItem", position: 2, name: "Shop", item: `${SITE_URL}/shop` }, { "@type": "ListItem", position: 3, name: category.name, item: `${SITE_URL}/collections/${category.slug}` }] }]
    };

    return <main className="site-shell aura-site"><StoreHeader />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(graph) }} />
        <nav className="blog-crumbs collection-crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/shop">Shop</Link><span aria-hidden="true">/</span><span aria-current="page">{category.name}</span></nav>
        <section className="shop-hero"><p className="overline">Aura Nord collection</p><h1>{category.name}</h1>{category.description && <p>{category.description}</p>}<p className="collection-count">{items.length} {items.length === 1 ? "piece" : "pieces"}{pages > 1 && <> · page {page} of {pages}</>}</p></section>
        {siblings.length > 0 && <nav className="collection-siblings" aria-label="Other collections">{siblings.map(entry => <Link key={entry.slug} href={`/collections/${entry.slug}`}>{entry.name}</Link>)}<Link href="/shop">All pieces</Link></nav>}
        {shown.length === 0 ? <section className="blog-empty"><h2>Nothing in this collection yet.</h2><p>The rest of the catalogue is a click away.</p><Link className="aura-button dark" href="/shop">Shop everything</Link></section>
            : <section className="shop-grid">{shown.map(product => card(product, currency, t.newLabel))}</section>}
        {pages > 1 && <nav className="collection-pagination" aria-label="Pagination">{page > 1 && <Link rel="prev" href={url(page - 1)}>← Previous</Link>}{Array.from({ length: pages }, (_, index) => index + 1).map(number => <Link key={number} href={url(number)} aria-current={number === page ? "page" : undefined} className={number === page ? "active" : ""}>{number}</Link>)}{page < pages && <Link rel="next" href={url(page + 1)}>Next →</Link>}</nav>}
        {related.length > 0 && <section className="blog-more"><div className="section-head"><div><p className="overline">Styling notes</p><h2>How to wear {category.name.toLowerCase()}</h2></div></div><div className="blog-grid">{related.map(post => <Link key={post.slug} className="blog-card" href={`/blog/${post.slug}`}><div className="blog-card-image" style={post.coverImage ? { backgroundImage: `url(${post.coverImage})` } : undefined} role={post.coverAlt ? "img" : undefined} aria-label={post.coverAlt || undefined} /><h3>{post.title}</h3><p>{post.excerpt}</p></Link>)}</div></section>}
        <StoreFooter /></main>
}
