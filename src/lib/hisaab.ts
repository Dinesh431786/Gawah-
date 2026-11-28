import type { Entry } from "./chain";

const VOUCH_RADIUS_M = 200;
export const LABOUR_CARD_DAYS = 90;

/** The fields crew vouching needs; other workers' entries arrive from the server with only these. */
export type Vouchable = Pick<Entry, "id" | "worker" | "site" | "date" | "hours" | "lat" | "lng">;

function distanceM(a: Vouchable, b: Vouchable): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

interface Vouch {
  count: number;
  names: string[];
  hoursMismatch: string[];
}

export function vouchesFor(entry: Vouchable, all: Vouchable[]): Vouch {
  const crew = new Map<string, Vouchable>();
  for (const o of all) {
    if (o.worker === entry.worker || o.date !== entry.date || o.site !== entry.site) continue;
    const d = distanceM(entry, o);
    if (d !== null && d > VOUCH_RADIUS_M) continue;
    crew.set(o.worker, o);
  }
  const others = [...crew.values()];
  return {
    count: others.length,
    names: others.map((o) => o.worker),
    hoursMismatch: others.filter((o) => o.hours != null && entry.hours != null && o.hours !== entry.hours).map((o) => o.worker),
  };
}

const sum = (xs: (number | null)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

export function totals(mine: Entry[]) {
  const earned = sum(mine.map((e) => e.agreed));
  const received = sum(mine.map((e) => e.received));
  return {
    days: new Set(mine.map((e) => e.date)).size,
    hours: sum(mine.map((e) => e.hours)),
    earned,
    received,
    pending: earned - received,
  };
}

export function labourDays(mine: Entry[], today = new Date()): number {
  const since = new Date(today);
  since.setFullYear(since.getFullYear() - 1);
  const cutoff = since.toISOString().slice(0, 10);
  return new Set(mine.filter((e) => e.date > cutoff).map((e) => e.date)).size;
}
