import { useState, useEffect, useRef } from "react";

const KEYS = { c: "ndis-clients-v4", s: "ndis-sessions-v4", p: "ndis-profiles-v4", a: "ndis-alerts-v4" };
const emSess = { clientId: "", date: new Date().toISOString().split("T")[0], duration: "", description: "" };
const emCl = { name: "", ndisNumber: "", dob: "", planGoals: "" };
const pri = { high: "#e74c3c", medium: "#f39c12", low: "#2ecc71" };
const dTypes = ["NDIS Plan","OT Report","Physio Report","Speech Report","Psych Report","Email","SW Report","Medical Report","Other"];

const api = async (prompt, mt = 1500) => {
  const r = await fetch("/api/claude", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: mt, messages: [{ role: "user", content: prompt }] }) });
  const d = await r.json(); return d.content.map(i => i.text || "").join("").replace(/```json|```/g, "").trim();
};

const apiFile = async (block, prompt) => {
  const r = await fetch("/api/claude", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 8000, messages: [{ role: "user", content: [block, { type: "text", text: prompt }] }] }) });
  const d = await r.json(); if (d.error) throw new Error(d.error.message); return d.content.map(i => i.text || "").join("");
};

const toB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(",")[1]); r.onerror = rej; r.readAsDataURL(f); });
const parseJ = raw => { const c = raw.replace(/```json|```/g, "").trim(); const s = c.indexOf("{"), e = c.lastIndexOf("}"); if (s === -1) throw new Error("No JSON"); return JSON.parse(c.substring(s, e + 1)); };

const isExpired = (dateStr) => {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  const oneYear = new Date(now); oneYear.setFullYear(oneYear.getFullYear() - 1);
  return d < oneYear;
};
const daysUntilExpiry = (dateStr) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const expiry = new Date(d); expiry.setFullYear(expiry.getFullYear() + 1);
  const diff = Math.ceil((expiry - new Date()) / (1000 * 60 * 60 * 24));
  return diff;
};

const copyText = t => { try { const a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;left:-9999px"; document.body.appendChild(a); a.focus(); a.select(); document.execCommand("copy"); document.body.removeChild(a); return true; } catch { return false; } };

const extPrompt = t => `You are an NDIS Support Coordinator's assistant. Extract structured info from this ${t} document.
Return ONLY valid JSON, no markdown: {"summary":"2-3 sentences","keyInfo":["point"],"budgetItems":[{"category":"name","supportPurpose":"brief","totalFunded":0,"used":0,"remaining":0,"whatItCanBeUsedFor":"brief","recommendedSupports":"brief"}],"recommendedTasks":[{"task":"action","priority":"high","source":"${t}","reason":"brief"}]}
RULES: SHORT strings. Extract ACTUAL dollar figures. Include ALL budget categories. ONLY JSON.`;

const Bar = ({ u, t }) => {
  const p = t > 0 ? Math.min((u / t) * 100, 100) : 0;
  const c = p > 90 ? "#e74c3c" : p > 70 ? "#f39c12" : "#2ecc71";
  return <div style={{ marginTop: 6 }}>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#777", marginBottom: 3 }}>
      <span>Used: <b style={{ color: c }}>${(u||0).toLocaleString()}</b></span>
      <span>Rem: <b>${Math.max((t||0)-(u||0), 0).toLocaleString()}</b></span>
      <span>Total: <b>${(t||0).toLocaleString()}</b></span>
    </div>
    <div style={{ height: 8, background: "#eee", borderRadius: 4, overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${p}%`, background: c, borderRadius: 4, transition: "width .4s" }} />
    </div>
  </div>;
};

const nb = a => ({ padding: "9px 18px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 13, background: a ? "#1a3a5c" : "#fff", color: a ? "#fff" : "#555", boxShadow: a ? "0 2px 8px rgba(26,58,92,.2)" : "0 1px 3px rgba(0,0,0,.08)" });
const tb = a => ({ padding: "7px 16px", borderRadius: 7, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 12, background: a ? "#1a3a5c" : "#f0f4ff", color: a ? "#fff" : "#1a3a5c" });
const card = { background: "#fff", borderRadius: 12, padding: 16, marginBottom: 10, boxShadow: "0 1px 4px rgba(0,0,0,.06)" };
const inp = { width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #ddd", fontSize: 14, boxSizing: "border-box" };

export default function App() {
  const [view, setView] = useState("home");
  const [cls, setCls] = useState([]);
  const [sess, setSess] = useState({});
  const [prof, setProf] = useState({});
  const [alts, setAlts] = useState({});
  const [aId, setAId] = useState(null);
  const [pTab, setPTab] = useState("budget");
  const [sn, setSn] = useState(emSess);
  const [gen, setGen] = useState(null);
  const [eDap, setEDap] = useState("");
  const [eNar, setENar] = useState("");
  const [edit, setEdit] = useState(null);
  const [ld, setLd] = useState(false);
  const [sv, setSv] = useState(false);
  const [reps, setReps] = useState([]);
  const [chkR, setChkR] = useState(false);
  const [err, setErr] = useState("");
  const [cp, setCp] = useState("");
  const [shCF, setShCF] = useState(false);
  const [cForm, setCForm] = useState(emCl);
  const [eCId, setECId] = useState(null);
  const [expE, setExpE] = useState(null);
  const [tip, setTip] = useState({ v: false, t: "", x: 0, y: 0 });
  const [cmpM, setCmpM] = useState(null);
  const [dpT, setDpT] = useState("");
  const [dTy, setDTy] = useState("NDIS Plan");
  const [dPr, setDPr] = useState(false);
  const [pSug, setPSug] = useState({});
  const [sgT, setSgT] = useState(false);
  const [mTT, setMTT] = useState("");
  const [eBud, setEBud] = useState(null);
  const [bpT, setBpT] = useState("");
  const [bpL, setBpL] = useState(false);
  const [shBP, setShBP] = useState(false);
  const [dLog, setDLog] = useState([]);
  const fRef = useRef();
  const [naT, setNaT] = useState("");
  const [shAI, setShAI] = useState(false);
  const [dmA, setDmA] = useState({});
  const [shExp, setShExp] = useState(false);
  const [shRes, setShRes] = useState(false);
  const [impData, setImpData] = useState("");
  const [expData, setExpData] = useState("");
  const [expCopied, setExpCopied] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDocDel, setConfirmDocDel] = useState(null);

  // AI Assistant
  const [aiOpen, setAiOpen] = useState(false);
  const [aiQ, setAiQ] = useState("");
  const [aiChat, setAiChat] = useState([]);
  const [aiCopied, setAiCopied] = useState(null);
  const [aiLd, setAiLd] = useState(false);
  const aiEndRef = useRef();
  const aiInputRef = useRef();

  useEffect(() => { if (aiEndRef.current) aiEndRef.current.scrollIntoView({ behavior: "smooth" }); }, [aiChat]);

  const askAI = async () => {
    if (!aiQ.trim() || aiLd) return;
    const q = aiQ.trim();
    setAiQ(""); setAiLd(true);
    setAiChat(p => [...p, { role: "user", text: q }]);

    const cl = aC;
    const notes = aH.slice(-15).map(s => `[${s.date}] (${s.duration} mins) ${s.title}: ${s.narrative}`).join("\n\n");
    const docs = (aP.documents || []).map(d => {
      const exp = isExpired(d.date);
      const dl = daysUntilExpiry(d.date);
      return `[${d.type}] ${d.name} (${d.date})${exp ? " ⚠ EXPIRED — older than 12 months, not valid as current NDIS evidence" : dl !== null && dl <= 60 ? ` ⏰ EXPIRING in ${dl} days` : " ✓ Current"}: ${d.summary}\nKey Info: ${(d.keyInfo || []).join("; ")}`;
    }).join("\n\n");
    const budget = (aP.budget || []).map(b => `${b.category}: ${b.totalFunded} funded, ${b.used} used, ${b.remaining} remaining. ${b.whatItCanBeUsedFor || ""} ${b.recommendedSupports || ""}`).join("\n");
    const tasks = (aP.tasks || []).map(t => `[${t.priority}/${t.status}] ${t.task}`).join("\n");
    const alerts = cAl.map(a => a.text).join("\n");
    const prevChat = aiChat.slice(-6).map(m => `${m.role === "user" ? "SC" : "AI"}: ${m.text}`).join("\n");

    try {
      const raw = await api(`You are an expert NDIS Support Coordination assistant helping Brook (SC). Answer questions using the participant's data below AND your knowledge of NDIS rules, legislation, pricing, plan management, and support coordination best practices.

Use Australian English spelling. Be specific and reference actual data from the notes/documents when answering. If the answer isn't in the data, use your NDIS knowledge and say so. Be concise but thorough. Use NDIS jargon naturally.

IMPORTANT NDIS RULE — DOCUMENT VALIDITY: The NDIA requires supporting documents (OT reports, allied health assessments, functional capacity assessments etc.) to be less than 12 months old to be accepted as current evidence for plan reviews, change of circumstances, or AAT matters. Documents older than 12 months are marked EXPIRED below. They are still valuable for historical context and demonstrating patterns of need, but new assessments should be arranged if current evidence is required. Always flag expired documents when relevant to the question.

PARTICIPANT: ${cl ? cl.name : "Unknown"} | NDIS: ${cl ? cl.ndisNumber || "N/A" : "N/A"} | DOB: ${cl ? cl.dob || "N/A" : "N/A"}
PLAN GOALS: ${cl ? cl.planGoals || "Not specified" : "N/A"}

PROGRESS NOTES (most recent):
${notes || "No notes yet."}

UPLOADED DOCUMENTS:
${docs || "No documents."}

BUDGET:
${budget || "No budget data."}

TASKS:
${tasks || "No tasks."}

ALERTS:
${alerts || "No alerts."}

PREVIOUS CONVERSATION:
${prevChat || "None"}

SC's QUESTION: ${q}

Answer helpfully and concisely. Reference specific dates, figures, and document details where relevant.`, 2000);
      setAiChat(p => [...p, { role: "ai", text: raw }]);
    } catch {
      setAiChat(p => [...p, { role: "ai", text: "Sorry, I couldn't process that. Please try again." }]);
    }
    setAiLd(false);
    setTimeout(() => { if (aiInputRef.current) aiInputRef.current.focus(); }, 100);
  };

  // Bulk document upload
  const [bulkDocs, setBulkDocs] = useState([]);
  const [bulkDocProc, setBulkDocProc] = useState(false);
  const [bulkDocProg, setBulkDocProg] = useState("");
  const bulkFRef = useRef();

  // Bulk import
  const [shBulk, setShBulk] = useState(false);
  const [bulkT, setBulkT] = useState("");
  const [bulkL, setBulkL] = useState(false);
  const [bulkParsed, setBulkParsed] = useState([]);
  const [bulkStep, setBulkStep] = useState("input");
  const [bulkProg, setBulkProg] = useState("");
  const [bulkSaved, setBulkSaved] = useState(0);

  useEffect(() => {
    try { const v = localStorage.getItem(KEYS.c); if (v) setCls(JSON.parse(v)); } catch {}
    try { const v = localStorage.getItem(KEYS.s); if (v) setSess(JSON.parse(v)); } catch {}
    try { const v = localStorage.getItem(KEYS.p); if (v) setProf(JSON.parse(v)); } catch {}
    try { const v = localStorage.getItem(KEYS.a); if (v) setAlts(JSON.parse(v)); } catch {}
  }, []);

  const svC = async u => { setCls(u); try { localStorage.setItem(KEYS.c, JSON.stringify(u)); } catch {} };
  const svS = async u => { setSess(u); try { localStorage.setItem(KEYS.s, JSON.stringify(u)); } catch {} };
  const svP = async u => { setProf(u); try { localStorage.setItem(KEYS.p, JSON.stringify(u)); } catch {} };
  const svA = async u => { setAlts(u); try { localStorage.setItem(KEYS.a, JSON.stringify(u)); } catch {} };

  const aC = cls.find(c => c.id === aId);
  const aH = aId ? (sess[aId] || []) : [];
  const aP = aId ? (prof[aId] || { budget: [], tasks: [], documents: [] }) : { budget: [], tasks: [], documents: [] };
  const cAl = alts[aId] || [];
  const actAl = cAl.filter(a => !dmA[a.id]);
  const cSug = pSug[aId] || [];

  const uP = async upd => { const u = { ...prof, [aId]: { ...aP, ...upd } }; await svP(u); };
  const addAl = async () => { if (!naT.trim()) return; const n = { id: Date.now().toString(), text: naT.trim(), createdAt: new Date().toLocaleDateString("en-AU") }; await svA({ ...alts, [aId]: [...cAl, n] }); setNaT(""); setShAI(false); };
  const rmAl = async id => { await svA({ ...alts, [aId]: cAl.filter(a => a.id !== id) }); };
  const addSug = items => setPSug(p => ({ ...p, [aId]: [...(p[aId] || []), ...items] }));
  const clrSug = () => setPSug(p => ({ ...p, [aId]: [] }));
  const updSug = (i, ch) => setPSug(p => ({ ...p, [aId]: (p[aId] || []).map((s, j) => j === i ? { ...s, ...ch } : s) }));
  const appTasks = async () => {
    const ap = cSug.filter(t => t.selected).map(t => ({ ...t, status: "pending", addedDate: new Date().toISOString().split("T")[0], sourceDocId: t.sourceDocId || null }));
    await uP({ tasks: [...(aP.tasks || []), ...ap] }); clrSug();
  };
  const mergeBud = (bud, items, docId) => {
    (items || []).forEach(it => {
      const tot = Number(it.totalFunded) || 0, us = Number(it.used) || 0;
      const rem = !isNaN(Number(it.remaining)) ? Number(it.remaining) : Math.max(tot - us, 0);
      const ex = bud.find(b => b.category.toLowerCase() === (it.category || "").toLowerCase());
      if (!ex) bud.push({ ...it, totalFunded: tot, used: us, remaining: rem, id: Date.now().toString() + Math.random(), sourceDocId: docId });
      else Object.assign(ex, { totalFunded: tot, used: us, remaining: rem, sourceDocId: docId });
    }); return bud;
  };
  const openCl = (id, dest) => { setAId(id); setView(dest); setDmA({}); setAiChat([]); setAiOpen(false); };

  const exportAll = () => {
    const data = JSON.stringify({ clients: cls, sessions: sess, profiles: prof, alerts: alts });
    setExpData(data); setShExp(true); setExpCopied(false);
  };
  const importAll = async () => {
    if (!impData.trim()) return;
    try {
      const d = JSON.parse(impData);
      if (d.clients) await svC(d.clients);
      if (d.sessions) await svS(d.sessions);
      if (d.profiles) await svP(d.profiles);
      if (d.alerts) await svA(d.alerts);
      setImpData(""); setShExp(false); setShRes(false);
    } catch {}
  };

  // Note generation
  const handleGen = async () => {
    const cl = cls.find(c => c.id === sn.clientId);
    if (!cl) { setErr("Select a client."); return; }
    if (!sn.description.trim()) { setErr("Describe what you did."); return; }
    if (!sn.duration) { setErr("Enter duration."); return; }
    setErr(""); setLd(true); setGen(null); setReps([]);
    const hist = (sess[sn.clientId] || []).slice(-5);
    const hc = hist.length > 0 ? hist.map(s => `Date: ${s.date}\nNarrative: ${s.narrative}`).join("\n---\n") : "No previous.";
    try {
      const raw = await api(`You are Brook, an experienced NDIS Support Coordinator (SC) writing audit-ready progress notes in Australian English (use Australian spelling throughout — e.g. organised, recognised, behaviour, colour, centre, programme, labour, defence, utilisation, prioritised).
Use NDIS Support Coordination jargon freely: e.g. SIL, SDA, STA, AT, NDIA, LAC, plan review, plan reassessment, s100, thin market, core supports, capacity building, stated supports, PACE, plan nominee, plan managed, NDIA-managed, self-managed, service agreement, service booking, support budget, reasonable and necessary, informal supports, mainstream services, community access, psychosocial recovery, functional capacity, goals-based planning, service provider, plan utilisation, quote process, change of circumstances.
Always write from the SC (Brook) perspective.

PARTICIPANT: ${cl.name} | NDIS: ${cl.ndisNumber || "N/A"} | DOB: ${cl.dob || "N/A"}
PLAN GOALS: ${cl.planGoals || "Not specified"}
DATE: ${sn.date} | DURATION: ${sn.duration} mins (do NOT mention time/duration in notes)
DESCRIPTION: ${sn.description}
PREVIOUS: ${hc}
RULES: Australian English spelling ONLY. No time/duration mention. No repeats from previous notes. SC (Brook) perspective. Use NDIS jargon naturally.
Return ONLY JSON: {"goalsIdentified":"...","actionsIdentified":"...","title":"max 5 words","summary":"exactly 2 sentences","dap":{"data":"...","assessment":"...","plan":"..."},"narrative":"one professional paragraph"}`);
      const p = JSON.parse(raw);
      setGen(p); setEDap(`DATA:\n${p.dap.data}\n\nASSESSMENT:\n${p.dap.assessment}\n\nPLAN:\n${p.dap.plan}`);
      setENar(p.narrative); setEdit(null);
      const ex = sess[sn.clientId] || [];
      if (ex.length > 0) {
        setChkR(true);
        try { const rr = await api(`Check for repeated work.\nNEW: ${p.narrative}\nPAST:\n${ex.map(s => `[${s.date}]: ${s.narrative}`).join("\n\n")}\nReturn ONLY JSON array: [{"text":"...","previousDate":"YYYY-MM-DD"}]`, 600); setReps(JSON.parse(rr) || []); } catch { setReps([]); }
        setChkR(false);
      }
    } catch { setErr("Failed to generate. Try again."); }
    setLd(false);
  };

  const handleSave = async () => {
    if (!gen) return; setSv(true);
    const cid = sn.clientId, ex = sess[cid] || [];
    let rp = reps;
    if (ex.length > 0) { try { const rr = await api(`Check repeated work.\nNEW: ${eNar}\nPAST:\n${ex.map(s => `[${s.date}]: ${s.narrative}`).join("\n\n")}\nReturn ONLY JSON array: [{"text":"...","previousDate":"YYYY-MM-DD"}]`, 600); const r = JSON.parse(rr); rp = Array.isArray(r) ? r : reps; } catch {} }
    const ent = { id: Date.now().toString(), date: sn.date, duration: sn.duration, description: sn.description, title: gen.title, summary: gen.summary, goalsIdentified: gen.goalsIdentified, actionsIdentified: gen.actionsIdentified, dapText: eDap, narrative: eNar, repeats: rp };
    await svS({ ...sess, [cid]: [...ex, ent].sort((a, b) => a.date.localeCompare(b.date)) });
    setGen(null); setReps([]); setSn(s => ({ ...s, description: "", duration: "" }));
    setSv(false); setAId(cid); setView("timeline");
  };

  // Bulk import
  const safeParseBulk = raw => {
    let cleaned = raw.replace(/```json|```/g, "").trim();
    const aStart = cleaned.indexOf("[");
    if (aStart === -1) throw new Error("No JSON array found");
    cleaned = cleaned.substring(aStart);
    try { const r = JSON.parse(cleaned); if (Array.isArray(r)) return r; } catch {}
    const results = [];
    let depth = 0, objStart = -1, inStr = false, esc = false;
    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === "{") { if (depth === 0) objStart = i; depth++; }
      if (ch === "}") { depth--; if (depth === 0 && objStart !== -1) { try { results.push(JSON.parse(cleaned.substring(objStart, i + 1))); } catch {} objStart = -1; } }
    }
    if (results.length === 0) throw new Error("Could not extract any notes");
    return results;
  };

  const bulkParseChunk = async (text, clientName) => {
    const raw = await api(`You are an expert at parsing bulk NDIS progress notes. Separate EACH individual note and extract structured data.
PARTICIPANT: ${clientName}
TEXT TO PARSE:
${text}
RULES:
- Identify EACH separate note. Look for date changes, separators, headers, emoji markers like 📅 ✍️ ⏱.
- DATE: Extract in YYYY-MM-DD format. Input dates are AUSTRALIAN format DD/MM/YYYY or DD/MM/YY. "15/09/2025" = 2025-09-15. "15/09/25" = 2025-09-15. If missing use "Unknown".
- DURATION: Look for hours like "0.00 hrs", "3.75H", "1.5 hrs", "⏱ 2.00 hrs", "1H", "0.25H" etc. Convert HOURS to MINUTES by multiplying by 60. Examples: 3.75H = 225 mins, 0.25H = 15 mins, 1.5 hrs = 90 mins, 0.00 hrs = 0 mins. If duration not found use 0.
- Keep description SHORT (max 100 words). Keep summary to exactly 2 SHORT sentences.
- Keep narrative to 1 SHORT paragraph (max 80 words) in Australian English spelling (organised, recognised, behaviour, utilisation etc). Write from SC (Brook) perspective using NDIS SC jargon (SIL, SDA, STA, AT, LAC, plan review, service agreement, capacity building, plan utilisation, etc).
- Title max 5 words.
- Do NOT merge separate notes. Each date change = SEPARATE note.
- CRITICAL: Return ONLY valid JSON. No markdown. Keep ALL strings SHORT to avoid truncation.
Return ONLY: [{"date":"YYYY-MM-DD","duration_mins":60,"title":"brief","description":"brief","summary":"2 short sentences","narrative":"1 short paragraph"}]`, 8000);
    return safeParseBulk(raw);
  };

  const handleBulkParse = async () => {
    if (!bulkT.trim() || !aId) return;
    setBulkL(true); setBulkParsed([]);
    const cl = cls.find(c => c.id === aId);
    const text = bulkT.trim();
    const CHUNK_SIZE = 4000;
    let allResults = [];
    try {
      if (text.length <= CHUNK_SIZE) {
        setBulkProg("Analysing notes...");
        allResults = await bulkParseChunk(text, cl.name);
      } else {
        const blocks = text.split(/\n\s*\n/);
        const chunks = []; let curr = "";
        for (const block of blocks) {
          if ((curr + "\n\n" + block).length > CHUNK_SIZE && curr.length > 0) { chunks.push(curr); curr = block; }
          else { curr = curr ? curr + "\n\n" + block : block; }
        }
        if (curr) chunks.push(curr);
        for (let i = 0; i < chunks.length; i++) {
          setBulkProg(`Parsing batch ${i + 1} of ${chunks.length}...`);
          try { const r = await bulkParseChunk(chunks[i], cl.name); allResults = [...allResults, ...r]; }
          catch { try { const r2 = await bulkParseChunk(chunks[i], cl.name); allResults = [...allResults, ...r2]; } catch {} }
        }
      }
      if (allResults.length === 0) { setBulkProg("Could not parse any notes. Try reformatting."); setBulkL(false); return; }
      setBulkParsed(allResults.map((e, i) => ({ ...e, id: Date.now().toString() + i, selected: true, duration: e.duration_mins || e.duration || 0, date: (!e.date || e.date === "Unknown") ? "" : e.date })));
      setBulkStep("preview"); setBulkProg("");
    } catch (e) { setBulkProg(`Failed: ${e.message}. Try splitting into smaller batches.`); }
    setBulkL(false);
  };

  const bulkEditField = (idx, field, val) => setBulkParsed(p => p.map((e, i) => i === idx ? { ...e, [field]: val } : e));

  const handleBulkSave = async () => {
    const sel = bulkParsed.filter(e => e.selected);
    if (sel.length === 0) return;
    setBulkStep("saving"); setBulkSaved(0);
    const ne = sel.map((e, i) => ({
      id: (Date.now() + i).toString(), date: e.date || "1900-01-01", duration: e.duration || 0,
      description: e.description || "", title: e.title || "Imported note", summary: e.summary || "",
      goalsIdentified: "", actionsIdentified: "", dapText: "", narrative: e.narrative || e.description || "",
      repeats: [], imported: true, bulkImported: true
    }));
    await svS({ ...sess, [aId]: [...(sess[aId] || []), ...ne].sort((a, b) => a.date.localeCompare(b.date)) });
    setBulkSaved(sel.length);
    setTimeout(() => { setShBulk(false); setBulkT(""); setBulkParsed([]); setBulkStep("input"); setBulkProg(""); }, 1200);
  };

  const closeBulk = () => { setShBulk(false); setBulkT(""); setBulkParsed([]); setBulkStep("input"); setBulkProg(""); };
  const selCount = bulkParsed.filter(e => e.selected).length;

  // Documents
  const processDoc = async (text, type, fname) => {
    setDPr(true);
    try {
      const raw = await api(`${extPrompt(type)}\n\nDOCUMENT:\n${text}`, 8000);
      const p = parseJ(raw);
      const docId = Date.now().toString();
      const doc = { id: docId, name: fname || type, type, date: new Date().toISOString().split("T")[0], summary: p.summary || "", keyInfo: p.keyInfo || [], budgetItems: p.budgetItems || [], recommendedTasks: p.recommendedTasks || [] };
      await uP({ documents: [...(aP.documents || []), doc], budget: mergeBud([...(aP.budget || [])], p.budgetItems, docId) });
      if ((p.recommendedTasks || []).length > 0) addSug(p.recommendedTasks.map((t, i) => ({ ...t, id: Date.now().toString() + i, selected: true, sourceDocId: docId })));
      setPTab("documents");
    } catch (e) { alert(`Failed: ${e.message}`); }
    setDPr(false);
  };

  const handleFile = async file => {
    setDPr(true); setDLog([]);
    const log = m => setDLog(p => [...p, `${new Date().toLocaleTimeString()}: ${m}`]);
    try {
      log(`File: ${file.name} (${(file.size / 1024).toFixed(1)}KB)`);
      const b64 = await toB64(file); log(`Base64: ${b64.length} chars`);
      const mt = file.type === "application/pdf" ? "application/pdf" : file.type.startsWith("image/") ? file.type : "application/pdf";
      const blk = mt === "application/pdf" ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } } : { type: "image", source: { type: "base64", media_type: mt, data: b64 } };
      log("Calling API..."); const raw = await apiFile(blk, extPrompt(dTy)); log(`Response: ${raw.length} chars`);
      const p = parseJ(raw); log(`Budget: ${(p.budgetItems || []).length}, Tasks: ${(p.recommendedTasks || []).length}`);
      const docId = Date.now().toString();
      const doc = { id: docId, name: file.name, type: dTy, date: new Date().toISOString().split("T")[0], summary: p.summary || "", keyInfo: p.keyInfo || [], budgetItems: p.budgetItems || [], recommendedTasks: p.recommendedTasks || [] };
      await uP({ documents: [...(aP.documents || []), doc], budget: mergeBud([...(aP.budget || [])], p.budgetItems, docId) });
      if ((p.recommendedTasks || []).length > 0) addSug(p.recommendedTasks.map((t, i) => ({ ...t, id: Date.now().toString() + i, selected: true, sourceDocId: docId })));
      log("Saved!"); setPTab("documents");
    } catch (e) { log(`ERROR: ${e.message}`); }
    setDPr(false); if (fRef.current) fRef.current.value = "";
  };

  const handleBulkFiles = (files) => {
    const arr = Array.from(files).map((f, i) => ({
      id: Date.now().toString() + i,
      file: f,
      name: f.name,
      size: f.size,
      type: f.type,
      docType: f.name.toLowerCase().includes("plan") ? "NDIS Plan" :
               f.name.toLowerCase().includes("ot") ? "OT Report" :
               f.name.toLowerCase().includes("physio") ? "Physio Report" :
               f.name.toLowerCase().includes("speech") ? "Speech Report" :
               f.name.toLowerCase().includes("psych") ? "Psych Report" : "Other",
      extract: true,
      status: "pending"
    }));
    setBulkDocs(prev => [...prev, ...arr]);
  };

  const processBulkDocs = async () => {
    const pending = bulkDocs.filter(d => d.status === "pending");
    if (pending.length === 0) return;
    setBulkDocProc(true);
    for (let i = 0; i < pending.length; i++) {
      const bd = pending[i];
      setBulkDocProg(`Processing ${i + 1} of ${pending.length}: ${bd.name}...`);
      setBulkDocs(p => p.map(d => d.id === bd.id ? { ...d, status: "processing" } : d));
      try {
        const b64 = await toB64(bd.file);
        const mt = bd.file.type === "application/pdf" ? "application/pdf" : bd.file.type.startsWith("image/") ? bd.file.type : "application/pdf";
        const blk = mt === "application/pdf" ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } } : { type: "image", source: { type: "base64", media_type: mt, data: b64 } };

        if (bd.extract) {
          const raw = await apiFile(blk, extPrompt(bd.docType));
          const p = parseJ(raw);
          const docId = Date.now().toString() + i;
          const doc = { id: docId, name: bd.name, type: bd.docType, date: new Date().toISOString().split("T")[0], summary: p.summary || "", keyInfo: p.keyInfo || [], budgetItems: p.budgetItems || [], recommendedTasks: p.recommendedTasks || [] };
          await uP({ documents: [...(aP.documents || []), doc], budget: mergeBud([...(aP.budget || [])], p.budgetItems, docId) });
          if ((p.recommendedTasks || []).length > 0) addSug(p.recommendedTasks.map((t, j) => ({ ...t, id: Date.now().toString() + j, selected: true, sourceDocId: docId })));
        } else {
          const raw = await apiFile(blk, `Summarise this ${bd.docType} document in 2-3 sentences. Return ONLY JSON: {"summary":"...","keyInfo":["point"]}`);
          const p = parseJ(raw);
          const docId = Date.now().toString() + i;
          const doc = { id: docId, name: bd.name, type: bd.docType, date: new Date().toISOString().split("T")[0], summary: p.summary || "", keyInfo: p.keyInfo || [], budgetItems: [], recommendedTasks: [] };
          await uP({ documents: [...(aP.documents || []), doc] });
        }
        setBulkDocs(p => p.map(d => d.id === bd.id ? { ...d, status: "done" } : d));
      } catch (e) {
        setBulkDocs(p => p.map(d => d.id === bd.id ? { ...d, status: "error", error: e.message } : d));
      }
    }
    setBulkDocProg(""); setBulkDocProc(false);
    setPTab("documents");
  };

  const removeDoc = async (doc) => {
    const docBudCats = (doc.budgetItems || []).map(b => (b.category || "").toLowerCase());
    const budToRemove = (aP.budget || []).filter(b => b.sourceDocId === doc.id || (!b.sourceDocId && docBudCats.includes((b.category || "").toLowerCase())));
    const taskToRemove = (aP.tasks || []).filter(t => t.sourceDocId === doc.id);
    const remBudIds = new Set(budToRemove.map(b => b.id));
    const remTaskIds = new Set(taskToRemove.map(t => t.id));
    await uP({
      documents: (aP.documents || []).filter(d => d.id !== doc.id),
      budget: (aP.budget || []).filter(b => !remBudIds.has(b.id)),
      tasks: (aP.tasks || []).filter(t => !remTaskIds.has(t.id))
    });
    setConfirmDocDel(null);
  };

  const scanNotes = async () => {
    setSgT(true); const h = sess[aId] || [];
    if (!h.length) { setSgT(false); return; }
    try {
      const raw = await api(`Review NDIS SC notes for pending follow-ups.\nNOTES:\n${h.slice(-10).map(s => `[${s.date}]: ${s.narrative}`).join("\n\n")}\nEXISTING: ${(aP.tasks || []).map(t => t.task).join(", ") || "None"}\nReturn ONLY JSON array: [{"task":"...","priority":"high|medium|low","source":"Progress Notes","reason":"..."}]`, 800);
      const t = JSON.parse(raw);
      if (Array.isArray(t) && t.length > 0) addSug(t.map((x, i) => ({ ...x, id: Date.now().toString() + i, selected: true })));
    } catch {}
    setSgT(false);
  };

  const renderHL = (text, repeats, allE) => {
    if (!repeats || !repeats.length) return <span>{text}</span>;
    let parts = [{ text, hl: false, d: null }];
    repeats.forEach(({ text: rt, previousDate: pd }) => {
      parts = parts.flatMap(p => {
        if (p.hl) return [p];
        const i = p.text.toLowerCase().indexOf(rt.toLowerCase());
        if (i === -1) return [p];
        return [{ text: p.text.substring(0, i), hl: false, d: null }, { text: p.text.substring(i, i + rt.length), hl: true, d: pd }, { text: p.text.substring(i + rt.length), hl: false, d: null }].filter(x => x.text);
      });
    });
    return <>{parts.map((p, i) => p.hl
      ? <mark key={i} style={{ background: "#ffe082", borderRadius: 3, cursor: "pointer", padding: "1px 3px", borderBottom: "2px solid #f39c12" }}
          onMouseEnter={e => setTip({ v: true, t: `Previously on ${p.d}`, x: e.clientX, y: e.clientY })}
          onMouseLeave={() => setTip({ v: false, t: "", x: 0, y: 0 })}
          onClick={() => { const prev = (allE || []).find(e => e.date === p.d); setCmpM({ newText: p.text, previousDate: p.d, previousEntry: prev || null }); }}>{p.text}</mark>
      : <span key={i}>{p.text}</span>)}</>;
  };

  const dapSections = txt => [["DATA", "#e8f5e9", "#2e7d32"], ["ASSESSMENT", "#e3f2fd", "#1565c0"], ["PLAN", "#fff8e1", "#f57f17"]].map(([l, bg, c]) => {
    const m = txt.match(new RegExp(`${l}:\\n([\\s\\S]*?)(?=\\n\\n[A-Z]+:|$)`)); return { label: l, bg, color: c, content: m ? m[1].trim() : "" };
  });

  return (
    <div style={{ fontFamily: "system-ui,sans-serif", maxWidth: 900, margin: "0 auto", padding: "20px 16px", background: "#f5f7fb", minHeight: "100vh" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      {tip.v && <div style={{ position: "fixed", top: tip.y - 36, left: tip.x - 10, background: "#1a3a5c", color: "#fff", padding: "6px 12px", borderRadius: 6, fontSize: 12, zIndex: 9999, pointerEvents: "none", whiteSpace: "nowrap" }}>{tip.t}</div>}

      {/* Alert popup */}
      {view === "profile" && aC && actAl.length > 0 && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 10001, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ background: "#fff", borderRadius: 16, maxWidth: 520, width: "100%", boxShadow: "0 20px 60px rgba(0,0,0,.35)", overflow: "hidden" }}>
            <div style={{ background: "#c0392b", padding: "16px 20px", display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 22 }}>🚨</span>
              <div><div style={{ color: "#fff", fontWeight: 700, fontSize: 16 }}>Alert{actAl.length > 1 ? "s" : ""} — {aC.name}</div></div>
            </div>
            <div style={{ padding: "16px 20px", maxHeight: 360, overflowY: "auto" }}>
              {actAl.map(a => <div key={a.id} style={{ background: "#fff8f0", border: "1px solid #f5cba7", borderRadius: 10, padding: "12px 14px", marginBottom: 10, borderLeft: "4px solid #e67e22" }}><div style={{ fontSize: 14, color: "#333", lineHeight: 1.6 }}>{a.text}</div><div style={{ fontSize: 11, color: "#999", marginTop: 4 }}>Added {a.createdAt}</div></div>)}
            </div>
            <div style={{ padding: "12px 20px", borderTop: "1px solid #eee", display: "flex", justifyContent: "flex-end" }}>
              <button onClick={() => actAl.forEach(a => setDmA(p => ({ ...p, [a.id]: true })))} style={{ background: "#c0392b", color: "#fff", border: "none", borderRadius: 8, padding: "10px 24px", cursor: "pointer", fontWeight: 700 }}>Acknowledged</button>
            </div>
          </div>
        </div>
      )}

      {/* Compare modal */}
      {cmpM && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.5)", zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={() => setCmpM(null)}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 24, maxWidth: 780, width: "100%", maxHeight: "85vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}>
              <div style={{ fontWeight: 700, fontSize: 16, color: "#1a3a5c" }}>🔍 Repeat Comparison</div>
              <button onClick={() => setCmpM(null)} style={{ background: "#eee", border: "none", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontWeight: 700 }}>✕</button>
            </div>
            <div style={{ background: "#fff3cd", borderRadius: 10, padding: "12px 16px", marginBottom: 16, fontSize: 13, color: "#856404", lineHeight: 1.5 }}>
              ⚠️ The highlighted text overlaps with a previous session on <b>{cmpM.previousDate}</b>. Edit your note to show what's <b>new or different</b>.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#e74c3c", marginBottom: 8, letterSpacing: 1 }}>YOUR NEW NOTE — REPEATED TEXT</div>
                <div style={{ background: "#fff8f0", border: "2px solid #ffe082", borderRadius: 10, padding: 16, fontSize: 13, lineHeight: 1.7 }}>
                  <mark style={{ background: "#ffe082", padding: "2px 4px", borderRadius: 3 }}>{cmpM.newText}</mark>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#1a3a5c", marginBottom: 8, letterSpacing: 1 }}>PREVIOUS — {cmpM.previousDate}</div>
                <div style={{ background: "#f0f7ff", border: "2px solid #1a3a5c", borderRadius: 10, padding: 16, fontSize: 13, lineHeight: 1.7 }}>
                  {cmpM.previousEntry ? (<div>
                    {cmpM.previousEntry.title && <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 8, fontSize: 12 }}>{cmpM.previousEntry.title}</div>}
                    <div style={{ color: "#333" }}>{cmpM.previousEntry.narrative}</div>
                    {cmpM.previousEntry.dapText && <details style={{ marginTop: 10 }}><summary style={{ fontSize: 11, fontWeight: 600, color: "#1a3a5c", cursor: "pointer" }}>View full DAP</summary><div style={{ marginTop: 8, fontSize: 12, color: "#555", lineHeight: 1.6, whiteSpace: "pre-wrap", background: "#f8f9fc", borderRadius: 6, padding: 10 }}>{cmpM.previousEntry.dapText}</div></details>}
                  </div>) : <span style={{ color: "#aaa" }}>Previous note not available.</span>}
                </div>
              </div>
            </div>
            <div style={{ marginTop: 16, display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button onClick={() => { setCmpM(null); setEdit("dap"); }} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>✏️ Edit DAP</button>
              <button onClick={() => { setCmpM(null); setEdit("nar"); }} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>✏️ Edit Narrative</button>
              <button onClick={() => setCmpM(null)} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "10px 18px", cursor: "pointer", fontWeight: 600 }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Budget edit modal */}
      {eBud && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={() => setEBud(null)}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 24, maxWidth: 560, width: "100%", maxHeight: "85vh", overflowY: "auto" }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 18 }}>
              <div style={{ fontWeight: 700, fontSize: 16, color: "#1a3a5c" }}>✏️ Edit Budget Item</div>
              <button onClick={() => setEBud(null)} style={{ background: "#eee", border: "none", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontWeight: 700 }}>✕</button>
            </div>
            {[["category", "Category"], ["supportPurpose", "Support Purpose"]].map(([f, l]) => <div key={f} style={{ marginBottom: 12 }}><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>{l}</label><input value={eBud[f] || ""} onChange={e => setEBud(p => ({ ...p, [f]: e.target.value }))} style={inp} /></div>)}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
              {[["totalFunded", "Total ($)"], ["used", "Used ($)"], ["remaining", "Remaining ($)"]].map(([f, l]) => <div key={f}><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>{l}</label><input type="number" value={eBud[f] || ""} onChange={e => { const v = parseFloat(e.target.value) || 0; setEBud(p => { const u = { ...p, [f]: v }; if (f === "totalFunded") u.remaining = Math.max(v - (u.used || 0), 0); if (f === "used") u.remaining = Math.max((u.totalFunded || 0) - v, 0); if (f === "remaining") u.used = Math.max((u.totalFunded || 0) - v, 0); return u; }); }} style={inp} /></div>)}
            </div>
            {[["whatItCanBeUsedFor", "What It Can Be Used For"], ["recommendedSupports", "Recommended Supports"]].map(([f, l]) => <div key={f} style={{ marginBottom: 12 }}><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>{l}</label><textarea value={eBud[f] || ""} onChange={e => setEBud(p => ({ ...p, [f]: e.target.value }))} rows={3} style={{ ...inp, resize: "vertical" }} /></div>)}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={async () => { await uP({ budget: aP.budget.map(b => b.id === eBud.id ? eBud : b) }); setEBud(null); }} style={{ background: "#2ecc71", color: "#fff", border: "none", borderRadius: 8, padding: "10px 22px", cursor: "pointer", fontWeight: 700 }}>Save</button>
              <button onClick={() => setEBud(null)} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "10px 16px", cursor: "pointer", fontWeight: 600 }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* BULK IMPORT MODAL */}
      {shBulk && aC && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.55)", zIndex: 10001, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 16, maxWidth: 860, width: "100%", maxHeight: "92vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 60px rgba(0,0,0,.35)", overflow: "hidden" }}>
            <div style={{ background: "linear-gradient(135deg, #1a3a5c 0%, #2c5f8a 100%)", padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 24 }}>📥</span>
                <div>
                  <div style={{ color: "#fff", fontWeight: 700, fontSize: 17 }}>Bulk Note Import</div>
                  <div style={{ color: "#8eb4d4", fontSize: 12 }}>{aC.name} · {bulkStep === "input" ? "Paste your notes" : bulkStep === "preview" ? `${bulkParsed.length} notes parsed` : "Saving..."}</div>
                </div>
              </div>
              <button onClick={closeBulk} style={{ background: "rgba(255,255,255,.15)", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 700 }}>✕</button>
            </div>
            <div style={{ display: "flex", borderBottom: "1px solid #eee", flexShrink: 0 }}>
              {[["input", "1. Paste Notes"], ["preview", "2. Review & Edit"], ["saving", "3. Save"]].map(([k, l]) => (
                <div key={k} style={{ flex: 1, padding: "12px 16px", textAlign: "center", fontSize: 12, fontWeight: 700, color: bulkStep === k ? "#1a3a5c" : "#bbb", borderBottom: bulkStep === k ? "3px solid #1a3a5c" : "3px solid transparent", background: bulkStep === k ? "#f0f7ff" : "transparent" }}>{l}</div>
              ))}
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
              {bulkStep === "input" && (<>
                <div style={{ background: "#f0f7ff", borderRadius: 10, padding: "14px 16px", marginBottom: 16, fontSize: 13, color: "#1a3a5c", lineHeight: 1.6 }}>
                  <b>How it works:</b> Paste all your notes below — they can be from different dates, different SCs, and different durations. The AI will separate each note automatically.
                </div>
                <div style={{ background: "#fff8e1", borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 12, color: "#856404" }}>
                  💡 <b>Tip:</b> Include dates, durations (e.g. 3.75H, 0.25 hrs) where possible. The AI handles messy formats.
                </div>
                <textarea value={bulkT} onChange={e => setBulkT(e.target.value)} rows={16}
                  placeholder={"Paste all your notes here. For example:\n\n📅 12/03/2024 ⏱ 0.75 hrs\nSpoke with participant re upcoming plan review...\n\n📅 15/03/2024 ⏱ 0.50 hrs\nFollowed up with OT regarding AT assessment..."}
                  style={{ ...inp, fontSize: 13, resize: "vertical", minHeight: 280, lineHeight: 1.6 }} autoFocus />
                {bulkProg && <div style={{ marginTop: 12, background: bulkProg.includes("Failed") ? "#fff0f0" : "#f0f7ff", borderRadius: 8, padding: "12px 16px", fontSize: 13, color: bulkProg.includes("Failed") ? "#c0392b" : "#1a3a5c", display: "flex", alignItems: "center", gap: 10 }}>
                  {!bulkProg.includes("Failed") && <div style={{ width: 18, height: 18, border: "3px solid #1a3a5c", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite" }} />}
                  {bulkProg}
                </div>}
              </>)}
              {bulkStep === "preview" && (<>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div style={{ fontSize: 13, color: "#555" }}><b style={{ color: "#1a3a5c" }}>{bulkParsed.length}</b> notes · <b style={{ color: "#2ecc71" }}>{selCount}</b> selected</div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => setBulkParsed(p => p.map(e => ({ ...e, selected: true })))} style={{ background: "#f0f4ff", border: "none", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>Select All</button>
                    <button onClick={() => setBulkParsed(p => p.map(e => ({ ...e, selected: false })))} style={{ background: "#f0f4ff", border: "none", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>Deselect All</button>
                  </div>
                </div>
                {bulkParsed.map((ent, idx) => (
                  <div key={ent.id} style={{ background: ent.selected ? "#fff" : "#fafafa", borderRadius: 12, padding: 16, marginBottom: 12, boxShadow: "0 1px 4px rgba(0,0,0,.06)", border: ent.selected ? "2px solid #1a3a5c" : "2px solid #eee", opacity: ent.selected ? 1 : 0.6, transition: "all .2s" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                      <input type="checkbox" checked={ent.selected} onChange={e => bulkEditField(idx, "selected", e.target.checked)} style={{ width: 18, height: 18, cursor: "pointer" }} />
                      <div style={{ background: "#e8f0fb", borderRadius: 6, padding: "4px 10px", fontWeight: 700, fontSize: 12, color: "#1a3a5c" }}>Note {idx + 1}</div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>DATE</label>
                        <input type="date" value={ent.date} onChange={e => bulkEditField(idx, "date", e.target.value)} style={{ ...inp, fontSize: 12, padding: "7px 10px" }} />
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>DURATION (mins)</label>
                        <input type="number" value={ent.duration} onChange={e => bulkEditField(idx, "duration", parseInt(e.target.value) || 0)} style={{ ...inp, fontSize: 12, padding: "7px 10px" }} />
                        {ent.duration > 0 && <div style={{ fontSize: 10, color: "#999", marginTop: 2 }}>{(ent.duration / 60).toFixed(2)} hrs</div>}
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>TITLE</label>
                        <input value={ent.title} onChange={e => bulkEditField(idx, "title", e.target.value)} style={{ ...inp, fontSize: 12, padding: "7px 10px" }} />
                      </div>
                    </div>
                    <div style={{ marginBottom: 10 }}>
                      <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>SUMMARY</label>
                      <div style={{ fontSize: 12, color: "#444", lineHeight: 1.5, background: "#f8f9fc", borderRadius: 6, padding: "8px 10px" }}>{ent.summary}</div>
                    </div>
                    <details style={{ cursor: "pointer" }}>
                      <summary style={{ fontSize: 12, fontWeight: 600, color: "#1a3a5c", marginBottom: 6 }}>View full narrative & original text</summary>
                      <div style={{ marginTop: 8 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>NARRATIVE</label>
                        <textarea value={ent.narrative} onChange={e => bulkEditField(idx, "narrative", e.target.value)} rows={3} style={{ ...inp, fontSize: 12, resize: "vertical" }} />
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>ORIGINAL DESCRIPTION</label>
                        <textarea value={ent.description} onChange={e => bulkEditField(idx, "description", e.target.value)} rows={3} style={{ ...inp, fontSize: 12, resize: "vertical", background: "#fafafa" }} />
                      </div>
                    </details>
                  </div>
                ))}
              </>)}
              {bulkStep === "saving" && (
                <div style={{ textAlign: "center", padding: "60px 20px" }}>
                  <div style={{ width: 60, height: 60, border: "4px solid #eee", borderTopColor: "#2ecc71", borderRadius: "50%", animation: "spin 1s linear infinite", margin: "0 auto 20px" }} />
                  <div style={{ fontWeight: 700, fontSize: 18, color: "#1a3a5c", marginBottom: 8 }}>{bulkSaved >= selCount ? "✅ All Done!" : `Saving ${bulkSaved} of ${selCount}...`}</div>
                  <div style={{ fontSize: 13, color: "#777" }}>{bulkSaved >= selCount ? "Notes added to timeline." : "Adding notes..."}</div>
                </div>
              )}
            </div>
            {bulkStep !== "saving" && (
              <div style={{ padding: "14px 24px", borderTop: "1px solid #eee", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0, background: "#fafbfd" }}>
                <button onClick={bulkStep === "preview" ? () => setBulkStep("input") : closeBulk} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "10px 18px", cursor: "pointer", fontWeight: 600 }}>{bulkStep === "preview" ? "← Back" : "Cancel"}</button>
                {bulkStep === "input" && (
                  <button onClick={handleBulkParse} disabled={bulkL || !bulkT.trim()} style={{ background: bulkL || !bulkT.trim() ? "#aaa" : "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "10px 24px", cursor: bulkL ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                    {bulkL && <div style={{ width: 16, height: 16, border: "2px solid #fff", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite" }} />}
                    {bulkL ? "Parsing..." : "✨ Parse Notes"}
                  </button>
                )}
                {bulkStep === "preview" && (
                  <button onClick={handleBulkSave} disabled={selCount === 0} style={{ background: selCount === 0 ? "#aaa" : "#2ecc71", color: "#fff", border: "none", borderRadius: 8, padding: "10px 24px", cursor: selCount === 0 ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 14 }}>💾 Save {selCount} Note{selCount !== 1 ? "s" : ""}</button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ background: "#1a3a5c", borderRadius: 12, padding: "18px 24px", marginBottom: 20, display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ background: "#2ecc71", borderRadius: 8, padding: "6px 12px", color: "#fff", fontWeight: 700, fontSize: 13 }}>NDIS</div>
        <div><div style={{ color: "#fff", fontWeight: 700, fontSize: 18 }}>SC Progress Note Tool</div><div style={{ color: "#8eb4d4", fontSize: 12 }}>Support Coordination · Audit-Ready · 🇦🇺 Australian English</div></div>
      </div>

      {/* Nav */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        <button style={nb(view === "home")} onClick={() => setView("home")}>🏠 Clients</button>
        <button style={nb(view === "write")} onClick={() => setView("write")}>📝 Write Note</button>
        {aC && <><button style={nb(view === "timeline")} onClick={() => setView("timeline")}>📅 Timeline</button><button style={nb(view === "profile")} onClick={() => setView("profile")}>👤 {aC.name}</button></>}
      </div>

      {/* HOME */}
      {view === "home" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 16, color: "#1a3a5c" }}>Your Clients ({cls.length})</div>
            <button onClick={() => { setShCF(true); setECId(null); setCForm(emCl); }} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontWeight: 600, fontSize: 13 }}>+ Add Client</button>
          </div>
          <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <button onClick={exportAll} style={{ background: "#2ecc71", color: "#fff", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", fontWeight: 600, fontSize: 12 }}>📤 Export Backup</button>
            <button onClick={() => { setShRes(true); setShExp(false); }} style={{ background: shRes ? "#ffe082" : "#f0f4ff", color: "#1a3a5c", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", fontWeight: 600, fontSize: 12 }}>📥 Restore Backup</button>
          </div>
          {shExp && (
            <div style={{ ...card, padding: 16, borderLeft: "4px solid #2ecc71", marginBottom: 14 }}>
              <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 8, fontSize: 13 }}>📤 Your Backup Data</div>
              <div style={{ fontSize: 12, color: "#777", marginBottom: 8 }}>Copy this text and save it somewhere safe:</div>
              <textarea value={expData} readOnly rows={5} style={{ ...inp, fontSize: 11, fontFamily: "monospace", resize: "vertical", background: "#f9f9f9" }} onFocus={e => e.target.select()} />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button onClick={() => { copyText(expData); setExpCopied(true); setTimeout(() => setExpCopied(false), 2000); }} style={{ background: expCopied ? "#2ecc71" : "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontWeight: 700 }}>{expCopied ? "✓ Copied!" : "📋 Copy to Clipboard"}</button>
                <button onClick={() => setShExp(false)} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}>Close</button>
              </div>
            </div>
          )}
          {shRes && (
            <div style={{ ...card, padding: 16, borderLeft: "4px solid #f39c12", marginBottom: 14 }}>
              <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 8, fontSize: 13 }}>📥 Restore from Backup</div>
              <textarea value={impData} onChange={e => setImpData(e.target.value)} rows={4} placeholder="Paste backup data here..." style={{ ...inp, fontSize: 12, resize: "vertical" }} />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button onClick={importAll} style={{ background: "#f39c12", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontWeight: 700 }}>Restore</button>
                <button onClick={() => setShRes(false)} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}>Cancel</button>
              </div>
            </div>
          )}
          {shCF && (
            <div style={{ ...card, padding: 20 }}>
              <div style={{ fontWeight: 700, marginBottom: 14, color: "#1a3a5c" }}>{eCId ? "Edit" : "New"} Client</div>
              {[["name", "Full Name *", "text"], ["ndisNumber", "NDIS Number", "text"], ["dob", "DOB", "date"]].map(([f, l, t]) => <div key={f} style={{ marginBottom: 12 }}><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>{l}</label><input type={t} value={cForm[f] || ""} onChange={e => setCForm(p => ({ ...p, [f]: e.target.value }))} style={inp} /></div>)}
              <div style={{ marginBottom: 16 }}><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>NDIS Plan Goals</label><textarea value={cForm.planGoals || ""} onChange={e => setCForm(p => ({ ...p, planGoals: e.target.value }))} rows={3} style={{ ...inp, resize: "vertical" }} /></div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={async () => { if (!cForm.name.trim()) return; const u = eCId ? cls.map(c => c.id === eCId ? { ...cForm, id: eCId } : c) : [...cls, { ...cForm, id: Date.now().toString() }]; await svC(u); setCForm(emCl); setShCF(false); setECId(null); }} style={{ background: "#2ecc71", color: "#fff", border: "none", borderRadius: 8, padding: "9px 20px", cursor: "pointer", fontWeight: 600 }}>Save</button>
                <button onClick={() => { setShCF(false); setECId(null); }} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "9px 16px", cursor: "pointer", fontWeight: 600 }}>Cancel</button>
              </div>
            </div>
          )}
          {cls.length === 0 && !shCF && <div style={{ ...card, padding: 48, textAlign: "center", color: "#aaa" }}>No clients yet.</div>}
          {cls.map(c => {
            const cS = sess[c.id] || [], cP = prof[c.id] || {}, cA = alts[c.id] || [];
            const pc = (cP.tasks || []).filter(t => t.status === "pending").length;
            return (
              <div key={c.id} style={{ ...card, padding: 18, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ cursor: "pointer", flex: 1 }} onClick={() => openCl(c.id, "profile")}>
                  <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 15 }}>{c.name}</div>
                  <div style={{ fontSize: 12, color: "#777", marginTop: 2, display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {c.ndisNumber && <span>NDIS: {c.ndisNumber}</span>}
                    <span>{cS.length} sessions · {cS.reduce((a, s) => a + Number(s.duration || 0), 0)} mins</span>
                    {pc > 0 && <span style={{ background: "#fff3cd", color: "#856404", borderRadius: 5, padding: "1px 7px", fontSize: 11, fontWeight: 600 }}>⚠ {pc} pending</span>}
                    {cA.length > 0 && <span style={{ background: "#fdebd0", color: "#a04000", borderRadius: 5, padding: "1px 7px", fontSize: 11, fontWeight: 600 }}>🚨 {cA.length} alert{cA.length > 1 ? "s" : ""}</span>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, marginLeft: 12 }}>
                  <button onClick={() => openCl(c.id, "profile")} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Profile</button>
                  <button onClick={() => openCl(c.id, "timeline")} style={{ background: "#f0f4ff", border: "none", borderRadius: 6, padding: "6px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>Timeline</button>
                  <button onClick={() => { setCForm({ name: c.name, ndisNumber: c.ndisNumber, dob: c.dob, planGoals: c.planGoals }); setECId(c.id); setShCF(true); }} style={{ background: "#f0f4ff", border: "none", borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>Edit</button>
                  <button onClick={async () => { await svC(cls.filter(x => x.id !== c.id)); const u = { ...sess }; delete u[c.id]; await svS(u); }} style={{ background: "#fff0f0", border: "none", borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#e74c3c" }}>Del</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* WRITE */}
      {view === "write" && (
        <div>
          <div style={{ ...card, padding: 20 }}>
            <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 14, fontSize: 15 }}>New Session Note</div>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>Client *</label>
              <select value={sn.clientId} onChange={e => setSn(p => ({ ...p, clientId: e.target.value }))} style={inp}>
                <option value="">Select client...</option>
                {cls.map(c => <option key={c.id} value={c.id}>{c.name}{c.ndisNumber ? ` (${c.ndisNumber})` : ""}</option>)}
              </select>
            </div>
            {sn.clientId && (() => { const cl = cls.find(c => c.id === sn.clientId), h = sess[sn.clientId] || []; return cl ? <div style={{ background: "#f0f7ff", borderRadius: 8, padding: "10px 14px", marginBottom: 12, fontSize: 12, color: "#1a3a5c" }}><b>Goals:</b> {cl.planGoals || "Not set"} · <b>{h.length}</b> sessions</div> : null; })()}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
              <div><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>Date</label><input type="date" value={sn.date} onChange={e => setSn(p => ({ ...p, date: e.target.value }))} style={inp} /></div>
              <div><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>Duration (mins)</label><input type="number" value={sn.duration} onChange={e => setSn(p => ({ ...p, duration: e.target.value }))} placeholder="e.g. 60" style={inp} /></div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>What did you do? *</label>
              <textarea value={sn.description} onChange={e => setSn(p => ({ ...p, description: e.target.value }))} rows={5} placeholder="Dump your notes here..." style={{ ...inp, resize: "vertical" }} />
            </div>
            {err && <div style={{ color: "#e74c3c", fontSize: 13, marginBottom: 10 }}>{err}</div>}
            <button onClick={handleGen} disabled={ld} style={{ background: ld ? "#aaa" : "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "11px 24px", cursor: ld ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 15, width: "100%" }}>{ld ? "Generating..." : "✨ Generate Progress Notes"}</button>
          </div>

          {gen && (
            <div>
              <div style={{ background: "#f0fff4", borderRadius: 12, padding: 16, marginBottom: 14, borderLeft: "4px solid #2ecc71" }}>
                <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 6, fontSize: 13 }}>🔍 Auto-Extracted</div>
                <div style={{ fontSize: 13, marginBottom: 4 }}><b style={{ color: "#2e7d32" }}>Goals:</b> {gen.goalsIdentified}</div>
                <div style={{ fontSize: 13 }}><b style={{ color: "#1565c0" }}>Actions:</b> {gen.actionsIdentified}</div>
              </div>
              {chkR && <div style={{ background: "#fff8e1", borderRadius: 10, padding: "10px 14px", marginBottom: 12, fontSize: 13, color: "#856404", display: "flex", alignItems: "center", gap: 8 }}><div style={{ width: 16, height: 16, border: "2px solid #856404", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite", flexShrink: 0 }} />Checking for repeats...</div>}
              {!chkR && reps.length > 0 && <div style={{ background: "#fff3cd", borderRadius: 10, padding: "12px 16px", marginBottom: 12, borderLeft: "4px solid #f39c12" }}><div style={{ fontSize: 14, fontWeight: 700, color: "#856404", marginBottom: 6 }}>⚠️ {reps.length} repeated section{reps.length > 1 ? "s" : ""} detected</div><div style={{ fontSize: 12, color: "#856404", lineHeight: 1.5 }}><span style={{ background: "#ffe082", padding: "1px 5px", borderRadius: 3, borderBottom: "2px solid #f39c12" }}>Yellow highlights</span> show overlapping text. <b>Click any highlight</b> to compare side-by-side.</div></div>}
              {!chkR && reps.length === 0 && <div style={{ background: "#f0fff4", borderRadius: 10, padding: "10px 14px", marginBottom: 12, fontSize: 13, color: "#2e7d32", borderLeft: "4px solid #2ecc71" }}>✅ No repeated work detected.</div>}
              <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 15, marginBottom: 12 }}>Generated Notes</div>

              {/* DAP */}
              <div style={{ ...card, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={{ fontWeight: 700, color: "#1a3a5c" }}>📄 DAP Note</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => setEdit(e => e === "dap" ? null : "dap")} style={{ background: edit === "dap" ? "#ffe082" : "#f0f4ff", border: "none", borderRadius: 6, padding: "5px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>{edit === "dap" ? "👁 Preview" : "✏️ Edit"}</button>
                    <button onClick={() => { copyText(eDap); setCp("d"); setTimeout(() => setCp(""), 2000); }} style={{ background: cp === "d" ? "#2ecc71" : "#f0f4ff", color: cp === "d" ? "#fff" : "#1a3a5c", border: "none", borderRadius: 6, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>{cp === "d" ? "✓ Copied" : "📋 Copy"}</button>
                  </div>
                </div>
                {edit === "dap" ? (
                  <div>
                    <div style={{ fontSize: 12, color: "#856404", background: "#fff8e1", borderRadius: 8, padding: "8px 12px", marginBottom: 10 }}>✏️ Edit your DAP note below.{reps.length > 0 ? " Update repeated sections to reflect new progress." : ""}</div>
                    <textarea value={eDap} onChange={e => setEDap(e.target.value)} rows={10} style={{ ...inp, fontSize: 13, resize: "vertical", lineHeight: 1.6 }} />
                  </div>
                ) : (
                  <div>{dapSections(eDap).map(s => <div key={s.label} style={{ background: s.bg, borderRadius: 8, padding: "10px 14px", marginBottom: 8 }}><div style={{ fontWeight: 700, fontSize: 11, color: s.color, marginBottom: 4, letterSpacing: 1 }}>{s.label}</div><div style={{ fontSize: 13, color: "#333", lineHeight: 1.6 }}>{renderHL(s.content, reps, sess[sn.clientId] || [])}</div></div>)}</div>
                )}
              </div>

              {/* Narrative */}
              <div style={{ ...card, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={{ fontWeight: 700, color: "#1a3a5c" }}>📝 Narrative</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => setEdit(e => e === "nar" ? null : "nar")} style={{ background: edit === "nar" ? "#ffe082" : "#f0f4ff", border: "none", borderRadius: 6, padding: "5px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>{edit === "nar" ? "👁 Preview" : "✏️ Edit"}</button>
                    <button onClick={() => { copyText(eNar); setCp("n"); setTimeout(() => setCp(""), 2000); }} style={{ background: cp === "n" ? "#2ecc71" : "#f0f4ff", color: cp === "n" ? "#fff" : "#1a3a5c", border: "none", borderRadius: 6, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>{cp === "n" ? "✓ Copied" : "📋 Copy"}</button>
                  </div>
                </div>
                {edit === "nar" ? (
                  <div>
                    <div style={{ fontSize: 12, color: "#856404", background: "#fff8e1", borderRadius: 8, padding: "8px 12px", marginBottom: 10 }}>✏️ Edit your narrative below.{reps.length > 0 ? " Rework repeated sections." : ""}</div>
                    <textarea value={eNar} onChange={e => setENar(e.target.value)} rows={6} style={{ ...inp, fontSize: 13, resize: "vertical", lineHeight: 1.6 }} />
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: "#333", lineHeight: 1.7, background: "#fafafa", borderRadius: 8, padding: "12px 14px" }}>{renderHL(eNar, reps, sess[sn.clientId] || [])}</div>
                )}
              </div>
              <button onClick={handleSave} disabled={sv} style={{ background: sv ? "#aaa" : "#2ecc71", color: "#fff", border: "none", borderRadius: 8, padding: "12px 24px", cursor: sv ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 15, width: "100%" }}>{sv ? "Saving..." : "💾 Save to Timeline"}</button>
            </div>
          )}
        </div>
      )}

      {/* TIMELINE */}
      {view === "timeline" && aC && (
        <div>
          <div style={{ ...card, padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 16 }}>{aC.name}</div>
              <div style={{ fontSize: 12, color: "#777", marginTop: 2 }}>{aH.length} sessions · {aH.reduce((a, s) => a + Number(s.duration || 0), 0)} mins</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => { setSn(s => ({ ...s, clientId: aId })); setView("write"); }} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>+ New Note</button>
              <button onClick={() => setShBulk(true)} style={{ background: "#7c3aed", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>📥 Bulk Import</button>
            </div>
          </div>
          {aH.length === 0 && <div style={{ ...card, padding: 48, textAlign: "center", color: "#aaa" }}>No sessions yet. <span style={{ cursor: "pointer", color: "#7c3aed", fontWeight: 600 }} onClick={() => setShBulk(true)}>Bulk import notes →</span></div>}
          <div style={{ position: "relative" }}>
            {aH.length > 0 && <div style={{ position: "absolute", left: 18, top: 0, bottom: 0, width: 2, background: "#dde3ee" }} />}
            {aH.map(ent => {
              const hasR = ent.repeats && ent.repeats.length > 0, isExp = expE === ent.id;
              return (
                <div key={ent.id} style={{ display: "flex", gap: 16, marginBottom: 16, position: "relative", zIndex: 1 }}>
                  <div style={{ flexShrink: 0, width: 36, display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 14 }}>
                    <div style={{ width: 14, height: 14, borderRadius: "50%", background: hasR ? "#f39c12" : ent.bulkImported ? "#7c3aed" : ent.imported ? "#9b59b6" : "#1a3a5c", border: "2px solid #fff", boxShadow: `0 0 0 2px ${hasR ? "#f39c12" : ent.bulkImported ? "#7c3aed" : ent.imported ? "#9b59b6" : "#1a3a5c"}` }} />
                  </div>
                  <div style={{ flex: 1, background: "#fff", borderRadius: 12, padding: 16, boxShadow: "0 1px 4px rgba(0,0,0,.06)", borderLeft: `4px solid ${hasR ? "#f39c12" : ent.bulkImported ? "#7c3aed" : ent.imported ? "#9b59b6" : "#1a3a5c"}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: "#1a3a5c", background: "#e8f0fb", borderRadius: 5, padding: "2px 8px" }}>{ent.date === "1900-01-01" ? "Unknown" : ent.date}</span>
                          <span style={{ fontSize: 12, color: "#777" }}>{ent.duration} mins{ent.duration > 0 ? ` (${(ent.duration / 60).toFixed(2)} hrs)` : ""}</span>
                          {ent.bulkImported && <span style={{ fontSize: 11, background: "#ede9fe", color: "#7c3aed", borderRadius: 5, padding: "2px 7px", fontWeight: 600 }}>Bulk Import</span>}
                          {ent.imported && !ent.bulkImported && <span style={{ fontSize: 11, background: "#f3e8ff", color: "#7c3aed", borderRadius: 5, padding: "2px 7px", fontWeight: 600 }}>Imported</span>}
                          {hasR && <span style={{ fontSize: 11, background: "#fff3cd", color: "#856404", borderRadius: 5, padding: "2px 7px", fontWeight: 600 }}>⚠ Repeated</span>}
                        </div>
                        <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 14, marginTop: 5 }}>{ent.title}</div>
                      </div>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => setExpE(isExp ? null : ent.id)} style={{ background: "#f0f4ff", border: "none", borderRadius: 6, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#1a3a5c" }}>{isExp ? "▲ Less" : "▼ Full"}</button>
                        <button onClick={async () => { await svS({ ...sess, [aId]: aH.filter(e => e.id !== ent.id) }); }} style={{ background: "#fff0f0", border: "none", borderRadius: 6, padding: "5px 10px", cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#e74c3c" }}>✕</button>
                      </div>
                    </div>
                    <div style={{ fontSize: 13, color: "#444", lineHeight: 1.6 }}>{ent.summary}</div>
                    {isExp && (
                      <div style={{ borderTop: "1px solid #eee", paddingTop: 12, marginTop: 12 }}>
                        {ent.dapText && <div style={{ marginBottom: 12 }}><div style={{ fontWeight: 700, fontSize: 12, color: "#1a3a5c", marginBottom: 6 }}>DAP NOTE</div>{dapSections(ent.dapText).filter(s => s.content).map(s => <div key={s.label} style={{ background: s.bg, borderRadius: 8, padding: "10px 14px", marginBottom: 6 }}><div style={{ fontWeight: 700, fontSize: 10, color: s.color, marginBottom: 4, letterSpacing: 1 }}>{s.label}</div><div style={{ fontSize: 13, color: "#333", lineHeight: 1.6 }}>{renderHL(s.content, ent.repeats, aH)}</div></div>)}</div>}
                        <div style={{ fontWeight: 700, fontSize: 12, color: "#1a3a5c", marginBottom: 6 }}>NARRATIVE</div>
                        <div style={{ fontSize: 13, color: "#333", lineHeight: 1.7, background: "#fafafa", borderRadius: 8, padding: "12px 14px" }}>{renderHL(ent.narrative, ent.repeats, aH)}</div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PROFILE */}
      {view === "profile" && aC && (
        <div>
          <div style={{ ...card, padding: 16, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 18 }}>{aC.name}</div>
              <div style={{ fontSize: 12, color: "#777", marginTop: 2 }}>{aC.ndisNumber && `NDIS: ${aC.ndisNumber}`}{aC.dob && ` · DOB: ${aC.dob}`}</div>
              {aC.planGoals && <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}><b>Goals:</b> {aC.planGoals}</div>}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={() => { setSn(s => ({ ...s, clientId: aId })); setView("write"); }} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>+ Note</button>
              <button onClick={() => setView("timeline")} style={{ background: "#f0f4ff", color: "#1a3a5c", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Timeline</button>
            </div>
          </div>

          {cAl.length > 0 && <div style={{ marginBottom: 10 }}>{cAl.map(a => <div key={a.id} style={{ background: "#fff3e0", border: "1px solid #f5cba7", borderLeft: "5px solid #e67e22", borderRadius: 10, padding: "11px 14px", marginBottom: 8, display: "flex", alignItems: "flex-start", gap: 10 }}><span style={{ fontSize: 18 }}>⚠️</span><div style={{ flex: 1 }}><div style={{ fontSize: 13, color: "#333", lineHeight: 1.6 }}>{a.text}</div><div style={{ fontSize: 11, color: "#999", marginTop: 3 }}>Added {a.createdAt}</div></div><button onClick={() => rmAl(a.id)} style={{ background: "#fdebd0", border: "1px solid #f0b27a", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "#a04000" }}>✓ Resolved</button></div>)}</div>}

          {shAI ? (
            <div style={{ background: "#fff3e0", border: "1px solid #f5cba7", borderRadius: 10, padding: 14, marginBottom: 12 }}>
              <textarea value={naT} onChange={e => setNaT(e.target.value)} rows={3} placeholder="e.g. Payment not received..." style={{ ...inp, border: "1px solid #f0b27a", background: "#fff" }} autoFocus />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button onClick={addAl} style={{ background: "#e67e22", color: "#fff", border: "none", borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontWeight: 700 }}>Add Alert</button>
                <button onClick={() => { setShAI(false); setNaT(""); }} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}>Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setShAI(true)} style={{ background: "#fff3e0", color: "#a04000", border: "1px dashed #e67e22", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontWeight: 600, fontSize: 13, marginBottom: 12, width: "100%" }}>🚨 + Add Alert</button>
          )}

          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            {[["budget", "💰 Budget"], ["tasks", "✅ Tasks"], ["documents", "📁 Docs"], ["addinfo", "➕ Add Info"]].map(([k, l]) => <button key={k} style={tb(pTab === k)} onClick={() => setPTab(k)}>{l}{k === "tasks" && (aP.tasks || []).filter(t => t.status === "pending").length > 0 && <span style={{ marginLeft: 5, background: "#e74c3c", color: "#fff", borderRadius: 10, padding: "1px 6px", fontSize: 10 }}>{(aP.tasks || []).filter(t => t.status === "pending").length}</span>}</button>)}
          </div>

          {/* BUDGET */}
          {pTab === "budget" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 15 }}>💰 NDIS Plan Budget</div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {aP.budget.length > 0 && !confirmClear && <button onClick={() => setConfirmClear(true)} style={{ background: "#fff0f0", color: "#e74c3c", border: "none", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>🗑 Clear All</button>}
                  {confirmClear && (<>
                    <span style={{ fontSize: 12, color: "#e74c3c", fontWeight: 600, lineHeight: "30px" }}>Sure?</span>
                    <button onClick={async () => { await uP({ budget: [] }); setConfirmClear(false); }} style={{ background: "#e74c3c", color: "#fff", border: "none", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 700 }}>Yes, clear</button>
                    <button onClick={() => setConfirmClear(false)} style={{ background: "#eee", border: "none", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Cancel</button>
                  </>)}
                  <button onClick={() => setShBP(v => !v)} style={{ background: shBP ? "#ffe082" : "#f0f4ff", color: "#1a3a5c", border: "none", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>📋 Paste Statement</button>
                </div>
              </div>
              {shBP && (
                <div style={{ ...card, padding: 16, borderLeft: "4px solid #f39c12" }}>
                  <textarea value={bpT} onChange={e => setBpT(e.target.value)} rows={4} placeholder="Paste budget statement..." style={{ ...inp, fontSize: 13, resize: "vertical" }} />
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={async () => { if (!bpT.trim()) return; setBpL(true); try { const raw = await api(`Extract budget utilisation. TEXT: ${bpT}\nReturn ONLY JSON array: [{"category":"...","used":0}]`, 600); const upd = JSON.parse(raw); if (Array.isArray(upd)) { const nb2 = aP.budget.map(b => { const m = upd.find(u => u.category.toLowerCase().includes(b.category.toLowerCase().substring(0, 8))); return m ? { ...b, used: m.used, remaining: Math.max((b.totalFunded || 0) - m.used, 0) } : b; }); await uP({ budget: nb2 }); setShBP(false); setBpT(""); } } catch {} setBpL(false); }} disabled={bpL} style={{ background: bpL ? "#aaa" : "#f39c12", color: "#fff", border: "none", borderRadius: 7, padding: "8px 16px", cursor: bpL ? "not-allowed" : "pointer", fontWeight: 600 }}>{bpL ? "Extracting..." : "Extract & Update"}</button>
                    <button onClick={() => setShBP(false)} style={{ background: "#eee", border: "none", borderRadius: 7, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}>Cancel</button>
                  </div>
                </div>
              )}
              {aP.budget.length === 0 && <div style={{ ...card, padding: 32, textAlign: "center", color: "#aaa" }}>No budget data. Upload an NDIS Plan in <b>Add Info</b>.</div>}
              {aP.budget.map(it => {
                const srcDoc = (aP.documents || []).find(d => d.id === it.sourceDocId);
                const srcExpired = srcDoc && isExpired(srcDoc.date);
                return (
                  <div key={it.id} style={{ ...card, padding: 18, borderLeft: srcExpired ? "4px solid #e74c3c" : undefined }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 14 }}>{it.category}</div>
                          {srcExpired && <span style={{ fontSize: 10, background: "#fde8e8", color: "#c0392b", borderRadius: 5, padding: "2px 7px", fontWeight: 700 }}>Source expired</span>}
                        </div>
                        {srcDoc && <div style={{ fontSize: 10, color: "#999", marginTop: 2 }}>Source: {srcDoc.name}{srcExpired ? " (expired)" : ""}</div>}
                      </div>
                      <button onClick={() => setEBud({ ...it })} style={{ background: "#f0f4ff", color: "#1a3a5c", border: "none", borderRadius: 6, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>✏️ Edit</button>
                    </div>
                    {it.supportPurpose && <div style={{ fontSize: 12, color: "#555", marginBottom: 6 }}>{it.supportPurpose}</div>}
                    <Bar u={it.used || 0} t={it.totalFunded || 0} />
                    {(it.whatItCanBeUsedFor || it.recommendedSupports) && (
                      <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                        {it.whatItCanBeUsedFor && <div style={{ background: "#f0f7ff", borderRadius: 8, padding: "10px 12px" }}><div style={{ fontSize: 11, fontWeight: 700, color: "#1565c0", marginBottom: 4 }}>WHAT IT CAN BE USED FOR</div><div style={{ fontSize: 12, color: "#333", lineHeight: 1.5 }}>{it.whatItCanBeUsedFor}</div></div>}
                        {it.recommendedSupports && <div style={{ background: "#f0fff4", borderRadius: 8, padding: "10px 12px" }}><div style={{ fontSize: 11, fontWeight: 700, color: "#2e7d32", marginBottom: 4 }}>RECOMMENDED SUPPORTS</div><div style={{ fontSize: 12, color: "#333", lineHeight: 1.5 }}>{it.recommendedSupports}</div></div>}
                      </div>
                    )}
                  </div>
                );
              })}
              {aP.budget.length > 0 && (
                <div style={{ background: "#1a3a5c", borderRadius: 12, padding: 16, color: "#fff", display: "flex", justifyContent: "space-around", flexWrap: "wrap", gap: 12 }}>
                  {[["Total Funded", aP.budget.reduce((a, b) => a + Number(b.totalFunded || 0), 0), "#fff"], ["Total Used", aP.budget.reduce((a, b) => a + Number(b.used || 0), 0), "#f39c12"], ["Remaining", aP.budget.reduce((a, b) => a + Number(b.remaining || 0), 0), "#2ecc71"]].map(([l, v, c]) => <div key={l} style={{ textAlign: "center" }}><div style={{ fontSize: 20, fontWeight: 700, color: c }}>${v.toLocaleString()}</div><div style={{ fontSize: 11, color: "#8eb4d4" }}>{l}</div></div>)}
                </div>
              )}
            </div>
          )}

          {/* TASKS */}
          {pTab === "tasks" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 15 }}>✅ Pending Tasks</div>
                <button onClick={scanNotes} disabled={sgT} style={{ background: sgT ? "#aaa" : "#1a3a5c", color: "#fff", border: "none", borderRadius: 7, padding: "6px 14px", cursor: sgT ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600 }}>{sgT ? "Scanning..." : "🔍 Scan Notes"}</button>
              </div>
              <div style={{ ...card, padding: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#555", marginBottom: 6 }}>Add task manually</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <input value={mTT} onChange={e => setMTT(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (!mTT.trim()) return; addSug([{ id: Date.now().toString(), task: mTT, priority: "medium", source: "SC Input", reason: "manually added", selected: true }]); setMTT(""); } }} placeholder="e.g. Follow up with OT re AT" style={{ flex: 1, ...inp }} />
                  <button onClick={() => { if (!mTT.trim()) return; addSug([{ id: Date.now().toString(), task: mTT, priority: "medium", source: "SC Input", reason: "manually added", selected: true }]); setMTT(""); }} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "9px 16px", cursor: "pointer", fontWeight: 600, fontSize: 13 }}>Add</button>
                </div>
              </div>
              {cSug.length > 0 && (
                <div style={{ background: "#fff8e1", borderRadius: 12, padding: 16, marginBottom: 16, borderLeft: "4px solid #f39c12" }}>
                  <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 10 }}>📋 Review Suggested Tasks</div>
                  {cSug.map((t, i) => <div key={t.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10, background: "#fff", borderRadius: 8, padding: "10px 12px" }}>
                    <input type="checkbox" checked={t.selected} onChange={e => updSug(i, { selected: e.target.checked })} style={{ marginTop: 3, cursor: "pointer" }} />
                    <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: "#333" }}>{t.task}</div><div style={{ fontSize: 11, color: "#777", marginTop: 2 }}>{t.source} · {t.reason}</div></div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: pri[t.priority] || "#777", background: `${pri[t.priority] || "#777"}20`, borderRadius: 5, padding: "2px 7px" }}>{t.priority}</span>
                  </div>)}
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button onClick={appTasks} style={{ background: "#2ecc71", color: "#fff", border: "none", borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontWeight: 700 }}>✅ Approve</button>
                    <button onClick={clrSug} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}>Dismiss</button>
                  </div>
                </div>
              )}
              {(aP.tasks || []).length === 0 && cSug.length === 0 && <div style={{ ...card, padding: 32, textAlign: "center", color: "#aaa" }}>No tasks yet.</div>}
              {["high", "medium", "low"].map(p => {
                const tasks = (aP.tasks || []).filter(t => t.priority === p);
                if (!tasks.length) return null;
                return (
                  <div key={p} style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: pri[p], letterSpacing: 1, marginBottom: 6, textTransform: "uppercase" }}>{p} priority</div>
                    {tasks.map(task => {
                      const ri = (aP.tasks || []).findIndex(t => t.id === task.id);
                      return (
                        <div key={task.id} style={{ background: "#fff", borderRadius: 10, padding: "12px 14px", marginBottom: 8, boxShadow: "0 1px 3px rgba(0,0,0,.06)", display: "flex", gap: 12, alignItems: "flex-start", borderLeft: `4px solid ${task.status === "done" ? "#ccc" : pri[p]}`, opacity: task.status === "done" ? 0.6 : 1 }}>
                          <input type="checkbox" checked={task.status === "done"} onChange={async e => { const nt = (aP.tasks || []).map((t, i) => i === ri ? { ...t, status: e.target.checked ? "done" : "pending" } : t); await uP({ tasks: nt }); }} style={{ marginTop: 3, cursor: "pointer" }} />
                          <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: "#333", textDecoration: task.status === "done" ? "line-through" : "none" }}>{task.task}</div><div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>{task.source} · {task.addedDate}</div></div>
                          <button onClick={async () => { await uP({ tasks: (aP.tasks || []).filter((_, i) => i !== ri) }); }} style={{ background: "none", border: "none", color: "#ccc", cursor: "pointer", fontSize: 16, fontWeight: 700 }}>✕</button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* DOCUMENTS */}
          {pTab === "documents" && (
            <div>
              <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 15, marginBottom: 14 }}>📁 Documents</div>
              {(() => {
                const allDocs = aP.documents || [];
                const expiredDocs = allDocs.filter(d => isExpired(d.date));
                const expiringDocs = allDocs.filter(d => { const dl = daysUntilExpiry(d.date); return dl !== null && dl > 0 && dl <= 60; });
                return (<>
                  {expiredDocs.length > 0 && (
                    <div style={{ background: "#fde8e8", borderRadius: 10, padding: "12px 16px", marginBottom: 12, borderLeft: "4px solid #e74c3c" }}>
                      <div style={{ fontWeight: 700, color: "#c0392b", fontSize: 13, marginBottom: 4 }}>⚠️ {expiredDocs.length} Expired Document{expiredDocs.length > 1 ? "s" : ""}</div>
                      <div style={{ fontSize: 12, color: "#c0392b", lineHeight: 1.5 }}>{expiredDocs.map(d => d.name).join(", ")} — no longer valid as NDIS supporting evidence. Updated reports may be required for plan reviews or change of circumstances.</div>
                    </div>
                  )}
                  {expiringDocs.length > 0 && (
                    <div style={{ background: "#fff8e1", borderRadius: 10, padding: "12px 16px", marginBottom: 12, borderLeft: "4px solid #f39c12" }}>
                      <div style={{ fontWeight: 700, color: "#856404", fontSize: 13, marginBottom: 4 }}>⏰ {expiringDocs.length} Document{expiringDocs.length > 1 ? "s" : ""} Expiring Soon</div>
                      <div style={{ fontSize: 12, color: "#856404", lineHeight: 1.5 }}>{expiringDocs.map(d => `${d.name} (${daysUntilExpiry(d.date)} days)`).join(", ")}</div>
                    </div>
                  )}
                </>);
              })()}
              {(aP.documents || []).length === 0 && <div style={{ ...card, padding: 32, textAlign: "center", color: "#aaa" }}>No documents yet. Add in <b>Add Info</b>.</div>}
              {(aP.documents || []).map(doc => {
                const docBudCats = (doc.budgetItems || []).map(b => (b.category || "").toLowerCase());
                const linkedBud = (aP.budget || []).filter(b => b.sourceDocId === doc.id || (!b.sourceDocId && docBudCats.includes((b.category || "").toLowerCase()))).length;
                const linkedTasks = (aP.tasks || []).filter(t => t.sourceDocId === doc.id).length;
                const expired = isExpired(doc.date);
                const daysLeft = daysUntilExpiry(doc.date);
                const expiringSoon = daysLeft !== null && daysLeft > 0 && daysLeft <= 60;
                return (
                  <div key={doc.id} style={{ ...card, borderLeft: expired ? "4px solid #e74c3c" : expiringSoon ? "4px solid #f39c12" : undefined }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 14 }}>{doc.name}</div>
                          {expired && <span style={{ fontSize: 10, background: "#fde8e8", color: "#c0392b", borderRadius: 5, padding: "2px 8px", fontWeight: 700 }}>⚠ EXPIRED</span>}
                          {expiringSoon && !expired && <span style={{ fontSize: 10, background: "#fff3cd", color: "#856404", borderRadius: 5, padding: "2px 8px", fontWeight: 700 }}>⏰ Expires in {daysLeft} days</span>}
                          {!expired && !expiringSoon && daysLeft !== null && <span style={{ fontSize: 10, background: "#e8f5e9", color: "#2e7d32", borderRadius: 5, padding: "2px 8px", fontWeight: 600 }}>✓ Current</span>}
                        </div>
                        <div style={{ fontSize: 11, color: "#777", marginTop: 2 }}>{doc.type} · {doc.date}{daysLeft !== null && !expired ? ` · Valid until ${new Date(new Date(doc.date).setFullYear(new Date(doc.date).getFullYear() + 1)).toISOString().split("T")[0]}` : ""}</div>
                      </div>
                      {confirmDocDel === doc.id ? (
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                          <span style={{ fontSize: 11, color: "#e74c3c", fontWeight: 600 }}>Remove{linkedBud > 0 ? ` + ${linkedBud} budget` : ""}{linkedTasks > 0 ? ` + ${linkedTasks} task${linkedTasks > 1 ? "s" : ""}` : ""}?</span>
                          <button onClick={() => removeDoc(doc)} style={{ background: "#e74c3c", color: "#fff", border: "none", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11, fontWeight: 700 }}>Yes</button>
                          <button onClick={() => setConfirmDocDel(null)} style={{ background: "#eee", border: "none", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600 }}>No</button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDocDel(doc.id)} style={{ background: "#fff0f0", border: "none", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "#e74c3c", flexShrink: 0 }}>Remove</button>
                      )}
                    </div>
                    <div style={{ fontSize: 13, color: "#444", marginTop: 8, lineHeight: 1.5 }}>{doc.summary}</div>
                    {expired && (
                      <div style={{ background: "#fde8e8", borderRadius: 8, padding: "8px 12px", marginTop: 8, fontSize: 12, color: "#c0392b", lineHeight: 1.5 }}>
                        ⚠️ <b>Expired as NDIS supporting document.</b> The NDIA requires reports and assessments to be less than 12 months old. This document can still be used for historical context but a new assessment may be needed.
                      </div>
                    )}
                    {expiringSoon && !expired && (
                      <div style={{ background: "#fff8e1", borderRadius: 8, padding: "8px 12px", marginTop: 8, fontSize: 12, color: "#856404", lineHeight: 1.5 }}>
                        ⏰ <b>Expiring soon.</b> This document will no longer be valid as an NDIS supporting document in {daysLeft} days. Consider requesting an updated report.
                      </div>
                    )}
                    {(doc.keyInfo || []).length > 0 && <div style={{ marginTop: 8 }}>{doc.keyInfo.map((k, i) => <div key={i} style={{ fontSize: 12, color: "#555", padding: "3px 0" }}>• {k}</div>)}</div>}
                    {(linkedBud > 0 || linkedTasks > 0) && (
                      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                        {linkedBud > 0 && <span style={{ fontSize: 11, background: "#e8f0fb", color: "#1a3a5c", borderRadius: 5, padding: "2px 8px", fontWeight: 600 }}>💰 {linkedBud} budget item{linkedBud > 1 ? "s" : ""}</span>}
                        {linkedTasks > 0 && <span style={{ fontSize: 11, background: "#e8f5e9", color: "#2e7d32", borderRadius: 5, padding: "2px 8px", fontWeight: 600 }}>✅ {linkedTasks} task{linkedTasks > 1 ? "s" : ""}</span>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ADD INFO */}
          {pTab === "addinfo" && (
            <div>
              <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 15, marginBottom: 14 }}>➕ Add Information</div>

              {/* BULK DOCUMENT UPLOAD */}
              <div style={{ ...card, padding: 20 }}>
                <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 10 }}>📎 Upload Documents (PDF/Image — multiple allowed)</div>
                <input ref={bulkFRef} type="file" accept=".pdf,image/*" multiple style={{ display: "none" }} onChange={e => { if (e.target.files.length > 0) handleBulkFiles(e.target.files); if (bulkFRef.current) bulkFRef.current.value = ""; }} />
                <div
                  onClick={() => bulkFRef.current.click()}
                  onDragOver={e => { e.preventDefault(); e.stopPropagation(); }}
                  onDrop={e => { e.preventDefault(); e.stopPropagation(); if (e.dataTransfer.files.length > 0) handleBulkFiles(e.dataTransfer.files); }}
                  style={{ border: "2px dashed #bbb", borderRadius: 10, padding: "28px 20px", textAlign: "center", cursor: "pointer", background: "#fafbfd", marginBottom: 14, transition: "border-color .2s" }}
                >
                  <div style={{ fontSize: 28, marginBottom: 6 }}>📄</div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#1a3a5c" }}>Click or drag & drop files here</div>
                  <div style={{ fontSize: 12, color: "#999", marginTop: 4 }}>PDF, PNG, JPG · Select multiple files at once</div>
                </div>

                {bulkDocs.length > 0 && (
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#1a3a5c" }}>{bulkDocs.length} file{bulkDocs.length > 1 ? "s" : ""} queued</div>
                      <div style={{ display: "flex", gap: 6 }}>
                        {bulkDocs.some(d => d.status === "pending") && !bulkDocProc && (
                          <button onClick={() => { setBulkDocs([]); }} style={{ background: "#fff0f0", color: "#e74c3c", border: "none", borderRadius: 7, padding: "6px 14px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>Clear All</button>
                        )}
                      </div>
                    </div>

                    {bulkDocs.map((bd, idx) => (
                      <div key={bd.id} style={{ background: bd.status === "done" ? "#f0fff4" : bd.status === "error" ? "#fff0f0" : bd.status === "processing" ? "#f0f7ff" : "#fff", borderRadius: 10, padding: "12px 14px", marginBottom: 8, border: `1px solid ${bd.status === "done" ? "#2ecc71" : bd.status === "error" ? "#e74c3c" : bd.status === "processing" ? "#3498db" : "#eee"}`, opacity: bd.status === "done" ? 0.7 : 1 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: bd.status === "pending" ? 10 : 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            {bd.status === "processing" && <div style={{ width: 14, height: 14, border: "2px solid #3498db", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite", flexShrink: 0 }} />}
                            {bd.status === "done" && <span style={{ color: "#2ecc71", fontWeight: 700 }}>✓</span>}
                            {bd.status === "error" && <span style={{ color: "#e74c3c", fontWeight: 700 }}>✕</span>}
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 600, color: "#333" }}>{bd.name}</div>
                              <div style={{ fontSize: 11, color: "#999" }}>{(bd.size / 1024).toFixed(1)} KB</div>
                            </div>
                          </div>
                          {bd.status === "pending" && (
                            <button onClick={() => setBulkDocs(p => p.filter(d => d.id !== bd.id))} style={{ background: "#fff0f0", border: "none", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "#e74c3c" }}>✕</button>
                          )}
                        </div>
                        {bd.status === "error" && <div style={{ fontSize: 11, color: "#e74c3c", marginTop: 4 }}>Error: {bd.error}</div>}
                        {bd.status === "pending" && (
                          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                            <div style={{ flex: 1, minWidth: 140 }}>
                              <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>TYPE</label>
                              <select value={bd.docType} onChange={e => setBulkDocs(p => p.map(d => d.id === bd.id ? { ...d, docType: e.target.value } : d))} style={{ ...inp, fontSize: 12, padding: "6px 10px" }}>{dTypes.map(t => <option key={t}>{t}</option>)}</select>
                            </div>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 700, color: "#777", display: "block", marginBottom: 3 }}>EXTRACT</label>
                              <div style={{ display: "flex", gap: 4 }}>
                                <button onClick={() => setBulkDocs(p => p.map(d => d.id === bd.id ? { ...d, extract: true } : d))} style={{ background: bd.extract ? "#1a3a5c" : "#f0f4ff", color: bd.extract ? "#fff" : "#1a3a5c", border: "none", borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600 }}>Budget & Tasks</button>
                                <button onClick={() => setBulkDocs(p => p.map(d => d.id === bd.id ? { ...d, extract: false } : d))} style={{ background: !bd.extract ? "#1a3a5c" : "#f0f4ff", color: !bd.extract ? "#fff" : "#1a3a5c", border: "none", borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600 }}>Store Only</button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {bulkDocProg && <div style={{ background: "#f0f7ff", borderRadius: 8, padding: "10px 14px", fontSize: 13, color: "#1a3a5c", display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}><div style={{ width: 16, height: 16, border: "2px solid #1a3a5c", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite", flexShrink: 0 }} />{bulkDocProg}</div>}

                    {bulkDocs.some(d => d.status === "pending") && !bulkDocProc && (
                      <button onClick={processBulkDocs} style={{ background: "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "11px 24px", cursor: "pointer", fontWeight: 700, fontSize: 14, width: "100%", marginTop: 10 }}>
                        ✨ Process {bulkDocs.filter(d => d.status === "pending").length} Document{bulkDocs.filter(d => d.status === "pending").length > 1 ? "s" : ""}
                      </button>
                    )}

                    {bulkDocs.length > 0 && bulkDocs.every(d => d.status === "done" || d.status === "error") && (
                      <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                        <div style={{ flex: 1, background: "#f0fff4", borderRadius: 8, padding: "10px 14px", fontSize: 13, color: "#2e7d32" }}>✅ {bulkDocs.filter(d => d.status === "done").length} processed{bulkDocs.some(d => d.status === "error") ? ` · ${bulkDocs.filter(d => d.status === "error").length} failed` : ""}. Check <b>Docs</b> and <b>Budget</b> tabs.</div>
                        <button onClick={() => setBulkDocs([])} style={{ background: "#eee", border: "none", borderRadius: 8, padding: "10px 14px", cursor: "pointer", fontWeight: 600, fontSize: 12 }}>Clear</button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Paste text */}
              <div style={{ ...card, padding: 20 }}>
                <div style={{ fontWeight: 700, color: "#1a3a5c", marginBottom: 10 }}>📋 Paste Document Text</div>
                <div style={{ marginBottom: 10 }}><label style={{ fontSize: 12, fontWeight: 600, color: "#555", display: "block", marginBottom: 4 }}>Document Type</label><select value={dTy} onChange={e => setDTy(e.target.value)} style={inp}>{dTypes.map(t => <option key={t}>{t}</option>)}</select></div>
                <textarea value={dpT} onChange={e => setDpT(e.target.value)} rows={6} placeholder="Paste document text here..." style={{ ...inp, fontSize: 13, resize: "vertical" }} />
                <button onClick={async () => { if (!dpT.trim()) return; await processDoc(dpT, dTy, `${dTy} — pasted`); setDpT(""); }} disabled={dPr} style={{ background: dPr ? "#aaa" : "#1a3a5c", color: "#fff", border: "none", borderRadius: 8, padding: "10px 20px", cursor: dPr ? "not-allowed" : "pointer", fontWeight: 600, marginTop: 10, width: "100%" }}>{dPr ? "Processing..." : "✨ Process & Extract"}</button>
              </div>
              {dPr && <div style={{ background: "#f0f7ff", borderRadius: 10, padding: "14px 16px", fontSize: 13, color: "#1a3a5c", textAlign: "center" }}>🤖 Extracting budget, tasks, and key info...</div>}
              {cSug.length > 0 && <div style={{ background: "#fff3cd", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#856404" }}>✅ Go to <b>Tasks</b> tab to review {cSug.length} suggested task{cSug.length > 1 ? "s" : ""}.</div>}
            </div>
          )}
        </div>
      )}
      {/* AI ASSISTANT BAR */}
      {aC && (
        <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 9000 }}>
          {aiOpen && (
            <div style={{ maxWidth: 900, margin: "0 auto", background: "#fff", borderTop: "2px solid #1a3a5c", borderRadius: "16px 16px 0 0", boxShadow: "0 -4px 24px rgba(0,0,0,.15)", display: "flex", flexDirection: "column", maxHeight: "55vh" }}>
              {/* Chat header */}
              <div style={{ padding: "12px 20px", borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 18 }}>🤖</span>
                  <div>
                    <div style={{ fontWeight: 700, color: "#1a3a5c", fontSize: 14 }}>NDIS Assistant</div>
                    <div style={{ fontSize: 11, color: "#999" }}>Ask about {aC.name}'s plan, notes, budget, or NDIS rules</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {aiChat.length > 0 && <button onClick={() => setAiChat([])} style={{ background: "#f0f4ff", border: "none", borderRadius: 6, padding: "5px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: "#1a3a5c" }}>Clear</button>}
                  <button onClick={() => setAiOpen(false)} style={{ background: "#eee", border: "none", borderRadius: 6, padding: "5px 10px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>▼</button>
                </div>
              </div>

              {/* Chat messages */}
              <div style={{ flex: 1, overflowY: "auto", padding: "14px 20px" }}>
                {aiChat.length === 0 && (
                  <div style={{ textAlign: "center", padding: "20px 0" }}>
                    <div style={{ fontSize: 13, color: "#999", marginBottom: 12 }}>Try asking things like:</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                      {[
                        "What's the budget remaining for capacity building?",
                        "Summarise what's been done in the last month",
                        "What tasks are still pending?",
                        "Is this participant eligible for SIL?",
                        "What should I prepare for the plan review?",
                        "What are the current NDIS hourly rates for SC?"
                      ].map((s, i) => (
                        <button key={i} onClick={() => { setAiQ(s); }} style={{ background: "#f0f7ff", border: "1px solid #d0e0f0", borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontSize: 12, color: "#1a3a5c", fontWeight: 500, textAlign: "left", maxWidth: 260 }}>{s}</button>
                      ))}
                    </div>
                  </div>
                )}
                {aiChat.map((m, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start", marginBottom: 10 }}>
                    <div style={{ maxWidth: "80%", position: "relative" }}>
                      <div style={{
                        background: m.role === "user" ? "#1a3a5c" : "#f0f7ff",
                        color: m.role === "user" ? "#fff" : "#333",
                        borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                        padding: "10px 14px",
                        fontSize: 13,
                        lineHeight: 1.6,
                        whiteSpace: "pre-wrap"
                      }}>
                        {m.text}
                      </div>
                      {m.role === "ai" && (
                        <button onClick={() => { copyText(m.text); setAiCopied(i); setTimeout(() => setAiCopied(null), 1500); }} style={{ position: "absolute", top: 6, right: 6, background: aiCopied === i ? "#2ecc71" : "rgba(255,255,255,.85)", color: aiCopied === i ? "#fff" : "#999", border: "none", borderRadius: 5, padding: "3px 7px", cursor: "pointer", fontSize: 10, fontWeight: 600 }}>{aiCopied === i ? "✓" : "📋"}</button>
                      )}
                    </div>
                  </div>
                ))}
                {aiLd && (
                  <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 10 }}>
                    <div style={{ background: "#f0f7ff", borderRadius: "14px 14px 14px 4px", padding: "10px 14px", display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ width: 14, height: 14, border: "2px solid #1a3a5c", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                      <span style={{ fontSize: 12, color: "#777" }}>Thinking...</span>
                    </div>
                  </div>
                )}
                <div ref={aiEndRef} />
              </div>

              {/* Input */}
              <div style={{ padding: "12px 20px", borderTop: "1px solid #eee", flexShrink: 0 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    ref={aiInputRef}
                    value={aiQ}
                    onChange={e => setAiQ(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); askAI(); } }}
                    placeholder="Ask about this participant, their plan, NDIS rules..."
                    style={{ flex: 1, padding: "10px 14px", borderRadius: 10, border: "1px solid #ddd", fontSize: 14, boxSizing: "border-box", outline: "none" }}
                    autoFocus
                  />
                  <button onClick={askAI} disabled={aiLd || !aiQ.trim()} style={{ background: aiLd || !aiQ.trim() ? "#aaa" : "#1a3a5c", color: "#fff", border: "none", borderRadius: 10, padding: "10px 18px", cursor: aiLd ? "not-allowed" : "pointer", fontWeight: 700, fontSize: 14, flexShrink: 0 }}>Ask</button>
                </div>
              </div>
            </div>
          )}

          {/* Collapsed bar */}
          {!aiOpen && (
            <div style={{ maxWidth: 900, margin: "0 auto", padding: "0 16px 12px" }}>
              <button onClick={() => setAiOpen(true)} style={{ width: "100%", background: "linear-gradient(135deg, #1a3a5c 0%, #2c5f8a 100%)", color: "#fff", border: "none", borderRadius: 12, padding: "12px 20px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: "0 4px 16px rgba(26,58,92,.3)", fontSize: 14, fontWeight: 600 }}>
                <span style={{ fontSize: 18 }}>🤖</span>
                Ask NDIS Assistant about {aC.name}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Spacer for fixed AI bar */}
      {aC && <div style={{ height: 70 }} />}
    </div>
  );
}