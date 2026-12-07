import React, { useMemo, useRef, useState } from "react";
import { chartData, levelUps, summarise, normalizeHistory } from "./lib/history";

const mono = { fontFamily: "JetBrains Mono, monospace" };
const cinzel = { fontFamily: "Cinzel, serif" };

// One look per hero: colour, marker shape and line dash, so the charts never rely on colour alone.
const HERO_STYLES = [
  { c: "#7A1F2B", m: "circle", d: "" },
  { c: "#3E5240", m: "square", d: "6 3" },
  { c: "#3b5b8c", m: "triangle", d: "2 3" },
  { c: "#A97A2A", m: "diamond", d: "8 3 2 3" },
  { c: "#6a4b7a", m: "circle", d: "10 3" },
  { c: "#C4531E", m: "square", d: "3 3" },
];

const fmt = (v) => v.toLocaleString("en-GB");
const axisFmt = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : String(Math.round(v)));
const niceMax = (v) => {
  const p = Math.pow(10, Math.floor(Math.log10(v || 1)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};
const dateOf = (t) => (t ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

function Marker({ m, x, y, c, r = 3.6 }) {
  if (m === "square") return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} fill={c} />;
  if (m === "triangle") return <path d={`M${x} ${y - r - 0.6}L${x + r + 0.6} ${y + r}L${x - r - 0.6} ${y + r}Z`} fill={c} />;
  if (m === "diamond") return <path d={`M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`} fill={c} />;
  return <circle cx={x} cy={y} r={r} fill={c} />;
}

// Which charts exist for the current campaign, and the series each one draws. Series values line up
// with the records (null = the hero was not there).
function defsFor(view, d, simp, palette) {
  if (view === "party") {
    const out = {};
    out.wealth = { name: "Wealth", type: "line", unit: "c", series: [{ key: "w", name: "Total wealth", c: palette.gold, m: "circle", d: "", v: d.wealth }] };
    if (!simp.scenario) out.threat = { name: "Threat peak", type: "bars", series: [{ key: "t", name: "Peak Threat", c: palette.ember, v: d.threat }] };
    const mf = [];
    if (!simp.morale) mf.push({ key: "m", name: "Morale", c: palette.forest, m: "circle", d: "", v: d.morale });
    mf.push({ key: "f", name: "Rations", c: palette.inkSoft, m: "square", d: "5 3", v: d.food });
    out.mf = { name: simp.morale ? "Food" : "Morale & food", type: "line", series: mf };
    out.rests = { name: "Rests", type: "bars", series: [{ key: "r", name: "Rests taken", c: "#3b5b8c", v: d.rests }] };
    return out;
  }
  const hs = d.heroes.map((h, i) => ({ ...HERO_STYLES[i % HERO_STYLES.length], key: h.id, name: h.name, h }));
  const per = (f, extra = {}) => hs.map((s) => ({ key: s.key, name: s.name, c: s.c, m: s.m, d: s.d, v: f(s.h), ...extra }));
  return {
    xp: { name: "XP & level", type: "line", series: per((h) => h.xp, { lv: true }) },
    dmg: { name: "Damage taken", type: "bars", series: per((h) => h.dmg) },
    ko: { name: "Knock-outs", type: "bars", series: per((h) => h.ko) },
    low: { name: "Lowest HP", type: "line", unit: "%", series: per((h) => h.low) },
  };
}

function Chart({ palette, def, chart, d, from, to, sel, onSelect }) {
  const svgRef = useRef(null);
  const series = def.series;
  const idx = [];
  for (let i = from; i <= to; i++) idx.push(i);
  const W = 340, H = 200, pl = 34, pr = 10, pt = 12, pb = 24;
  const iw = W - pl - pr, ih = H - pt - pb;
  const vals = series.flatMap((s) => idx.map((i) => s.v[i])).filter((v) => v != null);
  const top = vals.length ? Math.max(...vals) : 1;
  let max = def.unit === "%" ? 100 : niceMax(top);
  if (!def.unit && chart !== "wealth" && chart !== "xp") max = Math.max(4, Math.ceil(Math.max(top, 1) / 4) * 4);
  const count = idx.length;
  const band = iw / count;
  const X = (j) => (def.type === "bars" ? pl + band * j + band / 2 : pl + (count === 1 ? iw / 2 : (j * iw) / (count - 1)));
  const Y = (v) => pt + ih - (v / (max || 1)) * ih;
  const selJ = sel != null ? idx.indexOf(sel) : -1;

  const pick = (e) => {
    const el = svgRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const f = (x - pl) / iw;
    const j = Math.max(0, Math.min(count - 1, Math.round(def.type === "bars" ? f * count - 0.5 : f * (count - 1))));
    onSelect(idx[j]);
  };

  const grid = [];
  for (let k = 0; k <= 4; k++) {
    const v = (max * k) / 4, y = Y(v);
    grid.push(
      <g key={k}>
        <line x1={pl} x2={W - pr} y1={y} y2={y} stroke={palette.line} strokeOpacity=".45" strokeDasharray={k ? "2 3" : "0"} />
        <text x={pl - 5} y={y + 3} textAnchor="end" style={{ ...mono, fontSize: 9, fill: palette.inkSoft }}>{axisFmt(v)}</text>
      </g>
    );
  }

  const lines = [];
  const marks = [];
  const bars = [];
  if (def.type === "line") {
    series.forEach((s) => {
      // Break the line wherever the hero has no record.
      let seg = [];
      const segs = [];
      idx.forEach((qi, j) => { if (s.v[qi] == null) { if (seg.length) segs.push(seg); seg = []; } else seg.push([X(j), Y(s.v[qi])]); });
      if (seg.length) segs.push(seg);
      segs.forEach((pts, k) => {
        if (series.length === 1 && pts.length > 1) lines.push(<path key={`${s.key}a${k}`} d={`M${pts[0][0]} ${pt + ih} ${pts.map((p) => `L${p[0]} ${p[1]}`).join(" ")} L${pts[pts.length - 1][0]} ${pt + ih}Z`} fill={s.c} fillOpacity=".12" />);
        if (pts.length > 1) lines.push(<polyline key={`${s.key}l${k}`} points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={s.c} strokeWidth="2" strokeDasharray={s.d || undefined} strokeLinejoin="round" />);
      });
      const ups = s.lv ? new Set(levelUps(d.heroes.find((h) => h.id === s.key)?.level || [])) : new Set();
      idx.forEach((qi, j) => {
        const v = s.v[qi];
        if (v == null) return;
        const up = ups.has(qi);
        marks.push(<Marker key={`${s.key}m${qi}`} m={s.m} x={X(j)} y={Y(v)} c={s.c} r={up ? 5.4 : 3.4} />);
        if (up) {
          const lvl = d.heroes.find((h) => h.id === s.key)?.level[qi];
          marks.push(<circle key={`${s.key}r${qi}`} cx={X(j)} cy={Y(v)} r="9" fill="none" stroke={s.c} strokeWidth="1.4" />);
          marks.push(<text key={`${s.key}t${qi}`} x={X(j)} y={Y(v) - 12} textAnchor="middle" style={{ ...mono, fontSize: 9, fill: s.c, fontWeight: 700 }}>L{lvl}</text>);
        }
      });
    });
  } else {
    const m = series.length || 1;
    const bw = Math.min(22, (band - 6) / m);
    idx.forEach((qi, j) => series.forEach((s, k) => {
      const v = s.v[qi];
      if (v == null) return;
      const x = X(j) - (bw * m) / 2 + k * bw, y = Y(v);
      bars.push(<rect key={`${s.key}b${qi}`} x={x + 0.5} y={y} width={Math.max(bw - 1, 1)} height={Math.max(pt + ih - y, 0)} rx="1.5" fill={s.c} fillOpacity={sel != null && sel !== qi ? 0.45 : 1} />);
      if (m > 1 && s.m && v > 0) bars.push(<Marker key={`${s.key}k${qi}`} m={s.m} x={x + bw / 2} y={y - 5} c={s.c} r={2.6} />);
    }));
  }

  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${def.name} chart`} style={{ width: "100%", height: "auto", display: "block", touchAction: "pan-y" }}>
      {grid}
      {idx.map((qi, j) => <text key={qi} x={X(j)} y={H - 8} textAnchor="middle" style={{ ...mono, fontSize: 9, fill: palette.inkSoft }}>#{qi + 1}</text>)}
      {selJ >= 0 && <line x1={X(selJ)} x2={X(selJ)} y1={pt} y2={pt + ih} stroke={palette.ink} strokeWidth="1.2" />}
      {lines}{bars}{marks}
      <rect x={pl} y={pt} width={iw} height={ih} fill="transparent" onPointerDown={pick} onPointerMove={(e) => { if (e.buttons) pick(e); }} />
    </svg>
  );
}

// Read-only charts built from the records saved each time the party exits a dungeon.
export function HistorySection({ palette, history, simplified }) {
  const h = useMemo(() => normalizeHistory(history), [history]);
  const d = useMemo(() => chartData(h), [h]);
  const simp = simplified || {};
  const [view, setView] = useState("party");
  const [chart, setChart] = useState("wealth");
  const [range, setRange] = useState(5);
  const [sel, setSel] = useState(null);
  const [off, setOff] = useState({});

  const heading = (
    <h2 className="flex items-baseline justify-between mb-2 text-xs font-bold uppercase" style={{ ...cinzel, color: palette.crimson, letterSpacing: "0.1em" }}>
      <span>History</span>
      <small className="normal-case font-normal text-[10px]" style={{ ...mono, color: palette.inkSoft, letterSpacing: 0 }}>{d.count === 0 ? "none recorded" : `${d.count} dungeon trip${d.count === 1 ? "" : "s"} recorded`}</small>
    </h2>
  );

  if (d.count === 0) {
    return (
      <section aria-label="History">
        {heading}
        <div className="rounded-lg p-4 text-center text-sm leading-snug" style={{ background: palette.panel, border: `1px solid ${palette.line}`, color: palette.inkSoft }}>
          <b className="block mb-1" style={{ ...cinzel, color: palette.ink }}>No history yet</b>
          The first record is saved when the party next exits a dungeon. Charts fill in from there.
        </div>
      </section>
    );
  }

  const defs = defsFor(view, d, simp, palette);
  const keys = Object.keys(defs);
  const active = defs[chart] ? chart : keys[0];
  const def = defs[active];
  const to = d.count - 1;
  const from = range === 0 ? 0 : Math.max(0, d.count - range);
  const heroIds = view === "heroes" ? d.heroes.map((x) => x.id) : [];
  const onIds = heroIds.filter((id) => !off[id]);
  const series = view === "heroes" ? def.series.filter((s) => !off[s.key]) : def.series;
  const shown = { ...def, series };
  const idxSel = sel != null && sel >= from && sel <= to ? sel : null;
  const read = idxSel != null ? idxSel : to;
  const rec = h.records[read];
  const lvlOf = (id) => d.heroes.find((x) => x.id === id)?.level[read];
  const switchView = (v) => { setView(v); setChart(v === "party" ? "wealth" : "xp"); setSel(null); };
  const toggleHero = (id) => { const next = { ...off, [id]: !off[id] }; if (heroIds.every((x) => next[x])) return; setOff(next); };

  return (
    <section aria-label="History">
      {heading}
      {d.heroes.length > 0 && (
        <div className="flex gap-1 p-1 rounded-xl mb-2" style={{ background: palette.parchmentDark }} role="tablist">
          {[["party", "Party"], ["heroes", "Heroes"]].map(([k, label]) => (
            <button key={k} role="tab" aria-selected={view === k} onClick={() => switchView(k)} className="flex-1 py-2 rounded-lg text-xs font-bold" style={{ ...cinzel, background: view === k ? palette.crimson : "transparent", color: view === k ? palette.parchment : palette.inkSoft }}>{label}</button>
          ))}
        </div>
      )}
      <div className="flex gap-1.5 overflow-x-auto scroll-hide mb-2 pb-0.5">
        {keys.map((k) => (
          <button key={k} onClick={() => { setChart(k); setSel(null); }} className="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold" style={{ ...mono, background: active === k ? palette.forest : palette.panel, color: active === k ? palette.parchment : palette.inkSoft, border: `1px solid ${active === k ? palette.forest : palette.line}` }}>{defs[k].name}</button>
        ))}
      </div>
      <div className="rounded-lg p-2.5" style={{ background: palette.panel, border: `1px solid ${palette.line}` }}>
        <div className="flex items-center justify-between mb-1">
          <div className="font-bold" style={{ ...cinzel, fontSize: 14, color: palette.ink }}>{def.name}</div>
          {d.count > 5 && (
            <div className="flex gap-1">
              {[[5, "Last 5"], [0, "All"]].map(([r, label]) => (
                <button key={r} onClick={() => { setRange(r); setSel(null); }} className="px-2 py-0.5 rounded-lg text-[10px] font-semibold" style={{ ...mono, background: range === r ? palette.charcoal : "transparent", color: range === r ? palette.parchment : palette.inkSoft, border: `1px solid ${range === r ? palette.charcoal : palette.line}` }}>{label}</button>
              ))}
            </div>
          )}
        </div>
        <p className="text-sm leading-snug mb-1.5" style={{ color: palette.inkSoft }}>{summarise(active, d, from, to, view === "heroes" ? new Set(onIds) : undefined)}</p>
        <Chart palette={palette} def={shown} chart={active} d={d} from={from} to={to} sel={idxSel} onSelect={setSel} />
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {(view === "heroes" ? def.series : series).map((s) => {
            const disabled = view === "heroes" && off[s.key];
            const Tag = view === "heroes" ? "button" : "span";
            return (
              <Tag key={s.key} {...(view === "heroes" ? { onClick: () => toggleHero(s.key), "aria-pressed": !disabled } : {})} className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold" style={{ ...mono, border: `1px solid ${palette.line}`, background: palette.panel, color: palette.ink, opacity: disabled ? 0.4 : 1, textDecoration: disabled ? "line-through" : "none" }}>
                <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"><line x1="0" x2="16" y1="6" y2="6" stroke={s.c} strokeWidth="2" strokeDasharray={s.d || undefined} /><Marker m={s.m || "square"} x={8} y={6} c={s.c} r={3} /></svg>
                {s.name}
              </Tag>
            );
          })}
        </div>
        <div className="mt-2 pt-2" style={{ borderTop: `1px dashed ${palette.line}` }} aria-live="polite">
          <div className="font-bold" style={{ ...cinzel, fontSize: 13, color: palette.ink }}>#{read + 1} {rec.n || "Dungeon trip"}</div>
          <div className="text-[10px] mb-1" style={{ ...mono, color: palette.inkSoft }}>{dateOf(rec.t)} · Exit Dungeon{idxSel == null ? " · latest" : ""}</div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold" style={mono}>
            {series.map((s) => {
              const v = s.v[read];
              return (
                <span key={s.key} className="flex items-center gap-1.5">
                  <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true"><Marker m={s.m || "square"} x={7} y={5} c={s.c} r={3.4} /></svg>
                  {view === "heroes" ? `${s.name} ` : ""}{v == null ? "–" : `${fmt(v)}${def.unit || ""}`}{s.lv && v != null && lvlOf(s.key) != null ? ` (L${lvlOf(s.key)})` : ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <p className="text-xs italic leading-snug mt-2" style={{ color: palette.inkSoft }}>A record is saved each time the party exits a dungeon. It only ever grows from now, and Campaigns has a Reset history button. Damage is counted from changes to HP away from a settlement, so manual HP edits count too.</p>
    </section>
  );
}
