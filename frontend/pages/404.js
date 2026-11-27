import Head from "next/head";
import Link from "next/link";

export default function NotFoundPage() {
  return <main className="pf-home">
    <Head><title>Page not found | PneoFlow</title><meta name="description" content="The requested PneoFlow page could not be found." /></Head>
    <nav className="pf-home-nav"><Link href="/" className="pf-brand" style={{ color: "var(--pf-navy-950)" }}><span className="pf-brand-mark" aria-hidden="true">P</span><span>PneoFlow<small style={{ color: "var(--pf-muted)" }}>Business automation</small></span></Link><Link href="/login">Sign in</Link></nav>
    <section className="pf-home-hero"><p style={{ color: "var(--pf-blue-700)", fontWeight: 750 }}>404 · Page not found</p><h1>This page isn’t here.</h1><p>The link may be out of date, or the page may have moved. Return to your workspace or go back to the home page.</p><div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 12 }}><Link className="pf-button-primary" href="/dashboard">Open workspace</Link><Link className="pf-button-secondary" href="/">Go to home</Link></div></section>
  </main>;
}
