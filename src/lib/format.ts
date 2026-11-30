import type { Lang } from "./i18n";
import type { Worker } from "./store";

const locale = (lang: Lang) => (lang === "hi" ? "hi-IN" : "en-IN");
const at = (date: string) => new Date(`${date}T12:00:00`);

export const dayLabel = (date: string, lang: Lang) =>
  at(date).toLocaleDateString(locale(lang), { weekday: "short", day: "numeric", month: "short" });

/** Splits a date for the register's date column: big day number, small weekday + month. */
export const dayParts = (date: string, lang: Lang) => ({
  day: at(date).getDate(),
  rest: at(date).toLocaleDateString(locale(lang), { weekday: "short", month: "short" }),
});

export const shortHash = (hash: string) => `${hash.slice(0, 6)}…${hash.slice(-4)}`;

export const shortDate = (date: string) =>
  at(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });

export const pdfName = (kind: string, worker: Worker) =>
  `Gawah-${kind}${worker.name ? `-${worker.name.replace(/\s+/g, "-")}` : ""}-${new Date().toISOString().slice(0, 10)}.pdf`;

/** A line to fill by hand where a document needs something the worker has not told Gawah yet. */
export const BLANK = "____________";

/** A worker's name on documents: both scripts when they differ, a blank line when not known yet. */
export const printedName = (w: Worker) => (!w.name ? BLANK : w.name === w.hiName ? w.name : `${w.name} (${w.hiName})`);

/** Witnesses from this phone by name; witnesses on other phones are only counted, their names never leave their phone. */
export function witnessNames(ids: Iterable<string>, crew: Worker[], hi: boolean): string[] {
  const names: string[] = [];
  let others = 0;
  for (const id of new Set(ids)) {
    const w = crew.find((c) => c.id === id);
    if (w?.name) names.push(hi ? w.hiName : w.name);
    else others++;
  }
  if (others) names.push(hi ? `${others} साथी, दूसरे फ़ोन से` : `${others} co-worker${others > 1 ? "s" : ""} on other phones`);
  return names;
}
