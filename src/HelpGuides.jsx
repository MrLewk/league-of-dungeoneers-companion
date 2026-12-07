import React, { useEffect, useLayoutEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronRight, Compass, X } from "lucide-react";
import helpIndex from "../site/help/index.json";
import { TOUR_STEPS, TOUR_SEEN_KEY } from "./lib/onboarding";

// Guides are markdown files in site/help/, loaded on demand so they stay out of the main bundle.
const loaders = import.meta.glob("/site/help/*.md", { query: "?raw", import: "default" });

export const startTour = () => window.dispatchEvent(new CustomEvent("lod-start-tour"));

// ---------- tiny markdown renderer (headings, lists, bold/italic/code, links, images, tips) ----------
function inline(text, palette, keyBase) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0, m, n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${keyBase}-${n++}`;
    if (t.startsWith("**")) out.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k} style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "0.85em", background: "#00000012", padding: "0 3px", borderRadius: 3 }}>{t.slice(1, -1)}</code>);
    else if (t.startsWith("[")) {
      const [, label, href] = t.match(/\[([^\]]+)\]\(([^)]+)\)/);
      out.push(<a key={k} href={href} target="_blank" rel="noreferrer" style={{ color: palette.crimson, textDecoration: "underline" }}>{label}</a>);
    } else out.push(<em key={k}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function stripFrontmatter(raw) {
  return raw.replace(/^---[\s\S]*?---\s*/, "");
}

function Markdown({ source, palette }) {
  const lines = stripFrontmatter(source).split("\n");
  const blocks = [];
  let i = 0;
  const body = { color: palette.ink, fontFamily: "Crimson Pro, serif", lineHeight: 1.55, overflowWrap: "anywhere" };
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) {
      const level = m[1].length;
      blocks.push(<div key={i} className={level === 1 ? "text-lg font-bold mt-1 mb-2" : "text-sm font-bold mt-4 mb-1.5"} style={{ fontFamily: "Cinzel, serif", color: level === 1 ? palette.crimson : palette.forestDark }}>{inline(m[2], palette, i)}</div>);
      i++;
    } else if ((m = l.match(/^!\[([^\]]*)\]\(([^)]+)\)\s*$/))) {
      blocks.push(<img key={i} src={m[2]} alt={m[1]} loading="lazy" className="my-2 rounded" style={{ maxWidth: "100%", maxHeight: 460, border: `1px solid ${palette.line}`, display: "block", marginLeft: "auto", marginRight: "auto" }} />);
      i++;
    } else if (/^>\s?/.test(l)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(<div key={i} className="my-2 px-3 py-2 rounded text-xs" style={{ ...body, background: "#A97A2A18", borderLeft: `3px solid ${palette.gold}` }}>{inline(buf.join(" "), palette, i)}</div>);
    } else if (/^(-|\d+\.)\s+/.test(l)) {
      const ordered = /^\d+\./.test(l);
      const items = [];
      while (i < lines.length && /^(-|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^(-|\d+\.)\s+/, ""));
      const Tag = ordered ? "ol" : "ul";
      blocks.push(<Tag key={i} className="my-1.5 pl-5 text-xs" style={{ ...body, listStyle: ordered ? "decimal" : "disc" }}>{items.map((t, j) => <li key={j} className="mb-1">{inline(t, palette, `${i}-${j}`)}</li>)}</Tag>);
    } else {
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|!\[|>|-\s|\d+\.\s)/.test(lines[i])) buf.push(lines[i++]);
      blocks.push(<p key={i} className="my-1.5 text-xs" style={body}>{inline(buf.join(" "), palette, i)}</p>);
    }
  }
  return <div>{blocks}</div>;
}

// ---------- guide library (list + reader) ----------
export function GuideLibrary({ palette, Panel, SectionTitle, icon }) {
  const [slug, setSlug] = useState(null);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const guides = [...helpIndex.guides].sort((a, b) => a.order - b.order);
  const shown = guides.filter((g) => !term || `${g.title} ${g.summary} ${g.headings.join(" ")}`.toLowerCase().includes(term));

  useEffect(() => {
    if (!slug) return;
    let live = true;
    setText("");
    const load = loaders[`/site/help/${slug}.md`];
    if (load) load().then((t) => live && setText(t)).catch(() => live && setText("Couldn't load this guide."));
    return () => { live = false; };
  }, [slug]);

  const open = guides.find((g) => g.slug === slug);
  return (
    <Panel>
      <div id="lod-guides" style={{ scrollMarginTop: 12 }}>
        <SectionTitle icon={icon}>Guides</SectionTitle>
        {!open && (
          <>
            <button onClick={startTour} className="w-full flex items-center gap-2 px-3 py-2.5 rounded mb-3 text-sm font-semibold" style={{ background: palette.crimsonDark, color: palette.parchment, fontFamily: "Cinzel, serif" }}>
              <Compass size={16} /> Take the tour
            </button>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search guides…" className="w-full px-3 py-2 rounded text-sm mb-2" style={{ background: "#fff", border: `1px solid ${palette.line}`, color: palette.ink, fontFamily: "Crimson Pro, serif" }} />
            {shown.length === 0 && <p className="text-xs italic" style={{ color: palette.inkSoft }}>No guide matches that.</p>}
            {shown.map((g) => (
              <button key={g.slug} onClick={() => setSlug(g.slug)} className="w-full text-left px-3 py-2.5 mb-1 rounded flex items-center justify-between gap-2" style={{ border: `1px solid ${palette.line}` }}>
                <span>
                  <span className="block text-sm font-semibold" style={{ color: palette.ink }}>{g.title}</span>
                  <span className="block text-[11px]" style={{ color: palette.inkSoft, fontFamily: "Crimson Pro, serif" }}>{g.summary}</span>
                </span>
                <ChevronRight size={16} style={{ color: palette.inkSoft, flexShrink: 0 }} />
              </button>
            ))}
          </>
        )}
        {open && (
          <>
            <button onClick={() => setSlug(null)} className="flex items-center gap-1 text-xs font-semibold mb-2" style={{ color: palette.crimson }}>
              <ArrowLeft size={14} /> All guides
            </button>
            {text ? <Markdown source={text} palette={palette} /> : <p className="text-xs italic" style={{ color: palette.inkSoft }}>Loading…</p>}
            {open.tab && (
              <button onClick={() => window.dispatchEvent(new CustomEvent("lod-goto-tab", { detail: open.tab }))} className="mt-3 text-xs font-bold px-3 py-2 rounded" style={{ background: palette.forestDark, color: palette.parchment, fontFamily: "Cinzel, serif" }}>
                Open the {open.title.replace(/ tab$/i, "")} tab
              </button>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

// ---------- spotlight tour ----------
const visibleTarget = (name) =>
  [...document.querySelectorAll(`[data-tour="${name}"]`)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

export function TourOverlay({ palette, goTab, onClose }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = TOUR_STEPS[i];

  const finish = useCallback(() => {
    try { localStorage.setItem(TOUR_SEEN_KEY, "1"); } catch (e) { /* storage unavailable */ }
    onClose();
  }, [onClose]);

  const measure = useCallback(() => {
    const el = step.target && visibleTarget(step.target);
    if (!el) { setRect(null); return; }
    el.scrollIntoView({ block: "nearest", inline: "center" });
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    if (step.tab) goTab(step.tab);
    const t = setTimeout(measure, 60);
    return () => clearTimeout(t);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const on = () => measure();
    const key = (e) => { if (e.key === "Escape") finish(); if (e.key === "ArrowRight") next(); if (e.key === "ArrowLeft") back(); };
    window.addEventListener("resize", on);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("keydown", key); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const last = i === TOUR_STEPS.length - 1;
  const next = () => (last ? finish() : setI(i + 1));
  const back = () => i > 0 && setI(i - 1);

  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const vw = typeof window !== "undefined" ? window.innerWidth : 400;
  // The app is scaled up on desktop with CSS zoom on #root, which would skew anything fixed-positioned
  // inside it. So the overlay is portalled to <body> (plain viewport pixels, matching getBoundingClientRect)
  // and only the card is zoomed to match the app's text size.
  const root = typeof document !== "undefined" ? document.getElementById("root") : null;
  const z = (root && parseFloat(getComputedStyle(root).zoom)) || 1;
  const cardVisW = Math.min(340 * z, vw - 24); // on-screen width
  const below = rect ? rect.top + rect.height / 2 < vh / 2 : true;
  const cardStyle = rect
    ? { top: below ? Math.min(rect.top + rect.height + 14, vh - 200 * z) / z : undefined, bottom: below ? undefined : (vh - rect.top + 14) / z, left: Math.max(12, Math.min(rect.left + rect.width / 2 - cardVisW / 2, vw - cardVisW - 12)) / z }
    : { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };

  return createPortal(
    <div role="dialog" aria-label="App tour" style={{ position: "fixed", inset: 0, zIndex: 100 }}>
      <div style={{ position: "absolute", inset: 0, background: rect ? "transparent" : "rgba(28,23,18,0.7)" }} onClick={() => {}} />
      {rect && <div style={{ position: "fixed", top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8, borderRadius: 10, boxShadow: "0 0 0 9999px rgba(28,23,18,0.7)", border: `2px solid ${palette.goldSoft}`, pointerEvents: "none", transition: "all .2s" }} />}
      <div style={{ position: "fixed", zoom: z, width: cardVisW / z, background: palette.parchment, border: `2px solid ${palette.gold}`, borderRadius: 10, padding: 14, boxShadow: "0 8px 30px rgba(0,0,0,.5)", ...cardStyle }}>
        <button onClick={finish} aria-label="Close tour" className="absolute" style={{ top: 8, right: 8, color: palette.inkSoft }}><X size={16} /></button>
        <div className="text-[10px] mb-1" style={{ color: palette.inkSoft, fontFamily: "JetBrains Mono, monospace" }}>{i + 1} / {TOUR_STEPS.length}</div>
        <div className="text-base font-bold mb-1" style={{ fontFamily: "Cinzel, serif", color: palette.crimson }}>{step.title}</div>
        <p className="text-xs mb-3" style={{ color: palette.ink, fontFamily: "Crimson Pro, serif", lineHeight: 1.5 }}>{step.body}</p>
        <div className="flex items-center justify-between gap-2">
          <button onClick={finish} className="text-xs" style={{ color: palette.inkSoft }}>Skip</button>
          <div className="flex gap-2">
            {i > 0 && <button onClick={back} className="text-xs font-semibold px-3 py-2 rounded" style={{ border: `1px solid ${palette.line}`, color: palette.ink }}>Back</button>}
            <button onClick={next} className="text-xs font-bold px-4 py-2 rounded" style={{ background: palette.crimson, color: palette.parchment, fontFamily: "Cinzel, serif" }}>{last ? "Finish" : "Next"}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
