import { describe, it, expect } from "vitest";
import { computeOverview, ambushRiskNext, moraleMax, movementPool, worstGear, phaseOf, type Helpers } from "./overview";

const xpLevelling = [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 5000 }];
const helpers: Helpers = {
  xpLevelling,
  levelsReady: (hero) => {
    let lvl = hero.level, k = 0;
    while (true) { const e = xpLevelling.find((l) => l.level === lvl + 1); if (!e || hero.xp < e.xp) break; lvl++; k++; }
    return k;
  },
  encumbranceOver: (hero) => !!hero._over,
};

const hero = (o: any = {}) => ({
  id: "h1", name: "Brannoch", species: "Dwarf", profession: "Fighter", level: 1, xp: 0, improvementPoints: 0,
  hp: { cur: 20, max: 20 }, energy: { cur: 2, max: 2 }, mana: { cur: 0, max: 0 }, sanity: { cur: 8, max: 8 },
  weapon: { name: "Axe", dur: { cur: 6, max: 6 } }, armour: {}, conditions: [], mentalConditions: [], coins: 100,
  ...o,
});
const party = (o: any = {}) => ({ threat: 4, threatFloor: 2, morale: 2, startingMorale: 6, food: 4, coins: 50, dungeonState: "settlement", simplified: {}, ...o });
const run = (heroes: any[], p: any, log: string[] = []) => computeOverview(heroes, p, log, helpers);
const ids = (o: ReturnType<typeof run>) => o.alerts.map((a) => a.id);

describe("helpers", () => {
  it("defaults to settlement for unknown phases", () => {
    expect(phaseOf({})).toBe("settlement");
    expect(phaseOf({ dungeonState: "dungeon" })).toBe("dungeon");
    expect(phaseOf({ dungeonState: "banana" })).toBe("settlement");
  });
  it("ambush risk matches the Short Rest formula and caps at 70", () => {
    expect(ambushRiskNext({ threat: 9, dungeonRestCount: 0 })).toBe(14);
    expect(ambushRiskNext({ threat: 9, dungeonRestCount: 2 })).toBe(34);
    expect(ambushRiskNext({ threat: 30, dungeonRestCount: 5 })).toBe(70);
  });
  it("max Morale follows starting Morale less the hunger penalty", () => {
    expect(moraleMax({ startingMorale: 6, moraleMaxPenalty: 1 })).toBe(5);
    expect(moraleMax({ startingMorale: 0 })).toBeNull();
    expect(moraleMax({ startingMorale: 30 })).toBe(20);
  });
  it("movement pool is 3 on foot, 6 mounted, halved after five hungry days", () => {
    expect(movementPool({})).toBe(3);
    expect(movementPool({ travelMode: "mounted" })).toBe(6);
    expect(movementPool({ travelMode: "mounted", hungerDays: 5 })).toBe(3);
    expect(movementPool({ hungerDays: 5 })).toBe(1);
  });
  it("finds the most worn piece of gear", () => {
    const h = hero({ weapon: { name: "Axe", dur: { cur: 5, max: 6 } }, armour: { head: { name: "Helm", dur: { cur: 1, max: 4 } } } });
    expect(worstGear(h)).toEqual({ name: "Head", cur: 1, max: 4 });
    expect(worstGear({ weapon: { name: "", dur: { cur: 0, max: 0 } }, armour: {} })).toBeNull();
  });
});

describe("alerts", () => {
  it("a healthy party has none", () => {
    expect(run([hero()], party()).alerts).toEqual([]);
  });
  it("ranks bleeding out above low HP above level-ups", () => {
    const o = run([hero({ id: "a", name: "A", hp: { cur: 0, max: 20 } }), hero({ id: "b", name: "B", hp: { cur: 4, max: 20 } }), hero({ id: "c", name: "C", xp: 2000 })], party());
    expect(ids(o)).toEqual(["bleed-a", "low-b", "lvl-c"]);
    expect(o.alerts[0].severity).toBe("high");
  });
  it("treats exactly a quarter of HP as low", () => {
    expect(ids(run([hero({ hp: { cur: 5, max: 20 } })], party()))).toContain("low-h1");
    expect(ids(run([hero({ hp: { cur: 6, max: 20 } })], party()))).not.toContain("low-h1");
  });
  it("flags worn gear and sends settlement visits to the Settlement tab", () => {
    const h = hero({ weapon: { name: "Axe", dur: { cur: 2, max: 6 } } });
    expect(run([h], party()).alerts.find((a) => a.id === "gear-h1")?.tab).toBe("settlement");
    expect(run([h], party({ dungeonState: "dungeon" })).alerts.find((a) => a.id === "gear-h1")?.tab).toBe("heroes");
  });
  it("Threat alerts: max reached, trigger reached, and trigger already fired", () => {
    expect(ids(run([hero()], party({ threat: 12, maxThreat: 12 })))).toContain("threat-max");
    expect(ids(run([hero()], party({ threat: 8, wmTriggerAt: 7 })))).toContain("wm-trigger");
    expect(ids(run([hero()], party({ threat: 8, wmTriggerAt: 7, wmTriggerFired: true })))).not.toContain("wm-trigger");
  });
  it("food and hunger", () => {
    expect(ids(run([hero()], party({ food: 0 })))).toContain("no-food");
    expect(ids(run([hero()], party({ hungry: true, hungerDays: 2 })))).toContain("hungry");
  });
  it("light and ambush alerts only apply inside a dungeon", () => {
    const p = { lightSources: [{ id: "1", oil: 0 }], dungeonRestCount: 2 };
    expect(ids(run([hero()], party(p)))).toEqual([]);
    const d = ids(run([hero()], party({ ...p, dungeonState: "dungeon" })));
    expect(d).toContain("no-light");
    expect(d).toContain("ambush");
  });
  it("respects Simplified Game switches", () => {
    const o = run([hero({ weapon: { name: "Axe", dur: { cur: 0, max: 6 } }, _over: true })], party({ threat: 12, maxThreat: 12, simplified: { scenario: true, durability: true, encumbrance: true, morale: true, sanity: true } }));
    expect(o.alerts).toEqual([]);
    expect(o.vitals.threat).toBeNull();
    expect(o.vitals.morale).toBeNull();
    expect(o.heroes[0].sanity).toBeNull();
  });
  it("disease alerts need The False Prophet switched on", () => {
    const h = hero({ diseases: [{ key: "x" }] });
    expect(ids(run([h], party()))).not.toContain("dis-h1");
    expect(ids(run([h], party({ expansions: { falseProphet: true, fpDiseases: true } })))).toContain("dis-h1");
  });
});

describe("hero cards", () => {
  it("shows XP toward the next level and nothing at the top level", () => {
    expect(run([hero({ xp: 500 })], party()).heroes[0].xp).toEqual({ cur: 500, max: 2000 });
    expect(run([hero({ level: 3, xp: 9000 })], party()).heroes[0].xp).toBeNull();
  });
  it("hides Mana for non-casters", () => {
    expect(run([hero()], party()).heroes[0].mana).toBeNull();
    expect(run([hero({ mana: { cur: 3, max: 6 } })], party()).heroes[0].mana).toEqual({ cur: 3, max: 6 });
  });
  it("tags level-ups, IP and bleeding out", () => {
    const tags = run([hero({ xp: 2000, improvementPoints: 2, hp: { cur: 0, max: 20 } })], party()).heroes[0].tags.map((t) => t.label);
    expect(tags).toEqual(expect.arrayContaining(["Bleeding out", "Level 2 ready", "2 IP"]));
  });
  it("copes with an empty campaign", () => {
    const o = run([], party());
    expect(o.heroes).toEqual([]);
    expect(o.alerts).toEqual([]);
  });
});

describe("phase panel and badges", () => {
  it("settlement checklist is complete when everyone is fit and fed", () => {
    const o = run([hero()], party());
    expect(o.checklist.every((c) => c.done)).toBe(true);
    expect(o.badges.settlement).toBeUndefined();
  });
  it("settlement checklist lists what is outstanding and badges it", () => {
    const o = run([hero({ hp: { cur: 10, max: 20 }, weapon: { name: "Axe", dur: { cur: 3, max: 6 } } })], party({ settlementName: "Whiteport" }));
    expect(o.phaseTitle).toBe("Ready to leave Whiteport?");
    expect(o.checklist.filter((c) => !c.done).map((c) => c.id)).toEqual(["hp", "gear"]);
    expect(o.badges.settlement).toBe(2);
  });
  it("dungeon and travel phases produce tiles instead of a checklist", () => {
    expect(run([hero()], party({ dungeonState: "dungeon" })).phaseTiles.map((t) => t.label)).toEqual(["Light", "Rests", "Traps & Luck", "Encounters"]);
    const travel = run([hero()], party({ dungeonState: "travel", mpSpent: 2 }));
    expect(travel.checklist).toEqual([]);
    expect(travel.phaseTiles[0].unit).toBe("/ 3 MP");
  });
  it("badges count urgent hero, party and travel issues but not low-priority ones", () => {
    const o = run([hero({ hp: { cur: 0, max: 20 }, xp: 2000 })], party({ food: 0, threat: 12, maxThreat: 12 }));
    expect(o.badges.heroes).toBe(1);
    expect(o.badges.travel).toBe(1);
    expect(o.badges.party).toBe(1);
  });
});

describe("wealth, campaign and log", () => {
  it("adds up the pot, pouches and bank", () => {
    const o = run([hero({ coins: 100, bankBalances: { vault: 50 } }), hero({ id: "h2", coins: 30 })], party({ coins: 20 }));
    expect(o.vitals.wealth.note).toContain("Pot 20");
    expect(o.vitals.wealth.value).toBe("200");
  });
  it("counts completed quests by type", () => {
    const o = run([hero()], party({ quests: { completed: { "campaign:A": true, "campaign:B": true, "random:C": true, "side:D": false } } }));
    expect(o.campaign.quests.value).toBe("3");
    expect(o.campaign.quests.note).toBe("2 campaign · 1 random · 0 side");
  });
  it("shows the newest log entries first", () => {
    expect(run([hero()], party(), ["a", "b", "c", "d", "e"]).log).toEqual(["e", "d", "c", "b"]);
  });
});
