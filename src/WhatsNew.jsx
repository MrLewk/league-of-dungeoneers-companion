import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { planWhatsNew, inferSeenVersion, LAST_VERSION_KEY } from "./lib/whatsNew";

// Read when this file loads, before the app has had a chance to create a first campaign,
// so a brand-new visitor is not mistaken for an existing install.
const HAD_SAVED_DATA = (() => { try { return !!localStorage.getItem("lod-companion-storage-v1"); } catch (e) { return false; } })();

export const openChangelog = () => window.dispatchEvent(new CustomEvent("lod-open-changelog"));

// Opens once, by itself, the first time the app runs after an update.
// The new version is stored as soon as the plan is made, so a refresh or closed tab never shows it twice.
export function WhatsNewDialog({ palette, version, releases }) {
  const [plan, setPlan] = useState(null);

  useEffect(() => {
    let seen = null;
    try { seen = localStorage.getItem(LAST_VERSION_KEY); } catch (e) { /* storage unavailable */ }
    const p = planWhatsNew(inferSeenVersion(seen, HAD_SAVED_DATA), version, releases);
    try { localStorage.setItem(LAST_VERSION_KEY, p.record); } catch (e) { /* storage unavailable */ }
    if (p.show) setPlan(p);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!plan) return null;
  const close = () => setPlan(null);
  return (
    <div role="dialog" aria-label={plan.title} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: "#00000088" }} onClick={close}>
      <div className="w-full sm:max-w-lg overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5" style={{ background: palette.parchment, border: `1px solid ${palette.line}`, maxHeight: "85vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h2 style={{ fontFamily: "Cinzel, serif", color: palette.crimson }} className="text-lg font-bold">{plan.title}</h2>
          <button onClick={close} aria-label="Close" className="p-1 rounded" style={{ color: palette.inkSoft }}><X size={20} /></button>
        </div>
        <p className="text-xs mb-3" style={{ color: palette.inkSoft, fontFamily: "Crimson Pro, serif" }}>{plan.intro}</p>
        <div className="space-y-4">
          {plan.entries.map((entry) => (
            <div key={entry.version}>
              <div className="flex items-baseline gap-2 mb-1.5">
                <span style={{ fontFamily: "Cinzel, serif", color: palette.ink }} className="font-bold">v{entry.version}</span>
                {entry.date && <span style={{ fontFamily: "JetBrains Mono, monospace", color: palette.inkSoft }} className="text-xs">{entry.date}</span>}
              </div>
              {Object.entries(entry.sections).filter(([, items]) => items && items.length).map(([section, items]) => (
                <div key={section} className="mb-2">
                  <div className="text-xs font-bold uppercase mb-0.5" style={{ color: palette.forestDark, fontFamily: "Cinzel, serif" }}>{section}</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {items.map((item) => <li key={item} className="text-xs" style={{ color: palette.ink, fontFamily: "Crimson Pro, serif" }}>{item}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 mt-4">
          <button onClick={() => { close(); openChangelog(); }} className="text-xs underline" style={{ color: palette.crimson, fontFamily: "Crimson Pro, serif" }}>See everything</button>
          <button onClick={close} className="text-sm font-bold px-5 py-2 rounded" style={{ background: palette.crimson, color: palette.parchment, fontFamily: "Cinzel, serif" }}>Got it</button>
        </div>
      </div>
    </div>
  );
}
