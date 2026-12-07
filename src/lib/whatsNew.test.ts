import { describe, it, expect } from "vitest";
import { planWhatsNew, compareVersions, parseVersion, inferSeenVersion, BASELINE_VERSION, type Release } from "./whatsNew";

const r = (version: string, items: string[] = ["Something you would notice"]): Release => ({ version, date: "2026-12-07", sections: { Added: items } });
const releases = [r("1.88.0"), r("1.87.1", ["Fixed a thing"]), r("1.87.0"), r("1.86.0")];

describe("parseVersion / compareVersions", () => {
  it("parses dotted numbers and a leading v", () => {
    expect(parseVersion("1.87.1")).toEqual([1, 87, 1]);
    expect(parseVersion("v2.0")).toEqual([2, 0, 0]);
  });
  it("rejects junk", () => {
    expect(parseVersion("beta")).toBeNull();
    expect(parseVersion("")).toBeNull();
    expect(parseVersion(null)).toBeNull();
  });
  it("compares numerically, not as text", () => {
    expect(compareVersions("1.9.0", "1.10.0")).toBe(-1);
    expect(compareVersions("1.87.1", "1.87.1")).toBe(0);
    expect(compareVersions("2.0.0", "1.99.99")).toBe(1);
  });
});

describe("inferSeenVersion", () => {
  it("uses the stored version when there is one", () => {
    expect(inferSeenVersion("1.88.0", true)).toBe("1.88.0");
    expect(inferSeenVersion("1.88.0", false)).toBe("1.88.0");
  });
  it("an existing install with no stored version counts as coming from the baseline", () => {
    expect(inferSeenVersion(null, true)).toBe(BASELINE_VERSION);
    expect(inferSeenVersion("garbage", true)).toBe(BASELINE_VERSION);
  });
  it("a brand-new device has no last version, so nothing is shown", () => {
    expect(inferSeenVersion(null, false)).toBeNull();
    expect(planWhatsNew(inferSeenVersion(null, false), "1.89.1", releases).show).toBe(false);
  });
  it("an existing install updating for the first time sees everything since the baseline", () => {
    const rel = [r("1.89.0"), r("1.88.0"), r("1.87.1", ["Fixed a thing"])];
    const p = planWhatsNew(inferSeenVersion(null, true), "1.89.0", rel);
    expect(p.show).toBe(true);
    expect(p.entries.map((e) => e.version)).toEqual(["1.89.0", "1.88.0"]);
  });
});

describe("planWhatsNew", () => {
  it("first visit: records the version and shows nothing", () => {
    const p = planWhatsNew(null, "1.88.0", releases);
    expect(p.show).toBe(false);
    expect(p.record).toBe("1.88.0");
  });
  it("same version: shows nothing", () => {
    expect(planWhatsNew("1.88.0", "1.88.0", releases).show).toBe(false);
  });
  it("older build than the stored version: shows nothing but records the running version", () => {
    const p = planWhatsNew("1.88.0", "1.87.0", releases);
    expect(p.show).toBe(false);
    expect(p.record).toBe("1.87.0");
  });
  it("shows only entries newer than the stored version, newest first", () => {
    const p = planWhatsNew("1.86.0", "1.88.0", releases);
    expect(p.show).toBe(true);
    expect(p.entries.map((e) => e.version)).toEqual(["1.88.0", "1.87.1", "1.87.0"]);
    expect(p.title).toBe("What's new in 1.88.0");
    expect(p.intro).toBe("Updated from 1.86.0. Here is what changed since you last used it.");
    expect(p.record).toBe("1.88.0");
  });
  it("never includes entries newer than the current version", () => {
    const p = planWhatsNew("1.86.0", "1.87.0", releases);
    expect(p.entries.map((e) => e.version)).toEqual(["1.87.0"]);
  });
  it("ignores entries with nothing user-facing, and shows nothing if none are left", () => {
    const quiet = [r("1.88.0", []), { version: "1.87.1", sections: { Fixed: ["  "] } }, r("1.87.0")];
    expect(planWhatsNew("1.87.0", "1.88.0", quiet).show).toBe(false);
    expect(planWhatsNew("1.86.0", "1.88.0", quiet).entries.map((e) => e.version)).toEqual(["1.87.0"]);
  });
  it("treats an unreadable stored value like a first visit", () => {
    const p = planWhatsNew("garbage", "1.88.0", releases);
    expect(p.show).toBe(false);
    expect(p.record).toBe("1.88.0");
  });
  it("sorts numerically across double-digit versions", () => {
    const rel = [r("1.9.0"), r("1.10.0")];
    expect(planWhatsNew("1.8.0", "1.10.0", rel).entries.map((e) => e.version)).toEqual(["1.10.0", "1.9.0"]);
  });
});
