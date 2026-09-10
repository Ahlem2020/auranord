import Link from "next/link";
import { formatMoney } from "../../lib/catalog";
import { database, getStorefrontProducts, getStoreSettings } from "../../lib/store-db";

export const dynamic = "force-dynamic";
type RecentOrder = { id: string; customer_name: string; status: string; total: number; created_at: string };

export default async function AdminOverview() {
  const db = await database();
  const [summary, customers, payments, recent, products, settings] = await Promise.all([
    // "Lifetime confirmed value" means confirmed: unpaid and cancelled orders
    // are not money in the account
    db.prepare("SELECT COUNT(*) count,COALESCE(SUM(CASE WHEN status NOT IN ('awaiting_payment','cancelled') THEN total END),0) revenue FROM orders").first(),
    db.prepare("SELECT COUNT(*) count FROM customers WHERE role='client'").first(),
    db.prepare("SELECT COUNT(*) count FROM payments WHERE status IN ('pending','awaiting_transfer')").first(),
    db.prepare("SELECT id,customer_name,status,total,created_at FROM orders ORDER BY created_at DESC LIMIT 6").all(),
    getStorefrontProducts(), getStoreSettings(),
  ]);
  const orderSummary = summary as { count?: number; revenue?: number } | null;
  const customerSummary = customers as { count?: number } | null;
  const paymentSummary = payments as { count?: number } | null;
  const rows = recent.results as unknown as RecentOrder[];
  const lowStock = products.filter((product) => product.stock < 10).length;
  return <>
    <header className="admin-page-head"><div><p className="overline">Operations overview</p><h1>Good decisions,<br/><em>at a glance.</em></h1></div><div className="admin-head-actions"><Link className="admin-secondary" href="/shop">View storefront ↗</Link><Link className="admin-primary" href="/admin/products/new">Add product</Link></div></header>
    <section className="admin-kpis">
      <article><span>Revenue</span><strong>{formatMoney(Number(orderSummary?.revenue || 0),settings)}</strong><small>Lifetime confirmed value</small></article>
      <article><span>Orders</span><strong>{Number(orderSummary?.count || 0)}</strong><small>Client and guest checkout</small></article>
      <article><span>Clients</span><strong>{Number(customerSummary?.count || 0)}</strong><small>Registered customer profiles</small></article>
      <article><span>Attention</span><strong>{lowStock + Number(paymentSummary?.count || 0)}</strong><small>{lowStock} low stock · {Number(paymentSummary?.count || 0)} open payments</small></article>
    </section>
    <section className="admin-module-grid">
      <Link href="/admin/products"><small>Catalog</small><h2>{products.length} products</h2><p>Product stories, media, colors, personalization and inventory.</p><span>Open products →</span></Link>
      <Link href="/admin/orders"><small>Fulfilment</small><h2>{Number(orderSummary?.count || 0)} orders</h2><p>Customer orders, channels, totals and delivery status.</p><span>Open orders →</span></Link>
      <Link href="/admin/payments"><small>Finance</small><h2>{Number(paymentSummary?.count || 0)} open</h2><p>Cash-on-delivery and bank-transfer payment records.</p><span>Open payments →</span></Link>
    </section>
    <section className="admin-panel admin-overview-table"><div className="panel-head"><div><p className="overline">Latest activity</p><h2>Recent orders</h2></div><Link href="/admin/orders">View all →</Link></div><div className="admin-data-table"><div className="admin-data-row admin-data-head"><span>Order</span><span>Client</span><span>Status</span><span>Placed</span><span>Total</span></div>{rows.map(order=><div className="admin-data-row" key={order.id}><strong>{order.id.slice(0,14)}…</strong><span>{order.customer_name}</span><span><i className={`status ${order.status}`}>{order.status}</i></span><span>{new Date(order.created_at).toLocaleDateString("en-GB")}</span><strong>{formatMoney(order.total,settings)}</strong></div>)}</div></section>
  </>;
}
