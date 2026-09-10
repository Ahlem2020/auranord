import Link from "next/link";
import { requireAdmin } from "../../lib/auth";
import { ensureCustomer, getUnreadInboundCount } from "../../lib/store-db";
import { AnimatedLogo } from "../components/animated-logo";
import { AdminNavigation } from "../components/admin-navigation";
import { LogoutButton } from "../components/logout-button";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin("/admin");
  await ensureCustomer(user.email, user.fullName);
  const unreadEmail = await getUnreadInboundCount();
  return <main className="admin-shell aura-admin admin-pro-shell">
    <aside className="admin-nav admin-pro-nav">
      <Link className="admin-brand" href="/admin"><AnimatedLogo/><span>Aura Nord</span></Link>
      <p>Commerce workspace</p>
      <AdminNavigation unreadEmail={unreadEmail}/>
      <div className="admin-profile"><span className="admin-avatar">{user.displayName.slice(0,1).toUpperCase()}</span><div><b>{user.displayName}</b><small>Administrator</small></div><LogoutButton/></div>
    </aside>
    <section className="admin-main admin-workspace">{children}</section>
  </main>;
}
