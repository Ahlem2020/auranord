import { AdminPromoManager } from "../../components/admin-promo-manager";
import { listPromoCodes } from "../../../lib/store-db";
export const dynamic="force-dynamic";

export default async function PromosPage(){
  const promos=await listPromoCodes();
  const live=promos.filter(p=>p.state==="live").length;
  const redemptions=promos.reduce((sum,p)=>sum+p.usedCount,0);
  return <>
    <header className="admin-page-head compact"><div><p className="overline">Discounts</p><h1>Promo codes</h1><p>Percentage or fixed discounts, each with its own expiry and use limit.</p></div></header>
    <section className="admin-kpis">
      <article><span>Codes</span><strong>{promos.length}</strong><small>{live} accepted right now</small></article>
      <article><span>Redemptions</span><strong>{redemptions}</strong><small>across every code</small></article>
      <article><span>Dated</span><strong>{promos.filter(p=>p.expiresAt).length}</strong><small>codes with an end date</small></article>
      <article><span>Capped</span><strong>{promos.filter(p=>p.maxUses>0).length}</strong><small>codes with a use limit</small></article>
    </section>
    <AdminPromoManager promos={promos}/>
  </>;
}
