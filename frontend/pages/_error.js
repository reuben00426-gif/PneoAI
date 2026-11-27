import Head from "next/head";
import Link from "next/link";

function PneoFlowError({ statusCode }) {
  const isServerError = statusCode >= 500;
  return <main className="pf-home">
    <Head><title>{isServerError ? "Service issue" : "Page unavailable"} | PneoFlow</title><meta name="description" content="PneoFlow could not complete this request." /></Head>
    <nav className="pf-home-nav"><Link href="/" className="pf-brand" style={{ color: "var(--pf-navy-950)" }}><span className="pf-brand-mark" aria-hidden="true">P</span><span>PneoFlow<small style={{ color: "var(--pf-muted)" }}>Business automation</small></span></Link></nav>
    <section className="pf-home-hero"><p style={{ color: "var(--pf-warning)", fontWeight: 750 }}>{statusCode ? `Error ${statusCode}` : "Service issue"}</p><h1>{isServerError ? "We couldn’t complete that request." : "This page is unavailable."}</h1><p>Please try again. If the issue continues, return to your PneoFlow workspace or contact your administrator.</p><div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 12 }}><Link className="pf-button-primary" href="/dashboard">Return to workspace</Link><Link className="pf-button-secondary" href="/">Go to home</Link></div></section>
  </main>;
}

PneoFlowError.getInitialProps = ({ res, err }) => ({ statusCode: res?.statusCode || err?.statusCode || 500 });

export default PneoFlowError;
