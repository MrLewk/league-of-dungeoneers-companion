// Campaign history: one record per dungeon trip (taken when the party exits a dungeon), plus
// running totals for the trip in progress. Pure on purpose: no storage, DOM or React in here.
// It lives inside the party object, so saving, backups and exports include it automatically.

export interface HeroRec {
  id: string;
  name: string;
  xp: number;
  level: number;
  /** HP lost over the trip. */
  dmg: number;
  /** Times the hero dropped to 0 HP over the trip. */
  ko: number;
  /** Lowest HP reached over the trip, as a percentage of maximum (0 = knocked out). */
  low: number;
}

export interface Rec {
  id: string;
  t: number;
  /** Quest name, or empty when none was recorded. */
  n: string;
  pot: number;
  pouches: number;
  bank: number;
  threat: number;
  morale: number;
  food: number;
  rests: number;
  heroes: HeroRec[];
}

/** Running totals since the last record. */
export interface Acc {
  threat: number;
  dmg: Record<string, number>;
  ko: Record<string, number>;
  low: Record<string, number>;
  quest: string;
}

export interface History {
  v: 1;
  records: Rec[];
  cur: Acc;
}

export const MAX_RECORDS = 200;

export const emptyAcc = (): Acc => ({ threat: 0, dmg: {}, ko: {}, low: {}, quest: "" });
export const defaultHistory = (): History => ({ v: 1, records: [], cur: emptyAcc() });

const n = (v: any): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const numMap = (m: any): Record<string, number> => {
  const out: Record<string, number> = {};
  if (m && typeof m === "object") for (const k of Object.keys(m)) out[k] = n(m[k]);
  return out;
};

/** Repairs whatever was saved: missing, partial or damaged history never breaks the app. */
export function normalizeHistory(h: any): History {
  if (!h || typeof h !== "object" || !Array.isArray(h.records)) return defaultHistory();
  const records: Rec[] = h.records
    .filter((r: any) => r && typeof r === "object")
    .map((r: any) => ({
      id: String(r.id ?? `${n(r.t)}`),
      t: n(r.t),
      n: typeof r.n === "string" ? r.n : "",
      pot: n(r.pot), pouches: n(r.pouches), bank: n(r.bank),
      threat: n(r.threat), morale: n(r.morale), food: n(r.food), rests: n(r.rests),
      heroes: (Array.isArray(r.heroes) ? r.heroes : [])
        .filter((x: any) => x && x.id != null)
        .map((x: any) => ({ id: String(x.id), name: String(x.name ?? "Hero"), xp: n(x.xp), level: n(x.level) || 1, dmg: n(x.dmg), ko: n(x.ko), low: n(x.low) })),
    }))
    .slice(-MAX_RECORDS);
  const c = h.cur || {};
  return { v: 1, records, cur: { threat: n(c.threat), dmg: numMap(c.dmg), ko: numMap(c.ko), low: numMap(c.low), quest: typeof c.quest === "string" ? c.quest : "" } };
}

export interface HpSnap { heroes: { id: string; cur: number; max: number }[]; threat: number }

const pct = (cur: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 100);

/**
 * Adds what changed between two snapshots to the running totals.
 * Only counts while `tracking` is on (away from a settlement), only for heroes present in both
 * snapshots, and ignores changes to maximum HP. Returns the same object when nothing changed.
 */
export function trackChange(history: History, prev: HpSnap | null, next: HpSnap, tracking: boolean): History {
  if (!prev || !tracking) return history;
  const cur = history.cur;
  const dmg = { ...cur.dmg }, ko = { ...cur.ko }, low = { ...cur.low };
  let changed = false;
  const before = new Map(prev.heroes.map((h) => [h.id, h]));
  for (const h of next.heroes) {
    const p = before.get(h.id);
    if (!p) continue;
    const base = low[h.id] ?? pct(p.cur, p.max);
    const lowest = Math.min(base, pct(h.cur, h.max));
    if (lowest !== low[h.id]) { low[h.id] = lowest; changed = true; }
    if (p.max !== h.max) continue;
    if (h.cur < p.cur) {
      dmg[h.id] = (dmg[h.id] || 0) + (p.cur - h.cur);
      changed = true;
      if (p.cur > 0 && h.cur <= 0) ko[h.id] = (ko[h.id] || 0) + 1;
    }
  }
  const threat = Math.max(cur.threat, next.threat);
  if (threat !== cur.threat) changed = true;
  return changed ? { ...history, cur: { ...cur, threat, dmg, ko, low } } : history;
}

export interface RecordInput { t: number; heroes: any[]; party: any; label?: string }

/** Builds the record for the trip that is ending, from the running totals plus the current state. */
export function buildRecord(history: History, input: RecordInput): Rec {
  const { t, heroes, party } = input;
  const c = history.cur;
  const bank = (heroes || []).reduce((s, h) => s + n(h.bankBalances?.chamberlings) + n(h.bankBalances?.smartfall) + n(h.bankBalances?.vault), 0);
  const active = [party?.quests?.randomActive, party?.quests?.sideActive].filter(Boolean).join(" + ");
  return {
    id: `${t}-${history.records.length}`,
    t,
    n: c.quest || input.label || active || "",
    pot: n(party?.coins),
    pouches: (heroes || []).reduce((s, h) => s + n(h.coins), 0),
    bank,
    threat: Math.max(c.threat, n(party?.threat)),
    morale: n(party?.morale),
    food: n(party?.food),
    rests: n(party?.dungeonRestCount),
    heroes: (heroes || []).map((h) => {
      const id = String(h.id);
      const now = pct(n(h.hp?.cur), n(h.hp?.max));
      return {
        id, name: String(h.name || "Hero"), xp: n(h.xp), level: n(h.level) || 1,
        dmg: c.dmg[id] || 0, ko: c.ko[id] || 0, low: Math.round(Math.min(c.low[id] ?? now, now)),
      };
    }),
  };
}

/** Adds a record, starts fresh running totals, and keeps only the newest MAX_RECORDS. */
export function appendRecord(history: History, rec: Rec): History {
  return { v: 1, records: [...history.records, rec].slice(-MAX_RECORDS), cur: emptyAcc() };
}

/**
 * A quest was ticked off. Inside a dungeon its name goes on the trip's record when the party exits.
 * Afterwards it names the latest record, but only if that record has no name yet.
 */
export function noteQuestComplete<P extends { dungeonState?: string; history?: any }>(party: P, label: string): P {
  const h = normalizeHistory(party.history);
  if (!label) return party;
  if (party.dungeonState === "dungeon") return { ...party, history: { ...h, cur: { ...h.cur, quest: label } } };
  const last = h.records[h.records.length - 1];
  if (!last || last.n) return party;
  return { ...party, history: { ...h, records: [...h.records.slice(0, -1), { ...last, n: label }] } };
}

// ---------- Chart data ----------

export interface HeroSeries {
  id: string;
  name: string;
  xp: (number | null)[];
  level: (number | null)[];
  dmg: (number | null)[];
  ko: (number | null)[];
  low: (number | null)[];
}

export interface ChartData {
  count: number;
  wealth: number[];
  threat: number[];
  morale: number[];
  food: number[];
  rests: number[];
  heroes: HeroSeries[];
}

/** Lines the records up per series. A hero missing from a record (joined later, or died) gets null there. */
export function chartData(history: History): ChartData {
  const recs = history.records;
  const ids: string[] = [];
  const names: Record<string, string> = {};
  for (const r of recs) for (const h of r.heroes) { if (!ids.includes(h.id)) ids.push(h.id); names[h.id] = h.name; }
  const pick = (id: string, f: (h: HeroRec) => number) => recs.map((r) => { const h = r.heroes.find((x) => x.id === id); return h ? f(h) : null; });
  return {
    count: recs.length,
    wealth: recs.map((r) => r.pot + r.pouches + r.bank),
    threat: recs.map((r) => r.threat),
    morale: recs.map((r) => r.morale),
    food: recs.map((r) => r.food),
    rests: recs.map((r) => r.rests),
    heroes: ids.map((id) => ({ id, name: names[id], xp: pick(id, (h) => h.xp), level: pick(id, (h) => h.level), dmg: pick(id, (h) => h.dmg), ko: pick(id, (h) => h.ko), low: pick(id, (h) => h.low) })),
  };
}

/** Indexes where a hero's level went up compared with their previous record. */
export function levelUps(level: (number | null)[]): number[] {
  const out: number[] = [];
  let last: number | null = null;
  level.forEach((l, i) => { if (l != null) { if (last != null && l > last) out.push(i); last = l; } });
  return out;
}

const sum = (v: (number | null)[]) => v.reduce<number>((a, b) => a + (b ?? 0), 0);

/** Plain-English one-liner for a chart over the visible window [from, to]. */
export function summarise(chart: string, d: ChartData, from: number, to: number, activeHeroes?: Set<string>): string {
  const len = to - from + 1;
  const slice = (v: number[]) => v.slice(from, to + 1);
  const quests = `${len} quest${len === 1 ? "" : "s"}`;
  const heroes = d.heroes.filter((h) => !activeHeroes || activeHeroes.has(h.id));
  const fmt = (x: number) => x.toLocaleString("en-GB");
  switch (chart) {
    case "wealth": return len < 2 ? `Wealth is ${fmt(d.wealth[to])}c.` : `Wealth went from ${fmt(d.wealth[from])}c to ${fmt(d.wealth[to])}c over ${quests}.`;
    case "threat": { const s = slice(d.threat); return `Peak Threat averaged ${(sum(s) / len).toFixed(1)} and topped out at ${Math.max(...s)}.`; }
    case "mf": return "Morale at the end of each trip, with the rations left.";
    case "rests": return `${sum(slice(d.rests))} Short Rest${sum(slice(d.rests)) === 1 ? "" : "s"} across ${quests}.`;
    case "xp": return "Experience over time. Rings mark the trip where a hero took a level.";
    case "dmg": {
      const tot = heroes.map((h) => ({ name: h.name, v: sum(h.dmg.slice(from, to + 1)) })).sort((a, b) => b.v - a.v);
      return tot.length ? `${tot[0].name} took the most damage: ${tot[0].v} over ${quests}.` : "";
    }
    case "ko": {
      const t = heroes.reduce((a, h) => a + sum(h.ko.slice(from, to + 1)), 0);
      return `${t} knock-out${t === 1 ? "" : "s"} across ${quests}.`;
    }
    default: return "The lowest HP each hero reached on a trip, as a share of their maximum. 0% is a knock-out.";
  }
}
