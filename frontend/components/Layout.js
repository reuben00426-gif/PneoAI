import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { getEffectivePlan } from "../lib/subscriptionDisplay";

const navItems = [
  { label: "Overview", href: "/dashboard", icon: "OV" },
  { label: "Automations", href: "/automations", icon: "AU" },
  { label: "AI Builder", href: "/ai-automation", icon: "AI" },
  { label: "Training Center", href: "/training", icon: "TR" },
  { label: "Business Manager", href: "/business", icon: "BM" },
  { label: "Activity Logs", href: "/logs", icon: "LG" },
  { label: "WhatsApp", href: "/settings/whatsapp", icon: "WA" },
];
const routeTitles = {
  "/dashboard": "Dashboard",
  "/automations": "Automations",
  "/automations/[id]": "Automation details",
  "/ai-automation": "AI Builder",
  "/training": "Training Center",
  "/business": "Business Manager",
  "/logs": "Activity Logs",
  "/settings/whatsapp": "WhatsApp settings",
  "/pricing": "Plans and subscription",
  "/profile": "Account settings",
  "/support/knowledge": "Support knowledge",
};

export default function Layout({ children, user, onLogout, title, publicPage = false }) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const effectivePlan = getEffectivePlan(user);
  const currentTitle = title || routeTitles[router.pathname] || "PneoFlow";

  return (
    <div className="pf-shell">
      <Head>
        <title>{currentTitle} | PneoFlow</title>
        <meta name="description" content={`${currentTitle} in PneoFlow, the business automation workspace.`} />
      </Head>
      <header className="pf-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <button
            type="button"
            className="pf-icon-button"
            aria-label={sidebarOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={sidebarOpen}
            aria-controls="pf-primary-navigation"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            {sidebarOpen ? "×" : "☰"}
          </button>
          <Link href={publicPage ? "/" : "/dashboard"} className="pf-brand" aria-label={publicPage ? "PneoFlow home" : "PneoFlow dashboard"}>
            <span className="pf-brand-mark" aria-hidden="true">P</span>
            <span>PneoFlow<small>Business automation</small></span>
          </Link>
        </div>
        <div className="pf-header-actions">
          <span className="pf-plan-pill">{effectivePlan || "No active plan"}</span>
          {user ? <>
            <div className="pf-account"><strong>{user.email}</strong><small>{effectivePlan ? "Active subscription" : "Subscription inactive"}</small></div>
            {onLogout && <button className="pf-logout" type="button" onClick={onLogout}>Sign out</button>}
          </> : <><Link href="/login">Sign in</Link><Link href="/register">Create account</Link></>}
        </div>
      </header>
      <div className="pf-layout">
        <aside id="pf-primary-navigation" className={`pf-sidebar${sidebarOpen ? " is-open" : ""}`}>
          {!publicPage && <><p className="pf-nav-label">Workspace</p>
            <nav className="pf-nav" aria-label="Primary navigation">
              {navItems.map((item) => {
                const active = router.pathname === item.href || router.pathname.startsWith(`${item.href}/`);
                return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} onClick={() => setSidebarOpen(false)}>
                  <span className="pf-nav-icon" aria-hidden="true">{item.icon}</span>{item.label}
                </Link>;
              })}
            </nav></>}
          <p className="pf-nav-label" style={{ marginTop: 24 }}>Account</p>
          <nav className="pf-nav" aria-label="Account navigation">
            <Link href="/pricing" aria-current={router.pathname === "/pricing" ? "page" : undefined} onClick={() => setSidebarOpen(false)}><span className="pf-nav-icon" aria-hidden="true">PL</span>{publicPage ? "Plans" : "Plans and billing"}</Link>
            {!publicPage && <Link href="/profile" aria-current={router.pathname === "/profile" ? "page" : undefined} onClick={() => setSidebarOpen(false)}><span className="pf-nav-icon" aria-hidden="true">AC</span>Account settings</Link>}
          </nav>
        </aside>
        <main className="pf-workspace"><div className="pf-content">{children}</div></main>
      </div>
    </div>
  );
}
