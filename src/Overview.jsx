import React, { useRef, useState } from "react";
import { ChevronRight, Check, CircleCheck } from "lucide-react";

const mono = { fontFamily: "JetBrains Mono, monospace" };
const cinzel = { fontFamily: "Cinzel, serif" };


const meterColor = (p, pct) => (pct < 35 ? p.crimson : pct < 65 ? p.ember : p.forest);
const toneColor = (p, t) => (t === "warn" ? p.ember : t === "ok" ? p.forest : p.ink);

const Heading = ({ p, children, hint }) => (
  <h2 className="flex items-baseline justify-between mb-2 text-xs font-bold uppercase" style={{ ...cinzel, color: p.crimson, letterSpacing: "0.1em" }}>
    <span>{children}</span>
    {hint && <small className="normal-case font-normal text-[10px]" style={{ ...mono, color: p.inkSoft, letterSpacing: 0 }}>{hint}</small>}
  </h2>
);

const Meter = ({ p, pct, mark, color }) => (
  <div className="relative mt-1.5 rounded" style={{ height: 7, background: p.parchmentDark }}>
    <div className="h-full rounded" style={{ width: `${pct}%`, background: color }} />
    {mark != null && <div className="absolute" style={{ left: `${mark}%`, top: -1, bottom: -1, width: 2, background: p.charcoal }} title="Wandering Monster trigger" />}
  </div>
);

const Tile = ({ p, t, goToTab }) => (
  <button onClick={() => goToTab(t.tab)} className="text-left rounded-lg p-2.5 w-full flex flex-col justify-start items-stretch" style={{ background: p.panel, border: `1px solid ${p.line}` }} aria-label={`${t.label}: ${t.value} ${t.unit || ""}. Open the ${t.tab} tab`}>
    <div className="flex justify-between text-[10px] font-semibold uppercase" style={{ ...mono, color: p.inkSoft, letterSpacing: "0.05em" }}>
      <span>{t.label}</span><ChevronRight size={12} style={{ color: p.gold }} />
    </div>
    <div className="font-bold leading-tight mt-0.5" style={{ ...cinzel, fontSize: String(t.value).length > 8 ? 15 : 22, color: toneColor(p, t.tone) }}>
      {t.value}{t.unit && <small className="ml-1 font-normal text-xs" style={{ ...mono, color: p.inkSoft }}>{t.unit}</small>}
    </div>
    {t.meter && <Meter p={p} pct={t.meter.pct} mark={t.meter.mark} color={t.tone === "warn" ? p.ember : p.forest} />}
    {t.note && <div className="text-xs mt-1 leading-snug" style={{ color: t.tone === "warn" ? p.ember : p.inkSoft }}>{t.note}</div>}
  </button>
);

const StatRow = ({ p, label, m, color }) => {
  const pct = m.max > 0 ? Math.max(0, Math.min(100, (m.cur / m.max) * 100)) : 0;
  return (
    <div className="grid items-center gap-1.5 mt-1.5 text-[10px] font-semibold" style={{ ...mono, color: p.inkSoft, gridTemplateColumns: "38px 1fr auto" }}>
      <span>{label}</span>
      <div className="rounded" style={{ height: 7, background: p.parchmentDark }}><div className="h-full rounded" style={{ width: `${pct}%`, background: color || meterColor(p, pct) }} /></div>
      <b className="text-right whitespace-nowrap" style={{ color: p.ink, minWidth: 40 }}>{m.cur}/{m.max}</b>
    </div>
  );
};

// Read-only landing page. `data` comes from computeOverview (src/lib/overview.ts) and every
// figure opens the tab where it can be changed.
export function OverviewTab({ palette, data: o, goToTab }) {
  const [showAll, setShowAll] = useState(false);
  const [cardIx, setCardIx] = useState(0);
  const railRef = useRef(null);

  const sev = { high: palette.crimson, medium: palette.ember, low: palette.goldSoft };
  const tagStyle = (tone) =>
    tone === "red" ? { background: palette.crimson, color: palette.parchment }
    : tone === "orange" ? { background: palette.ember, color: "#fff" }
    : tone === "gold" ? { background: palette.goldSoft, color: palette.charcoal }
    : { background: palette.parchmentDark, color: palette.ink };

  const alerts = showAll ? o.alerts : o.alerts.slice(0, 3);
  const onRail = () => {
    const el = railRef.current;
    if (!el || !o.heroes.length) return;
    setCardIx(Math.max(0, Math.min(o.heroes.length - 1, Math.round(el.scrollLeft / (el.scrollWidth / o.heroes.length)))));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold" style={{ ...cinzel, color: palette.ink }}>Overview</h1>
        <p className="text-sm" style={{ ...mono, color: palette.inkSoft, fontSize: 12 }}>{o.where}</p>
      </div>

      {/* Party vitals */}
      <section aria-label="Party vitals">
        <div className="grid grid-cols-2 gap-2">
          {o.vitals.threat && <Tile p={palette} goToTab={goToTab} t={o.vitals.threat} />}
          {o.vitals.morale && <Tile p={palette} goToTab={goToTab} t={o.vitals.morale} />}
          <Tile p={palette} goToTab={goToTab} t={o.vitals.food} />
          <Tile p={palette} goToTab={goToTab} t={o.vitals.wealth} />
        </div>
      </section>

      {/* Needs attention */}
      <section aria-label="Needs attention">
        <Heading p={palette} hint={o.alerts.length ? `${o.alerts.length} item${o.alerts.length === 1 ? "" : "s"}` : undefined}>Needs attention</Heading>
        {o.alerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg p-3 text-sm" style={{ background: palette.panel, border: `1px solid ${palette.line}`, color: palette.forest }}>
            <CircleCheck size={18} /> All clear. Nothing needs attention right now.
          </div>
        ) : (
          <>
            {alerts.map((a) => (
              <button key={a.id} onClick={() => goToTab(a.tab)} className="flex items-center gap-2 w-full text-left rounded-lg p-2.5 mb-1.5" style={{ background: palette.panel, border: `1px solid ${palette.line}`, borderLeft: `4px solid ${sev[a.severity]}` }}>
                <span className="flex-1 text-sm leading-tight" style={{ color: palette.ink }}>
                  {a.title}
                  <small className="block text-xs mt-0.5" style={{ color: palette.inkSoft }}>{a.detail}</small>
                </span>
                <span className="flex items-center text-[10px] font-semibold uppercase shrink-0" style={{ ...mono, color: palette.crimson }}>{a.tab}<ChevronRight size={12} /></span>
              </button>
            ))}
            {o.alerts.length > 3 && (
              <button onClick={() => setShowAll((v) => !v)} className="text-xs font-semibold py-1" style={{ ...mono, color: palette.inkSoft }}>
                {showAll ? "Show fewer ▴" : `Show all ${o.alerts.length} ▾`}
              </button>
            )}
          </>
        )}
      </section>

      {/* Heroes */}
      <section aria-label="Heroes">
        <Heading p={palette} hint={o.heroes.length > 1 ? "swipe →" : undefined}>Heroes</Heading>
        {o.heroes.length === 0 ? (
          <button onClick={() => goToTab("heroes")} className="w-full text-left rounded-lg p-3 text-sm" style={{ background: palette.panel, border: `1px solid ${palette.line}`, color: palette.inkSoft }}>
            No heroes yet. Open the Heroes tab to create your first one.
          </button>
        ) : (
          <>
            <div ref={railRef} onScroll={onRail} className="flex gap-2 overflow-x-auto scroll-hide pb-1.5 -mx-1 px-1" style={{ scrollSnapType: "x mandatory" }}>
              {o.heroes.map((hc) => (
                <button key={hc.id} onClick={() => goToTab("heroes")} className="text-left rounded-xl p-2.5 shrink-0 flex flex-col justify-start items-stretch" style={{ width: o.heroes.length === 1 ? "100%" : "80%", scrollSnapAlign: "start", background: hc.bleedingOut ? "#efd9d3" : palette.panel, border: `1px solid ${hc.bleedingOut ? palette.crimson : palette.line}` }}>
                  <div className="flex items-baseline justify-between">
                    <span className="font-bold" style={{ ...cinzel, fontSize: 15, color: palette.ink }}>{hc.name}</span>
                    <span className="text-[10px] font-semibold" style={{ ...mono, color: palette.inkSoft }}>LVL {hc.level}</span>
                  </div>
                  <div className="text-xs mb-1" style={{ color: palette.inkSoft }}>{hc.subtitle}</div>
                  <StatRow p={palette} label="HP" m={hc.hp} />
                  <StatRow p={palette} label="EN" m={hc.energy} color={palette.gold} />
                  {hc.mana && <StatRow p={palette} label="MANA" m={hc.mana} color="#3b5b8c" />}
                  {hc.sanity && <StatRow p={palette} label="SAN" m={hc.sanity} color="#6a4b7a" />}
                  {hc.xp && <StatRow p={palette} label="XP" m={hc.xp} color={palette.goldSoft} />}
                  {hc.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {hc.tags.map((t, i) => <span key={i} className="px-2 py-0.5 rounded-full text-[10px] font-semibold" style={{ ...mono, ...tagStyle(t.tone) }}>{t.label}</span>)}
                    </div>
                  )}
                </button>
              ))}
            </div>
            {o.heroes.length > 1 && (
              <div className="flex justify-center gap-1.5 mt-1" aria-hidden="true">
                {o.heroes.map((hc, i) => <i key={hc.id} className="rounded-full" style={{ width: 6, height: 6, background: i === cardIx ? palette.crimson : palette.line }} />)}
              </div>
            )}
          </>
        )}
      </section>

      {/* Phase panel */}
      <section aria-label={o.phaseTitle}>
        <Heading p={palette} hint={o.phase === "settlement" && o.checklist.length ? `${o.checklist.filter((c) => c.done).length} of ${o.checklist.length}` : undefined}>{o.phaseTitle}</Heading>
        {o.phase === "settlement" ? (
          <div className="rounded-lg px-2.5" style={{ background: palette.panel, border: `1px solid ${palette.line}` }}>
            {o.checklist.map((c, i) => (
              <button key={c.id} onClick={() => goToTab(c.tab)} className="flex items-center gap-2.5 w-full text-left py-2.5 text-sm" style={{ borderTop: i ? `1px dashed ${palette.line}` : "none", color: palette.ink }}>
                <span className="flex items-center justify-center rounded shrink-0" style={{ width: 18, height: 18, border: `2px solid ${c.done ? palette.forest : palette.ember}`, background: c.done ? palette.forest : "transparent", color: "#fff" }}>{c.done && <Check size={12} />}</span>
                <span className="flex-1">{c.label}</span>
                <ChevronRight size={14} style={{ color: palette.gold }} />
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">{o.phaseTiles.map((t) => <Tile key={t.label} p={palette} goToTab={goToTab} t={t} />)}</div>
        )}
      </section>

      {/* Campaign */}
      <section aria-label="Campaign">
        <Heading p={palette} hint={`Cycle ${o.campaign.cycle}`}>Campaign</Heading>
        <div className="grid grid-cols-3 gap-2">
          <Tile p={palette} goToTab={goToTab} t={o.campaign.quests} />
          <Tile p={palette} goToTab={goToTab} t={o.campaign.estate} />
          <Tile p={palette} goToTab={goToTab} t={o.campaign.transport} />
        </div>
        {o.campaign.active.length > 0 && o.phase !== "travel" && (
          <button onClick={() => goToTab("quest")} className="w-full text-left rounded-lg p-2.5 mt-2" style={{ background: palette.panel, border: `1px solid ${palette.line}` }}>
            <div className="text-[10px] font-semibold uppercase" style={{ ...mono, color: palette.inkSoft }}>Active quest</div>
            {o.campaign.active.map((q) => <div key={q} className="font-bold mt-0.5" style={{ ...cinzel, fontSize: 14, color: palette.ink }}>{q}</div>)}
          </button>
        )}
      </section>

      {/* Log */}
      {o.log.length > 0 && (
        <section aria-label="Recent log">
          <Heading p={palette} hint="open Party for all">Recent log</Heading>
          <button onClick={() => goToTab("party")} className="w-full text-left rounded-lg px-2.5" style={{ background: palette.panel, border: `1px solid ${palette.line}` }}>
            {o.log.map((l, i) => (
              <div key={i} className="py-1.5 text-sm leading-snug line-clamp-2" style={{ borderTop: i ? `1px dashed ${palette.line}` : "none", color: palette.ink }}>{l}</div>
            ))}
          </button>
        </section>
      )}
    </div>
  );
}
