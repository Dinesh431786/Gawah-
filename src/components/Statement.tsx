import { ShieldCheck, ShieldX } from "lucide-react";
import { forwardRef } from "react";
import type { Entry } from "../lib/chain";
import { BLANK, printedName, shortDate, shortHash } from "../lib/format";
import { LABOUR_CARD_DAYS, labourDays, totals, vouchesFor, type Vouchable } from "../lib/hisaab";
import { rupees, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import type { Worker } from "../lib/store";
import type { Receipt } from "../lib/sync";
import { HELPLINE } from "../lib/helpline";
import { LogoMark } from "./Logo";

export interface StatementProps {
  t: Strings;
  lang: Lang;
  worker: Worker;
  mine: Entry[];
  all: Vouchable[];
  receipts: Record<string, Receipt>;
  chainOk: boolean | null;
}

export function DocHeader({ title, stamp }: { title: string; stamp?: React.ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-4 border-b-[3px] border-ink pb-4">
      <div className="flex items-center gap-3">
        <LogoMark size={52} />
        <div>
          <p className="font-display text-3xl leading-none">गवाह</p>
          <h1 className="mt-1 text-lg font-extrabold">{title}</h1>
        </div>
      </div>
      {stamp}
    </header>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-ink-soft">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}

/** Work and wage statement: the document behind "PDF डाउनलोड" and the print page. */
export const Statement = forwardRef<HTMLElement, StatementProps>(function Statement({ t, lang, worker, mine, all, receipts, chainOk }, ref) {
  const s = totals(mine);
  const rows = [...mine].sort((a, b) => a.date.localeCompare(b.date));
  const hi = lang === "hi";
  const broken = chainOk === false;

  return (
    <main ref={ref} className="mx-auto max-w-3xl bg-white p-8 text-[14px] text-ink">
      <DocHeader
        title={hi ? "काम और मज़दूरी का हिसाब" : "Work and wage statement"}
        stamp={
          <div className={`stamp shrink-0 rounded-md border-[3px] px-3 py-1.5 text-center font-extrabold ${broken ? "border-due text-due" : "border-stamp text-stamp"}`}>
            <span className="flex items-center gap-1.5">
              {broken ? <ShieldX size={18} /> : <ShieldCheck size={18} />}
              {broken ? (hi ? "बदलाव पकड़ा गया" : "Change detected") : hi ? "सत्यापित" : "Verified"}
            </span>
            <span className="block text-[11px] font-semibold">{broken ? t.chainBad(1) : hi ? "कोई बदलाव नहीं" : "No record changed"}</span>
          </div>
        }
      />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 py-4 sm:grid-cols-4">
        <Fact label={hi ? "मज़दूर" : "Worker"} value={printedName(worker)} />
        <Fact label={hi ? "ठेकेदार" : "Contractor"} value={worker.contractor || BLANK} />
        <Fact label={t.site} value={worker.site || BLANK} />
        <Fact label={hi ? "अवधि" : "Period"} value={rows.length ? `${shortDate(rows[0].date)} – ${shortDate(rows.at(-1)!.date)}` : "—"} />
      </dl>

      <dl className="grid grid-cols-5 border-2 border-ink">
        {[[t.days, String(s.days)], [t.hours, String(s.hours)], [t.earned, rupees(s.earned)], [t.received, rupees(s.received)], [t.pending, rupees(s.pending)]].map(([k, v], i) => (
          <div key={k} className={`p-3 ${i ? "border-l-2 border-ink" : ""} ${i === 4 ? "bg-due-soft" : ""}`}>
            <dt className="text-xs font-semibold text-ink-soft">{k}</dt>
            <dd className={`text-lg font-extrabold tabular-nums ${i === 4 ? "text-due" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-ink-soft">{t.labourGoal}: {t.labour(labourDays(mine), LABOUR_CARD_DAYS)}. {t.labourNote}</p>

      <table className="mt-5 w-full border-collapse text-left tabular-nums">
        <thead>
          <tr className="border-b-2 border-ink text-xs text-ink-soft">
            <th className="py-1.5 pr-2 font-semibold">{t.date}</th>
            <th className="pr-2 font-semibold">{t.work}</th>
            <th className="pr-2 text-right font-semibold">{t.hours}</th>
            <th className="pr-2 text-right font-semibold">{t.agreed}</th>
            <th className="pr-2 text-right font-semibold">{t.received}</th>
            <th className="pr-2 text-right font-semibold">{t.owed}</th>
            <th className="pr-2 text-center font-semibold">{t.witnesses}</th>
            <th className="font-semibold">{t.sealed}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="break-inside-avoid border-b border-rule">
              <td className="whitespace-nowrap py-1.5 pr-2">{shortDate(e.date)}</td>
              <td className="pr-2">{WORK_LABEL[e.workType][hi ? 0 : 1]}</td>
              <td className="pr-2 text-right">{e.hours ?? "—"}</td>
              <td className="pr-2 text-right">{rupees(e.agreed)}</td>
              <td className="pr-2 text-right">{rupees(e.received)}</td>
              <td className="pr-2 text-right font-bold">{rupees((e.agreed ?? 0) - (e.received ?? 0))}</td>
              <td className="pr-2 text-center">{vouchesFor(e, all).count || "—"}</td>
              <td className="whitespace-nowrap font-mono text-[11px]">{shortHash(e.hash)}{receipts[e.id] ? " ✓" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="mt-6 grid gap-2 border-t-2 border-ink pt-3 text-xs leading-relaxed text-ink-soft">
        <p>
          {hi
            ? "हर दिन का रिकॉर्ड मज़दूर की आवाज़ से दर्ज हुआ, SHA-256 से सील हुआ और पिछले रिकॉर्ड से जुड़ा है। ✓ का मतलब है कि गवाह सर्वर ने उसी समय उस सील की हस्ताक्षरित रसीद दी। किसी भी रिकॉर्ड में बाद में बदलाव करने से सील टूट जाती है।"
            : "Each day was recorded by the worker's voice, sealed with SHA-256 and chained to the previous record. ✓ means the Gawah server issued a signed receipt for that seal at the time. Changing any record later breaks the seal."}
        </p>
        <p>
          {hi
            ? "यह मज़दूर का अपना रिकॉर्ड है, लेबर हेल्पलाइन या यूनियन के साथ बातचीत के लिए। यह सरकारी प्रमाणपत्र नहीं है और अकेले अदालत का सबूत नहीं है।"
            : "This is the worker's own record, for a labour helpline or union mediator. It is not an official certificate and not court evidence on its own."}
        </p>
        <p className="font-bold text-ink">
          {hi ? `मज़दूरी नहीं मिली? ${HELPLINE.name} पर मुफ़्त कॉल करें: ${HELPLINE.display}` : `Wages not paid? Call ${HELPLINE.name} free: ${HELPLINE.display}`}
        </p>
      </section>

      <footer className="mt-10 grid grid-cols-2 gap-10 text-xs text-ink-soft">
        <div className="border-t border-ink pt-1">{hi ? "मज़दूर के हस्ताक्षर / अंगूठा" : "Worker's signature / thumb"}</div>
        <div className="border-t border-ink pt-1">{hi ? "देखने वाले के हस्ताक्षर, तारीख" : "Reviewed by, date"}</div>
      </footer>
    </main>
  );
});
