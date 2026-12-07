// Works out everything the Overview tab shows from the saved campaign.
// Pure on purpose: no storage, DOM or React in here, so it is easy to test.
// Nothing is written back: the Overview is read-only, so it adds no saved data.

export type Phase = "settlement" | "travel" | "dungeon";
export type Severity = "high" | "medium" | "low";

export interface Alert {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Tab key to open, for example "heroes" or "travel". */
  tab: string;
}

export interface Meter { cur: number; max: number }

export interface HeroTag { label: string; tone: "red" | "orange" | "gold" | "plain" }

export interface HeroCardData {
  id: string;
  name: string;
  subtitle: string;
  level: number;
  hp: Meter;
  energy: Meter;
  mana: Meter | null;
  sanity: Meter | null;
  xp: Meter | null; // null at the top level
  bleedingOut: boolean;
  tags: HeroTag[];
}

export interface Tile { label: string; value: string; unit?: string; note?: string; tone?: "warn" | "ok"; tab: string; meter?: { pct: number; mark?: number } }

export interface CheckItem { id: string; label: string; done: boolean; tab: string }

export interface Overview {
  phase: Phase;
  where: string;
  vitals: { threat: Tile | null; morale: Tile | null; food: Tile; wealth: Tile };
  alerts: Alert[];
  heroes: HeroCardData[];
  phaseTitle: string;
  phaseTiles: Tile[];
  checklist: CheckItem[];
  campaign: { quests: Tile; estate: Tile; transport: Tile; active: string[]; cycle: number };
  log: string[];
  /** Small tab badges: tab key -> number of things needing attention. */
  badges: Record<string, number>;
}

/** Bits of App.jsx the calculation needs. Passed in so this file never imports the app. */
export interface Helpers {
  levelsReady: (hero: any) => number;
  xpLevelling: { level: number; xp: number }[];
  encumbranceOver: (hero: any) => boolean;
}

const n = (v: any): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const sevRank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function phaseOf(party: any): Phase {
  const s = party?.dungeonState;
  return s === "travel" || s === "dungeon" ? s : "settlement";
}

/** Same pool the Travel tab uses: 3 MP on foot, 6 mounted, halved after five hungry days. */
export function movementPool(party: any): number {
  const base = party?.travelMode === "mounted" ? 6 : 3;
  return n(party?.hungerDays) >= 5 ? Math.floor(base / 2) : base;
}

/** Ambush risk the Short Rest uses: 5 + Threat + 10 for each earlier rest, capped at 70. Threat can still change during the rest. */
export function ambushRiskNext(party: any): number {
  return Math.min(70, 5 + n(party?.threat) + 10 * n(party?.dungeonRestCount));
}

/** Highest Party Morale the party can reach, or null when no starting Morale has been set. */
export function moraleMax(party: any): number | null {
  const start = n(party?.startingMorale);
  return start > 0 ? Math.min(20, start - n(party?.moraleMaxPenalty)) : null;
}

function gearPieces(hero: any): { name: string; cur: number; max: number }[] {
  const out: { name: string; cur: number; max: number }[] = [];
  const add = (label: string, p: any) => {
    if (p?.name && p.dur && n(p.dur.max) > 0) out.push({ name: label, cur: n(p.dur.cur), max: n(p.dur.max) });
  };
  add("Weapon", hero.weapon);
  add("Off-hand", hero.offhandWeapon);
  for (const slot of ["head", "arms", "torso", "legs", "shield"]) add(slot[0].toUpperCase() + slot.slice(1), hero.armour?.[slot]);
  return out;
}

/** The most worn piece of gear, or null when nothing has durability to track. */
export function worstGear(hero: any): { name: string; cur: number; max: number } | null {
  const pieces = gearPieces(hero);
  if (!pieces.length) return null;
  return pieces.reduce((a, b) => (b.cur / b.max < a.cur / a.max ? b : a));
}

const wornOut = (g: { cur: number; max: number } | null) => !!g && (g.cur <= 0 || g.cur / g.max <= 0.34);

export function computeOverview(heroes: any[], party: any, log: string[], h: Helpers): Overview {
  heroes = heroes || [];
  party = party || {};
  const simp = party.simplified || {};
  const phase = phaseOf(party);
  const alerts: Alert[] = [];
  const add = (a: Alert) => alerts.push(a);
  const fpOn = party.expansions?.falseProphet === true;
  const diseasesOn = fpOn && party.expansions?.fpDiseases !== false;
  const woundsOn = fpOn && party.expansions?.fpLasting === true;
  const threat = n(party.threat);
  const maxThreat = n(party.maxThreat);
  const wmAt = n(party.wmTriggerAt);

  // ---- Party-level alerts ----
  if (!simp.scenario) {
    if (maxThreat > 0 && threat >= maxThreat) {
      add({ id: "threat-max", severity: "high", title: `Threat ${threat} has reached the quest's Maximum (${maxThreat})`, detail: "A Wandering Monster is placed and Threat drops by 5", tab: "party" });
    } else if (wmAt > 0 && !party.wmTriggerFired && threat >= wmAt) {
      add({ id: "wm-trigger", severity: "medium", title: `Threat ${threat} has reached the quest's Wandering Monster trigger (${wmAt})`, detail: "The trigger has not fired yet", tab: "party" });
    } else if (maxThreat > 0 && maxThreat - threat <= 2) {
      add({ id: "threat-near", severity: "low", title: `Threat ${threat} is close to the quest's Maximum (${maxThreat})`, detail: `${maxThreat - threat} to go`, tab: "party" });
    }
  }
  if (n(party.food) <= 0) {
    add({ id: "no-food", severity: "high", title: "The party has no food", detail: "Buy rations, forage or hunt", tab: "travel" });
  }
  if (party.hungry || n(party.hungerDays) > 0) {
    add({ id: "hungry", severity: "medium", title: `The party is hungry (${n(party.hungerDays)} day${n(party.hungerDays) === 1 ? "" : "s"})`, detail: "CON and maximum Morale are reduced until you eat", tab: "travel" });
  }
  if (phase === "dungeon") {
    const lights = party.lightSources || [];
    if (lights.length > 0 && lights.every((l: any) => n(l.oil) <= 0)) {
      add({ id: "no-light", severity: "medium", title: "Every light source is out", detail: "Refill or light another", tab: "turn" });
    }
    if (n(party.dungeonRestCount) > 0) {
      add({ id: "ambush", severity: "low", title: `Next Short Rest ambush risk is about ${ambushRiskNext(party)}%`, detail: `${n(party.dungeonRestCount)} rest${n(party.dungeonRestCount) === 1 ? "" : "s"} taken in this dungeon`, tab: "turn" });
    }
  }

  // ---- Hero cards and hero alerts ----
  const heroCards: HeroCardData[] = heroes.map((hero) => {
    const id = String(hero.id);
    const name = hero.name || "Hero";
    const hp = { cur: n(hero.hp?.cur), max: n(hero.hp?.max) };
    const bleeding = hp.cur <= 0;
    const lowHp = !bleeding && hp.max > 0 && hp.cur / hp.max <= 0.25;
    const ready = h.levelsReady(hero);
    const ip = n(hero.improvementPoints);
    const gear = simp.durability ? null : worstGear(hero);
    const conditions: string[] = hero.conditions || [];
    const mental: any[] = hero.mentalConditions || [];
    const diseases: any[] = diseasesOn ? hero.diseases || [] : [];
    const exposed: any[] = diseasesOn ? hero.diseaseExposure || [] : [];
    const wounds: any[] = woundsOn ? hero.lastingWounds || [] : [];
    const encumbered = !simp.encumbrance && h.encumbranceOver(hero);
    const next = h.xpLevelling.find((l) => l.level === n(hero.level) + 1);

    const tags: HeroTag[] = [];
    if (bleeding) tags.push({ label: "Bleeding out", tone: "red" });
    if (lowHp) tags.push({ label: "Low HP", tone: "red" });
    if (n(hero.koCount) > 0) tags.push({ label: `KO ×${n(hero.koCount)}`, tone: "orange" });
    if (ready > 0) tags.push({ label: ready > 1 ? `${ready} levels ready` : `Level ${n(hero.level) + 1} ready`, tone: "gold" });
    if (ip > 0) tags.push({ label: `${ip} IP`, tone: "gold" });
    if (diseases.length) tags.push({ label: diseases.length > 1 ? `${diseases.length} diseases` : "Diseased", tone: "orange" });
    if (wounds.length) tags.push({ label: `${wounds.length} lasting wound${wounds.length === 1 ? "" : "s"}`, tone: "orange" });
    if (conditions.length) tags.push({ label: conditions.length > 2 ? `${conditions.length} conditions` : conditions.join(", "), tone: "orange" });
    if (mental.length) tags.push({ label: mental.length > 1 ? `${mental.length} mental conditions` : String(mental[0]?.name || "Mental condition"), tone: "orange" });
    if (encumbered) tags.push({ label: "Overloaded", tone: "orange" });
    if (gear) tags.push({ label: `${gear.name} ${gear.cur}/${gear.max}`, tone: wornOut(gear) ? "orange" : "plain" });
    if (party.advancedRules?.quiver && hero.quiver) tags.push({ label: `Quiver ${n(hero.quiver.cur)}`, tone: "plain" });

    // Alerts for this hero
    if (bleeding) add({ id: `bleed-${id}`, severity: "high", title: `${name} is bleeding out`, detail: "Roll the bleeding-out loss, then revive or bandage", tab: "heroes" });
    else if (lowHp) add({ id: `low-${id}`, severity: "medium", title: `${name} is on ${hp.cur}/${hp.max} HP`, detail: "Bandage, potion or rest", tab: "heroes" });
    if (gear && wornOut(gear)) {
      add({ id: `gear-${id}`, severity: "medium", title: `${name}'s ${gear.name.toLowerCase()} durability is ${gear.cur}/${gear.max}`, detail: gear.cur <= 0 ? "It is broken: repair it" : "Repair it soon", tab: phase === "settlement" ? "settlement" : "heroes" });
    }
    if (diseases.length) add({ id: `dis-${id}`, severity: "medium", title: `${name} is diseased`, detail: "Check the disease at the next rest, or cure it in a settlement", tab: "heroes" });
    else if (exposed.length) add({ id: `exp-${id}`, severity: "medium", title: `${name} was exposed to disease`, detail: "A CON test is due at the next rest", tab: "heroes" });
    if (wounds.length) add({ id: `wound-${id}`, severity: "low", title: `${name} has ${wounds.length} lasting wound${wounds.length === 1 ? "" : "s"}`, detail: "They count down each quest", tab: "heroes" });
    if (encumbered) add({ id: `enc-${id}`, severity: "low", title: `${name} is carrying too much`, detail: "−10 penalty until the load is under the limit", tab: "heroes" });
    if (ready > 0) add({ id: `lvl-${id}`, severity: "low", title: `${name} can reach level ${n(hero.level) + ready}`, detail: "Take it on the first night in a settlement", tab: "heroes" });
    if (ip > 0) add({ id: `ip-${id}`, severity: "low", title: `${name} has ${ip} Improvement Point${ip === 1 ? "" : "s"} to spend`, detail: "Spend them on the hero sheet", tab: "heroes" });

    return {
      id,
      name,
      subtitle: [hero.species, hero.profession].filter(Boolean).join(" ") || "No species or profession yet",
      level: n(hero.level) || 1,
      hp,
      energy: { cur: n(hero.energy?.cur), max: n(hero.energy?.max) },
      mana: n(hero.mana?.max) > 0 ? { cur: n(hero.mana?.cur), max: n(hero.mana?.max) } : null,
      sanity: simp.sanity ? null : { cur: n(hero.sanity?.cur), max: n(hero.sanity?.max) },
      xp: next ? { cur: n(hero.xp), max: next.xp } : null,
      bleedingOut: bleeding,
      tags,
    };
  });

  alerts.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);

  // ---- Vitals ----
  const mMax = moraleMax(party);
  const wmMark = maxThreat > 0 && wmAt > 0 ? Math.min(100, (wmAt / maxThreat) * 100) : undefined;
  const threatTile: Tile | null = simp.scenario ? null : {
    label: "Threat",
    value: String(threat),
    unit: maxThreat > 0 ? `/ max ${maxThreat}` : undefined,
    note: wmAt > 0 ? `Wandering Monster at ${wmAt}${party.wmTriggerFired ? " (fired)" : ""} · floor ${n(party.threatFloor)}` : `Floor ${n(party.threatFloor)}`,
    tone: maxThreat > 0 && threat >= maxThreat ? "warn" : undefined,
    tab: "party",
    meter: maxThreat > 0 ? { pct: Math.min(100, (threat / maxThreat) * 100), mark: wmMark } : undefined,
  };
  const moraleTile: Tile | null = simp.morale ? null : {
    label: "Morale",
    value: `${n(party.morale) > 0 ? "+" : ""}${n(party.morale)}`,
    unit: mMax != null ? `/ max ${mMax}` : undefined,
    note: n(party.moraleMaxPenalty) > 0 ? `Maximum lowered by ${n(party.moraleMaxPenalty)} (hunger)` : mMax == null ? "Set starting Morale on the Party tab" : undefined,
    tab: "party",
    meter: mMax != null && mMax > 0 ? { pct: Math.max(0, Math.min(100, (n(party.morale) / mMax) * 100)) } : undefined,
  };
  const food = n(party.food);
  const foodTile: Tile = {
    label: "Food",
    value: String(food),
    unit: food === 1 ? "ration" : "rations",
    note: party.hungry || n(party.hungerDays) > 0 ? `Hungry: ${n(party.hungerDays)} day${n(party.hungerDays) === 1 ? "" : "s"}` : party.fedToday ? "Fed today" : "Not fed today",
    tone: food <= 0 || party.hungry ? "warn" : undefined,
    tab: "travel",
  };
  const pot = n(party.coins);
  const pouches = heroes.reduce((s, x) => s + n(x.coins), 0);
  const bank = heroes.reduce((s, x) => s + n(x.bankBalances?.chamberlings) + n(x.bankBalances?.smartfall) + n(x.bankBalances?.vault), 0);
  const wealthTile: Tile = {
    label: "Wealth",
    value: (pot + pouches + bank).toLocaleString("en-GB"),
    unit: "c",
    note: `Pot ${pot.toLocaleString("en-GB")} · pouches ${pouches.toLocaleString("en-GB")}${bank ? ` · bank ${bank.toLocaleString("en-GB")}` : ""}`,
    tab: "settlement",
  };

  // ---- Phase panel ----
  const restN = n(party.dungeonRestCount);
  const lights: any[] = party.lightSources || [];
  const lit = lights.filter((l) => n(l.oil) > 0);
  let phaseTitle = "";
  const phaseTiles: Tile[] = [];
  const checklist: CheckItem[] = [];
  if (phase === "dungeon") {
    phaseTitle = "In the dungeon";
    phaseTiles.push({ label: "Light", value: String(lit.length), unit: lit.length === 1 ? "source lit" : "sources lit", note: lights.length ? `${lights.length - lit.length} out · ${lit.filter((l) => n(l.oil) === 1).length} half oil` : "No light sources added", tone: lights.length > 0 && lit.length === 0 ? "warn" : undefined, tab: "turn" });
    phaseTiles.push({ label: "Rests", value: String(restN), unit: restN === 1 ? "rest taken" : "rests taken", note: `Next ambush risk about ${ambushRiskNext(party)}%`, tab: "turn" });
    const traps = (party.traps || []).length;
    phaseTiles.push({ label: "Traps & Luck", value: String(traps), unit: traps === 1 ? "trap placed" : "traps placed", note: `Dungeon Luck: ${n(party.dungeonLuck)}`, tab: "actions" });
    phaseTiles.push({ label: "Encounters", value: String(n(party.encounter?.empty)), unit: "empty rooms", note: party.advancedRules?.darkness && party.darkness?.cond ? `Darkness: ${party.darkness.cond}` : "Encounter Chance tracker", tab: "party" });
  } else if (phase === "travel") {
    const pool = movementPool(party);
    const spent = n(party.mpSpent);
    phaseTitle = "On the road";
    phaseTiles.push({ label: "Movement", value: String(spent), unit: `/ ${pool} MP`, note: `${party.travelMode === "mounted" ? "Mounted" : "Walking"} · ${(party.travelLog || []).length} hexes today`, tone: spent > pool ? "warn" : undefined, tab: "travel", meter: { pct: Math.min(100, pool > 0 ? (spent / pool) * 100 : 0) } });
    phaseTiles.push({ label: "Rations", value: String(food), unit: food === 1 ? "ration" : "rations", note: party.fedToday ? "Fed today" : "Not fed today", tone: food <= 0 || !party.fedToday ? "warn" : undefined, tab: "travel" });
    phaseTiles.push({ label: "Hunger", value: String(n(party.hungerDays)), unit: n(party.hungerDays) === 1 ? "day" : "days", note: n(party.hungerDays) >= 5 ? "Movement is halved" : "Eat to clear it", tone: n(party.hungerDays) > 0 ? "warn" : undefined, tab: "travel" });
    const active = [party.quests?.randomActive, party.quests?.sideActive].filter(Boolean);
    phaseTiles.push({ label: "Quest", value: active.length ? String(active[0]) : "None", note: active.length > 1 ? `+ ${active[1]}` : "Active Random or Side Quest", tab: "quest" });
  } else {
    const hurt = heroes.filter((x) => n(x.hp?.cur) < n(x.hp?.max));
    const sick = heroes.filter((x) => (diseasesOn && (x.diseases || []).length) || (woundsOn && (x.lastingWounds || []).length));
    const worn = heroes.filter((x) => !simp.durability && gearPieces(x).some((g) => g.cur < g.max));
    const levels = heroes.filter((x) => h.levelsReady(x) > 0);
    checklist.push({ id: "hp", label: hurt.length ? `Heal everyone (${hurt.map((x) => x.name).join(", ")})` : "Everyone is at full HP", done: hurt.length === 0, tab: "settlement" });
    if (diseasesOn || woundsOn) checklist.push({ id: "sick", label: sick.length ? `Cure ${sick.map((x) => x.name).join(", ")}` : "No diseases or lasting wounds", done: sick.length === 0, tab: "guilds" });
    if (!simp.durability) checklist.push({ id: "gear", label: worn.length ? `Repair gear (${worn.map((x) => x.name).join(", ")})` : "All gear is repaired", done: worn.length === 0, tab: "settlement" });
    checklist.push({ id: "levels", label: levels.length ? `Level up ${levels.map((x) => x.name).join(", ")}` : "No level-ups waiting", done: levels.length === 0, tab: "heroes" });
    checklist.push({ id: "food", label: food > 0 ? `Food stocked (${food} ration${food === 1 ? "" : "s"})` : "Buy food", done: food > 0, tab: "settlement" });
    phaseTitle = party.settlementName ? `Ready to leave ${party.settlementName}?` : "Ready to leave?";
  }

  // ---- Campaign ----
  const done = Object.keys(party.quests?.completed || {}).filter((k) => party.quests.completed[k]);
  const count = (p: string) => done.filter((k) => k.startsWith(p + ":")).length;
  const rooms = (party.estate?.rooms || []).length;
  const t = party.transport || {};
  const transportParts = [["horse", t.horses], ["camel", t.camels], ["mule", t.mules], ["wagon", t.wagons]].filter(([, c]) => n(c) > 0).map(([w, c]) => `${n(c)} ${w}${n(c) === 1 ? "" : "s"}`);
  const activeQuests = [party.quests?.randomActive, party.quests?.sideActive].filter(Boolean).map(String);

  const badges: Record<string, number> = {};
  const bump = (tab: string, by = 1) => { badges[tab] = (badges[tab] || 0) + by; };
  for (const a of alerts) {
    if (a.severity === "low") continue;
    if (a.tab === "heroes" || a.tab === "party" || a.tab === "travel") bump(a.tab);
  }
  if (phase === "settlement") {
    const open = checklist.filter((c) => !c.done && c.id !== "levels").length;
    if (open > 0) badges.settlement = open;
  }

  return {
    phase,
    where: phase === "settlement" ? `Settlement${party.settlementName ? ` · ${party.settlementName}` : ""}` : phase === "travel" ? "Travelling" : `In a dungeon · Round ${n(party.round) || 1}`,
    vitals: { threat: threatTile, morale: moraleTile, food: foodTile, wealth: wealthTile },
    alerts,
    heroes: heroCards,
    phaseTitle,
    phaseTiles,
    checklist,
    campaign: {
      quests: { label: "Quests", value: String(done.length), note: done.length ? `${count("campaign")} campaign · ${count("random")} random · ${count("side")} side` : "None completed yet", tab: "quest" },
      estate: { label: "Estate", value: party.estate?.owned ? String(rooms) : "None", unit: party.estate?.owned ? (rooms === 1 ? "room" : "rooms") : undefined, note: party.estate?.owned ? undefined : "Not owned", tab: "settlement" },
      transport: { label: "Transport", value: transportParts.length ? transportParts[0] : "On foot", note: transportParts.length > 1 ? transportParts.slice(1).join(" · ") : undefined, tab: "travel" },
      active: activeQuests,
      cycle: n(party.questCycle),
    },
    log: [...(log || [])].slice(-4).reverse(),
    badges,
  };
}
