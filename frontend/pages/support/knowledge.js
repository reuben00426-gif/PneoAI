import { useEffect, useState } from "react";
import Layout from "../../components/Layout";
import { apiRequest } from "../../lib/api";
import { useProtectedAuth } from "../../lib/useAuth";

const blank = { title: "", topic: "", pageKey: "", explanation: "", steps: "", examples: "", troubleshooting: "", relatedTopics: [], published: false };
const pageKeys = ["", "dashboard", "automations", "ai-automation", "training", "business", "logs", "settings/whatsapp", "pricing", "profile"];

export default function SupportKnowledgePage() {
  const { user, checkingAuth, logoutAndRedirect } = useProtectedAuth();
  const [articles, setArticles] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [allowed, setAllowed] = useState(null);
  const [message, setMessage] = useState("");

  async function load() {
    const result = await apiRequest("/support/admin/articles");
    setArticles(result);
  }
  useEffect(() => {
    if (checkingAuth || !user) return;
    apiRequest("/support/access").then((r) => setAllowed(r.admin)).catch(() => setAllowed(false));
    load().catch((error) => { setAllowed(false); setMessage(error.message); });
  }, [checkingAuth, user]);

  if (checkingAuth || !user) return <main style={{ padding: 32 }}>Loading…</main>;
  const save = async (event) => {
    event.preventDefault(); setMessage("");
    try {
      const payload = { ...form, pageKey: form.pageKey || null, relatedTopics: typeof form.relatedTopics === "string" ? form.relatedTopics.split(",").map((x) => x.trim()).filter(Boolean) : form.relatedTopics };
      await apiRequest(editing ? `/support/admin/articles/${editing}` : "/support/admin/articles", { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) });
      setForm(blank); setEditing(null); await load(); setMessage("Support entry saved.");
    } catch (error) { setMessage(error.message); }
  };
  async function togglePublished(article) {
    try { await apiRequest(`/support/admin/articles/${article.id}`, { method: "PATCH", body: JSON.stringify({ ...article, pageKey: article.pageKey || null, published: !article.published }) }); await load(); }
    catch (error) { setMessage(error.message); }
  }
  async function archive(article) {
    if (!window.confirm(`Archive “${article.title}”?`)) return;
    try { await apiRequest(`/support/admin/articles/${article.id}/archive`, { method: "POST" }); await load(); }
    catch (error) { setMessage(error.message); }
  }
  const edit = (article) => { setEditing(article.id); setForm({ ...article, examples: article.examples || "", troubleshooting: article.troubleshooting || "", pageKey: article.pageKey || "", relatedTopics: article.relatedTopics.join(", ") }); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return <Layout user={user} onLogout={logoutAndRedirect}><section style={{ maxWidth: 960, margin: "0 auto" }}><h1>PneoFlow Support Knowledge</h1><p>Only published entries appear in the in-app support guide. Keep instructions factual and tied to existing features.</p>{message && <p role="status">{message}</p>}{allowed === false ? <p role="alert">This account is not in the support administrator allowlist.</p> : <>
    <form onSubmit={save} style={{ background: "white", padding: 18, borderRadius: 10, display: "grid", gap: 10 }}><h2>{editing ? "Edit help entry" : "Create help entry"}</h2><input required maxLength={140} placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/><input required maxLength={80} placeholder="Topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}/><select value={form.pageKey} onChange={(e) => setForm({ ...form, pageKey: e.target.value })}>{pageKeys.map((key) => <option key={key} value={key}>{key || "Any page"}</option>)}</select><textarea required placeholder="Feature explanation" rows={3} value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })}/><textarea required placeholder="Step-by-step instructions" rows={4} value={form.steps} onChange={(e) => setForm({ ...form, steps: e.target.value })}/><textarea placeholder="Examples (optional)" rows={2} value={form.examples} onChange={(e) => setForm({ ...form, examples: e.target.value })}/><textarea placeholder="Common mistakes and troubleshooting (optional)" rows={2} value={form.troubleshooting} onChange={(e) => setForm({ ...form, troubleshooting: e.target.value })}/><input placeholder="Related topics, comma separated" value={Array.isArray(form.relatedTopics) ? form.relatedTopics.join(", ") : form.relatedTopics} onChange={(e) => setForm({ ...form, relatedTopics: e.target.value })}/><label><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })}/> Published</label><div><button>{editing ? "Save changes" : "Create entry"}</button>{editing && <button type="button" onClick={() => { setEditing(null); setForm(blank); }}>Cancel</button>}</div></form>
    <h2>Current entries</h2>{articles.map((article) => <article key={article.id} style={{ background: "white", margin: "10px 0", padding: 14, borderRadius: 8 }}><strong>{article.title}</strong> · {article.topic} · {article.published ? "Published" : "Draft"}<p>{article.explanation}</p><button type="button" onClick={() => edit(article)}>Edit</button> <button type="button" onClick={() => togglePublished(article)}>{article.published ? "Unpublish" : "Publish"}</button> <button type="button" onClick={() => archive(article)}>Archive</button></article>)}
  </>}</section></Layout>;
}
