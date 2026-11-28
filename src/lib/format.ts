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

export const pdfName = (kind: string, worker: Worker) => `Gawah-${kind}-${worker.name}-${new Date().toISOString().slice(0, 10)}.pdf`;
