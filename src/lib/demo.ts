import type { EntryFields } from "./chain";
import { isoDay, parse } from "./parse";
import { SITE, type Worker } from "./store";

const LAT = 28.6271, LNG = 77.3727;

const LINES = [
  "आज ग्रीन मॉल साइट पे ढलाई की, 10 घंटे, 600 तय थे, कुछ नहीं मिला",
  "आज सरिया बंधाई का काम, 9 घंटे, 600 रुपये तय, 200 खर्ची मिली",
  "आज 8 घंटे चिनाई की, दिहाड़ी 600, कुछ नहीं मिला",
  "Aaj shuttering ka kaam, 10 ghante, 600 tay the, 300 mile",
  "आज प्लास्टर किया, 9 घंटे, छह सौ तय, ठेकेदार ने एक पैसा नहीं दिया",
];

function entry(worker: string, day: Date, line: string, w: number, hoursOverride?: number): EntryFields {
  const p = parse(line, day);
  const at = new Date(day);
  at.setHours(18, 10 + w * 6, 0, 0);
  return {
    id: `demo-${crypto.randomUUID()}`,
    worker,
    site: SITE,
    date: isoDay(day),
    createdAt: at.toISOString(),
    transcript: line,
    workType: p.workType,
    hours: hoursOverride ?? p.hours,
    agreed: p.agreed,
    received: p.received,
    lat: LAT + w * 0.0003,
    lng: LNG - w * 0.0002,
    audioHash: null,
  };
}

/** A year of history for the first demo worker and two weeks for the whole demo crew. */
export function demoEntries(crew: Worker[], today = new Date()): EntryFields[] {
  const out: EntryFields[] = [];
  const dayAgo = (n: number) => { const d = new Date(today); d.setDate(d.getDate() - n); return d; };
  const [first, second] = crew;

  // the first worker's older history: 48 workdays spread over the past year.
  for (let i = 0; i < 48; i++) out.push(entry(first.id, dayAgo(20 + i * 7), LINES[i % LINES.length], 0));

  // Last two weeks: the whole crew, with gaps so some days are vouched and some are not.
  for (let n = 14; n >= 1; n--) {
    const line = LINES[n % LINES.length];
    crew.forEach(({ id }, w) => {
      if (id !== first.id && (n + w) % 3 === 0) return;
      const mismatch = n === 3 && id === second.id ? 7 : undefined;
      out.push(entry(id, dayAgo(n), line, w, mismatch));
    });
  }
  return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
