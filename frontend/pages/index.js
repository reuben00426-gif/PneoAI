import Head from "next/head";
import Link from "next/link";
import { useState } from "react";
import { API_BASE_URL } from "../lib/api";

export default function Home() {
  const [serviceState, setServiceState] = useState("idle");
  const [loading, setLoading] = useState(false);

  const checkHealth = async () => {
    setLoading(true);
    setServiceState("checking");
    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      if (!response.ok) throw new Error("Service is currently unavailable.");
      setServiceState("available");
    } catch {
      setServiceState("unavailable");
    } finally {
      setLoading(false);
    }
  };

  return <main className="pf-home">
    <Head><title>PneoFlow | Business automation workspace</title><meta name="description" content="Manage supported automations, customer operations and business knowledge in PneoFlow." /></Head>
    <nav className="pf-home-nav" aria-label="Main navigation">
      <Link href="/" className="pf-brand" style={{ color: "var(--pf-navy-950)" }}><span className="pf-brand-mark" aria-hidden="true">P</span><span>PneoFlow<small style={{ color: "var(--pf-muted)" }}>Business automation</small></span></Link>
      <div className="pf-home-links"><Link href="/pricing">Plans</Link><Link href="/login">Sign in</Link><Link className="pf-button-primary" href="/register">Create account</Link></div>
    </nav>
    <section className="pf-home-hero">
      <p style={{ color: "var(--pf-blue-700)", fontSize: ".78rem", fontWeight: 750, letterSpacing: ".13em", textTransform: "uppercase" }}>Your business operations, in one place</p>
      <h1>Make the everyday work flow.</h1>
      <p>Coordinate supported automations, customer follow-ups and approved business knowledge from a workspace built for growing teams.</p>
      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 12 }}><Link className="pf-button-primary" href="/register">Create your workspace</Link><Link className="pf-button-secondary" href="/login">Sign in</Link></div>
    </section>
    <section style={{ width: "min(920px, calc(100% - 40px))", margin: "0 auto 56px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
      {["Manage supported workflows", "Keep customer work organized", "Use approved business knowledge"].map((item, index) => <article key={item} style={{ padding: 22, border: "1px solid var(--pf-line)", borderRadius: 14, background: "white" }}><span className="pf-nav-icon" style={{ width: 34, height: 34, borderRadius: 10, background: "var(--pf-blue-100)" }} aria-hidden="true">{["01", "02", "03"][index]}</span><h2 style={{ fontSize: "1.05rem", marginBottom: 5 }}>{item}</h2><p style={{ margin: 0, color: "var(--pf-muted)" }}>Explore the tools available in your PneoFlow workspace.</p></article>)}
    </section>
    <section style={{ padding: "0 20px 42px", textAlign: "center" }}>
      <button type="button" className="pf-button-secondary" onClick={checkHealth} disabled={loading}>{loading ? "Checking service…" : "Check service availability"}</button>
      {serviceState === "available" && <p role="status">PneoFlow API is responding.</p>}
      {serviceState === "unavailable" && <p role="alert">PneoFlow API is unavailable right now. Please try again later.</p>}
    </section>
    <footer className="pf-home-foot">PneoFlow · Business automation workspace</footer>
  </main>;
}
