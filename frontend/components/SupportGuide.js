import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../lib/api";
import { useAuth } from "../lib/useAuth";

const ROUTES = { dashboard: "/dashboard", automations: "/automations", "ai-automation": "/ai-automation", training: "/training", business: "/business", logs: "/logs", "settings/whatsapp": "/settings/whatsapp", pricing: "/pricing", profile: "/profile" };
const PAGE_INFO = { dashboard: ["Getting started", ["What can I do from my dashboard?", "How do I create my first automation?"]], automations: ["Automations", ["How do I create and run an automation?", "Where can I check an automation failure?"]], "ai-automation": ["AI Builder", ["How should I review an AI generated automation?"]], training: ["Training Center", ["How do I add and approve business knowledge?", "Why is my knowledge entry pending?"]], business: ["Business Manager", ["How do I manage customers and orders?"]], logs: ["Logs", ["How do I understand an automation error?"]], "settings/whatsapp": ["WhatsApp", ["How do I configure WhatsApp replies?"]], pricing: ["Plans", ["Which plans can I check out with?"]], profile: ["Profile", ["How do I manage my account?"]] };

function contextFor(path) {
  let pageKey = path.replace(/^\//, "");
  if (pageKey.startsWith("automations/")) pageKey = "automations";
  const info = PAGE_INFO[pageKey] || ["PneoFlow", ["How do I get started with PneoFlow?"]];
  return { pageKey: ROUTES[pageKey] ? pageKey : null, feature: info[0], helpTopic: info[0] };
}

export default function SupportGuide() {
  const { user, token } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [admin, setAdmin] = useState(false);
  const [viewport, setViewport] = useState({ height: 0, bottomGap: 0, keyboardOpen: false });
  const inputRef = useRef(null);
  const context = useMemo(() => contextFor(router.asPath.split(/[?#]/)[0]), [router.asPath]);
  const visible = Boolean(user && token && !["/", "/login", "/register"].includes(router.pathname));

  useEffect(() => {
    if (!visible) { setOpen(false); return; }
    let cancelled = false;
    apiRequest(`/support/access`).then((result) => { if (!cancelled) setAdmin(result.admin); }).catch(() => {});
    apiRequest(`/support/topics?pageKey=${encodeURIComponent(context.pageKey || "")}`).then((result) => { if (!cancelled) setSuggestions(result.topics || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, [visible, context.pageKey]);

  useEffect(() => {
    const updateViewport = () => {
      const visual = window.visualViewport;
      const height = Math.round(visual?.height || window.innerHeight);
      const offsetTop = Math.round(visual?.offsetTop || 0);
      const bottomGap = Math.max(0, Math.round(window.innerHeight - height - offsetTop));
      setViewport({ height, bottomGap, keyboardOpen: height < window.innerHeight * 0.78 });
    };
    updateViewport();
    window.visualViewport?.addEventListener("resize", updateViewport);
    window.visualViewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    return () => {
      window.visualViewport?.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
    };
  }, []);

  useEffect(() => {
    if (open && !minimized) inputRef.current?.focus({ preventScroll: true });
  }, [open, minimized]);

  if (!visible) return null;

  async function ask(value = question) {
    const text = value.trim();
    if (!text || busy) return;
    setQuestion(""); setError(""); setBusy(true);
    setMessages((old) => [...old, { role: "user", text }, { role: "assistant", text: "Searching the published support guide…", loading: true }]);
    try {
      const result = await apiRequest("/support/ask", { method: "POST", body: JSON.stringify({ question: text, context: { ...context, role: admin ? "support_admin" : "user", capabilities: admin ? ["support_knowledge:manage"] : ["support_knowledge:read_published"] } }) });
      setMessages((old) => [...old.slice(0, -1), { role: "assistant", text: result.answer, mode: result.mode, article: result.article, suggestions: result.suggestions || [] }]);
    } catch (e) {
      setMessages((old) => old.slice(0, -1)); setError(e.message || "Support is unavailable. Try again shortly.");
    } finally { setBusy(false); }
  }

  return <>
    <button type="button" aria-label="Open PneoFlow support" onClick={() => { setOpen(true); setMinimized(false); }} style={{ ...styles.launcher, ...(open ? { display: "none" } : {}) }}>Help</button>
    {open && <section aria-label="PneoFlow Support Guide" style={{ ...styles.panel, ...(minimized ? styles.minimized : {}), ...(viewport.height ? { height: minimized ? "auto" : Math.min(560, Math.max(180, viewport.height * 0.52)), minHeight: minimized ? 0 : Math.min(280, Math.max(180, viewport.height - 100)), bottom: viewport.keyboardOpen ? viewport.bottomGap + 8 : 78 } : {}) }}>
      <header style={styles.header}><div><strong>PneoFlow Support</strong><div style={styles.caption}>{context.feature} · Published guides</div></div><div style={{ display: "flex", gap: 8 }}><button type="button" aria-label="Minimize support" onClick={() => setMinimized(!minimized)} style={styles.iconButton}>−</button><button type="button" aria-label="Close support" onClick={() => setOpen(false)} style={styles.iconButton}>×</button></div></header>
      {!minimized && <>
        <div style={styles.transcript} aria-live="polite">
          {!messages.length && <div style={styles.empty}><strong>What can I help you with?</strong><p>Answers come from approved PneoFlow help articles. Your current page is used to prioritize relevant topics.</p><div style={styles.suggestions}>{(suggestions.filter((item) => !context.pageKey || item.pageKey === context.pageKey).slice(0, 3).length ? suggestions.filter((item) => !context.pageKey || item.pageKey === context.pageKey).slice(0, 3) : suggestions.slice(0, 3)).map((item) => <button key={item.id} type="button" style={styles.suggestion} onClick={() => ask(`How do I ${item.title.toLowerCase()}?`)}>{item.title}</button>)}</div></div>}
          {messages.map((item, index) => <div key={index} style={item.role === "user" ? styles.userMessage : styles.answerMessage}><b>{item.role === "user" ? "You" : "Support Guide"}</b><div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{item.text}</div>{item.article?.pageKey && ROUTES[item.article.pageKey] && <Link href={ROUTES[item.article.pageKey]} style={styles.guideLink}>Open {item.article.title} page →</Link>}{item.loading && <span aria-label="Loading">● ● ●</span>}{item.suggestions?.map((suggestion) => <button key={suggestion.id} type="button" style={styles.suggestion} onClick={() => ask(`Tell me about ${suggestion.topic}`)}>Related: {suggestion.title}</button>)}</div>)}
          {error && <p role="alert" style={{ color: "#a21d1d" }}>{error}</p>}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); ask(); }} style={styles.form}><textarea ref={inputRef} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={1000} rows={2} placeholder="Ask about this page or PneoFlow…" aria-label="Ask PneoFlow support" style={styles.input} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); ask(); } }} /><button disabled={busy || !question.trim()} style={styles.send}>{busy ? "…" : "Send"}</button></form>
        <footer style={styles.footer}>{admin && <Link href="/support/knowledge" style={styles.adminLink}>Manage Support Knowledge</Link>}<span>No microphone or screen recording</span></footer>
      </>}
    </section>}
  </>;
}

const styles = {
  launcher: { position: "fixed", zIndex: 1000, right: 22, bottom: 20, border: 0, borderRadius: 28, padding: "14px 20px", color: "white", background: "#2563eb", fontWeight: 700, boxShadow: "0 6px 24px #0003", cursor: "pointer" },
  panel: { position: "fixed", zIndex: 1001, right: 20, bottom: 78, width: "min(440px, calc(100vw - 24px))", height: "min(52dvh, 560px)", minHeight: 280, display: "flex", flexDirection: "column", background: "#fff", border: "1px solid #dbe2ea", borderRadius: 16, boxShadow: "0 14px 48px #0003", overflow: "hidden", fontFamily: "Arial, sans-serif", color: "#172033" },
  minimized: { height: "auto", minHeight: 0 }, header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 16px", background: "#172f50", color: "white" }, caption: { fontSize: 12, opacity: .8, marginTop: 3 }, iconButton: { color: "white", background: "transparent", border: "1px solid #ffffff66", borderRadius: 6, width: 28, height: 28, fontSize: 20, cursor: "pointer" },
  transcript: { flex: 1, minHeight: 0, overflowY: "auto", padding: 14, overscrollBehavior: "contain" }, empty: { color: "#344054", lineHeight: 1.45 }, suggestions: { display: "grid", gap: 7, marginTop: 12 }, suggestion: { display: "block", width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "1px solid #d6deea", color: "#174ea6", background: "#f8fbff", cursor: "pointer", marginTop: 6 }, userMessage: { margin: "10px 0 10px auto", padding: 10, borderRadius: 12, background: "#e8f0fe", maxWidth: "92%", lineHeight: 1.45 }, answerMessage: { margin: "10px 0", padding: 10, borderRadius: 12, background: "#f3f5f8", lineHeight: 1.45 }, guideLink: { display: "block", marginTop: 8, color: "#174ea6" },
  form: { display: "flex", gap: 8, padding: 10, borderTop: "1px solid #e5e7eb", alignItems: "end" }, input: { flex: 1, resize: "none", border: "1px solid #cbd5e1", borderRadius: 9, padding: 10, font: "inherit", maxHeight: 100 }, send: { border: 0, borderRadius: 8, padding: "10px 14px", color: "white", background: "#2563eb", fontWeight: 600 }, footer: { display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 12px 9px", color: "#667085", fontSize: 11 }, adminLink: { color: "#174ea6" },
};
