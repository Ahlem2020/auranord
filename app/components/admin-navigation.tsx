"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const modules = [
  { href: "/admin", label: "Overview", mark: "OV" },
  { href: "/admin/products", label: "Products", mark: "PR" },
  { href: "/admin/categories", label: "Categories", mark: "CA" },
  { href: "/admin/studio", label: "Studio", mark: "ST" },
  { href: "/admin/reviews", label: "Reviews", mark: "RE" },
  { href: "/admin/blog", label: "Blog", mark: "BL" },
  { href: "/admin/orders", label: "Orders", mark: "OR" },
  { href: "/admin/payments", label: "Payments", mark: "PA" },
  { href: "/admin/promos", label: "Promos", mark: "PC" },
  { href: "/admin/clients", label: "Clients", mark: "CL" },
  { href: "/admin/emails", label: "Email", mark: "EM" },
  { href: "/admin/marketing", label: "Marketing", mark: "MK" },
  { href: "/admin/settings", label: "Settings", mark: "SE" },
];

export function AdminNavigation({ unreadEmail = 0 }: { unreadEmail?: number }) {
  const pathname = usePathname();
  return <nav className="admin-module-nav" aria-label="Administration modules">
    {modules.map((module) => {
      const active = module.href === "/admin" ? pathname === module.href : pathname.startsWith(module.href);
      // unread inbound mail is the only count worth surfacing from every page
      const badge = module.href === "/admin/emails" ? unreadEmail : 0;
      return <Link key={module.href} href={module.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}><span>{module.mark}</span>{module.label}{badge > 0 && <i className="nav-badge" aria-label={`${badge} unread`}>{badge}</i>}</Link>;
    })}
  </nav>;
}
