import { describe, it, expect } from "vitest";
import { defaultHistory, normalizeHistory, trackChange, buildRecord, appendRecord, noteQuestComplete, chartData, levelUps, summarise, MAX_RECORDS, type HpSnap } from "./history";

const snap = (heroes: [string, number, number][], threat = 2): HpSnap => ({ heroes: heroes.map(([id, cur, max]) => ({ id, cur, max })), threat });
const hero = (o: any = {}) => ({ id: "a", name: "Brannoch", xp: 100, level: 2, hp: { cur: 10, max: 20 }, coins: 50, bankBalances: { vault: 25 }, ...o });
const party = (o: any = {}) => ({ coins: 100, morale: 3, food: 4, threat: 7, dungeonRestCount: 2, quests: {}, ...o });

describe("normalizeHistory", () => {
  it("gives an empty history for missing or damaged data", () => {
    for (const bad of [undefined, null, 5, "x", {}, { records: "no" }]) expect(normalizeHistory(bad)).toEqual(defaultHistory());
  });
  it("repairs partial records and drops junk", () => {
    const h = normalizeHistory({ records: [null, { t: 5, heroes: [{ id: 1, name: "A", xp: "12" }, null] }], cur: { dmg: { a: "3" } } });
    expect(h.records).toHaveLength(1);
    expect(h.records[0].heroes).toEqual([{ id: "1", name: "A", xp: 12, level: 1, dmg: 0, ko: 0, low: 0 }]);
    expect(h.cur.dmg).toEqual({ a: 3 });
  });
  it("keeps only the newest records", () => {
    const records = Array.from({ length: MAX_RECORDS + 5 }, (_, i) => ({ id: String(i), t: i }));
    const h = normalizeHistory({ records });
    expect(h.records).toHaveLength(MAX_RECORDS);
    expect(h.records[0].t).toBe(5);
  });
});

describe("trackChange", () => {
  const base = defaultHistory();
  it("ignores everything while in a settlement, or with no earlier snapshot", () => {
    expect(trackChange(base, snap([["a", 20, 20]]), snap([["a", 5, 20]]), false)).toBe(base);
    expect(trackChange(base, null, snap([["a", 5, 20]]), true)).toBe(base);
  });
  it("adds up damage across several hits, but not healing", () => {
    let h = trackChange(base, snap([["a", 20, 20]]), snap([["a", 15, 20]]), true);
    h = trackChange(h, snap([["a", 15, 20]]), snap([["a", 18, 20]]), true);
    h = trackChange(h, snap([["a", 18, 20]]), snap([["a", 10, 20]]), true);
    expect(h.cur.dmg.a).toBe(13);
  });
  it("tracks the lowest HP percentage, including the starting level", () => {
    let h = trackChange(base, snap([["a", 10, 20]]), snap([["a", 10, 20]], 5), true); // only Threat moved
    expect(h.cur.low.a).toBe(50);
    h = trackChange(h, snap([["a", 10, 20]]), snap([["a", 4, 20]]), true);
    h = trackChange(h, snap([["a", 4, 20]]), snap([["a", 20, 20]]), true);
    expect(h.cur.low.a).toBe(20);
  });
  it("counts a knock-out once each time a hero reaches 0, not while they stay there", () => {
    let h = trackChange(base, snap([["a", 3, 20]]), snap([["a", 0, 20]]), true);
    h = trackChange(h, snap([["a", 0, 20]]), snap([["a", 0, 20]], 3), true);
    h = trackChange(h, snap([["a", 0, 20]]), snap([["a", 6, 20]]), true);
    h = trackChange(h, snap([["a", 6, 20]]), snap([["a", 0, 20]]), true);
    expect(h.cur.ko.a).toBe(2);
  });
  it("ignores maximum HP changes and heroes who were not there before", () => {
    const h = trackChange(base, snap([["a", 20, 20]]), snap([["a", 18, 18], ["b", 5, 10]]), true);
    expect(h.cur.dmg.a).toBeUndefined();
    expect(h.cur.dmg.b).toBeUndefined();
  });
  it("tracks the peak Threat", () => {
    let h = trackChange(base, snap([], 2), snap([], 9), true);
    h = trackChange(h, snap([], 9), snap([], 4), true);
    expect(h.cur.threat).toBe(9);
  });
  it("returns the same object when nothing changed", () => {
    const same = snap([["a", 20, 20]], 0);
    const first = trackChange(base, same, same, true); // records the starting HP% once
    expect(first.cur.low.a).toBe(100);
    expect(trackChange(first, same, same, true)).toBe(first);
  });
});

describe("buildRecord and appendRecord", () => {
  it("totals wealth and uses the running totals", () => {
    let h = trackChange(defaultHistory(), snap([["a", 20, 20]]), snap([["a", 8, 20]], 10), true);
    const rec = buildRecord(h, { t: 1000, heroes: [hero({ hp: { cur: 12, max: 20 } })], party: party() });
    expect(rec).toMatchObject({ pot: 100, pouches: 50, bank: 25, threat: 10, morale: 3, food: 4, rests: 2 });
    expect(rec.heroes[0]).toMatchObject({ id: "a", dmg: 12, ko: 0, low: 40, xp: 100, level: 2 });
  });
  it("names the record from the active quest, or the ticked quest first", () => {
    const h = defaultHistory();
    expect(buildRecord(h, { t: 1, heroes: [], party: party({ quests: { randomActive: "The Lava River", sideActive: "Mushrooms" } }) }).n).toBe("The Lava River + Mushrooms");
    const named = { ...h, cur: { ...h.cur, quest: "First Blood" } };
    expect(buildRecord(named, { t: 1, heroes: [], party: party() }).n).toBe("First Blood");
  });
  it("starting a new record clears the running totals and caps the list", () => {
    let h = trackChange(defaultHistory(), snap([["a", 20, 20]]), snap([["a", 5, 20]], 9), true);
    h = appendRecord(h, buildRecord(h, { t: 1, heroes: [hero()], party: party() }));
    expect(h.records).toHaveLength(1);
    expect(h.cur).toEqual(defaultHistory().cur);
    for (let i = 0; i < MAX_RECORDS + 3; i++) h = appendRecord(h, buildRecord(h, { t: i, heroes: [], party: party() }));
    expect(h.records).toHaveLength(MAX_RECORDS);
  });
});

describe("noteQuestComplete", () => {
  it("inside a dungeon, remembers the name for the coming record", () => {
    const p = noteQuestComplete({ dungeonState: "dungeon", history: defaultHistory() }, "Sunken Crypt");
    expect(p.history.cur.quest).toBe("Sunken Crypt");
  });
  it("after exiting, names the latest record only if it has no name yet", () => {
    let h = appendRecord(defaultHistory(), buildRecord(defaultHistory(), { t: 1, heroes: [], party: party() }));
    const named = noteQuestComplete({ dungeonState: "settlement", history: h }, "Bandit Camp");
    expect(named.history.records[0].n).toBe("Bandit Camp");
    const again = noteQuestComplete(named, "Something else");
    expect(again.history.records[0].n).toBe("Bandit Camp");
  });
  it("does nothing with no label or no record", () => {
    const p = { dungeonState: "settlement", history: defaultHistory() };
    expect(noteQuestComplete(p, "")).toBe(p);
    expect(noteQuestComplete(p, "X").history.records).toEqual([]);
  });
});

describe("chart data", () => {
  const mk = (t: number, heroes: any[]) => ({ id: String(t), t, n: "", pot: 100 * t, pouches: 0, bank: 0, threat: t, morale: 1, food: 2, rests: t, heroes });
  const hr = (id: string, xp: number, level: number) => ({ id, name: id.toUpperCase(), xp, level, dmg: xp / 100, ko: 0, low: 50 });
  const history = { v: 1 as const, cur: defaultHistory().cur, records: [mk(1, [hr("a", 100, 1)]), mk(2, [hr("a", 300, 2), hr("b", 50, 1)]), mk(3, [hr("b", 400, 2)])] };
  it("uses null where a hero was not in a record", () => {
    const d = chartData(history);
    expect(d.heroes.map((h) => h.id)).toEqual(["a", "b"]);
    expect(d.heroes[0].xp).toEqual([100, 300, null]);
    expect(d.heroes[1].xp).toEqual([null, 50, 400]);
    expect(d.wealth).toEqual([100, 200, 300]);
  });
  it("finds the records where a level was gained", () => {
    expect(levelUps([1, 2, null, 3])).toEqual([1, 3]);
    expect(levelUps([null, 1, 1])).toEqual([]);
  });
  it("summarises in plain English", () => {
    const d = chartData(history);
    expect(summarise("wealth", d, 0, 2)).toBe("Wealth went from 100c to 300c over 3 quests.");
    expect(summarise("rests", d, 1, 2)).toBe("5 Short Rests across 2 quests.");
    expect(summarise("ko", d, 0, 2)).toBe("0 knock-outs across 3 quests.");
    expect(summarise("dmg", d, 0, 2)).toContain("B took the most damage");
    expect(summarise("dmg", d, 0, 2, new Set(["a"]))).toContain("A took the most damage");
  });
});
