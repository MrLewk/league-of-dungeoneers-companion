// Plans the "What's new" dialog shown once after an update.
// Pure on purpose: no storage or DOM access here, so it is easy to test.

export interface Release {
  version: string;
  date?: string;
  sections: Record<string, string[]>;
}

export interface WhatsNewPlan {
  show: boolean;
  /** Version to store as "last opened" straight away, whether or not anything is shown. */
  record: string;
  entries: Release[];
  title: string;
  intro: string;
}

export const LAST_VERSION_KEY = "lod-last-version";

/** The last version before the What's new card existed. Devices that already held saved data when it arrived are treated as updating from here. */
export const BASELINE_VERSION = "1.87.1";

/**
 * Works out which version this device last used.
 * A stored version wins. With none, a device that already had saved app data is an existing
 * install updating for the first time, so it counts as coming from the baseline. A device with
 * no data at all is a genuinely new visitor, so null (nothing shown).
 */
export function inferSeenVersion(stored: string | null | undefined, hadSavedData: boolean): string | null {
  if (stored && parseVersion(stored)) return stored;
  return hadSavedData ? BASELINE_VERSION : null;
}

/** Parses "1.87.1" into [1, 87, 1]; returns null for anything that is not plain dotted numbers. */
export function parseVersion(v: string | null | undefined): number[] | null {
  if (typeof v !== "string") return null;
  const m = v.trim().replace(/^v/i, "").match(/^\d+(\.\d+){0,2}$/);
  if (!m) return null;
  const p = m[0].split(".").map(Number);
  while (p.length < 3) p.push(0);
  return p;
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

const hasUserFacingItems = (r: Release) => Object.values(r.sections || {}).some((items) => Array.isArray(items) && items.some((t) => typeof t === "string" && t.trim()));

/**
 * @param seen     last version opened on this device, or null on a first visit
 * @param current  the running app version
 * @param releases every changelog entry (any order)
 */
export function planWhatsNew(seen: string | null | undefined, current: string, releases: Release[]): WhatsNewPlan {
  const none: WhatsNewPlan = { show: false, record: current, entries: [], title: "", intro: "" };
  if (!parseVersion(current)) return none;
  if (!seen || !parseVersion(seen)) return none; // first visit (or unreadable value): just record
  if (compareVersions(seen, current) >= 0) return none; // same version, or an older build
  const entries = releases
    .filter((r) => compareVersions(r.version, seen) > 0 && compareVersions(r.version, current) <= 0 && hasUserFacingItems(r))
    .sort((a, b) => compareVersions(b.version, a.version));
  if (!entries.length) return none;
  return { show: true, record: current, entries, title: `What's new in ${current}`, intro: `Updated from ${seen.replace(/^v/i, "")}. Here is what changed since you last used it.` };
}
