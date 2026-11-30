import { AlertTriangle, ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Entry } from "../lib/chain";
import { dayLabel, dayParts, shortHash, witnessNames } from "../lib/format";
import { vouchesFor, type Vouchable } from "../lib/hisaab";
import { rupees, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import { proofChecks } from "../lib/proof";
import type { Worker } from "../lib/store";
import type { Receipt, WageRequest } from "../lib/sync";
import { ProofList, ProofMeter } from "./ProofMeter";
import { SpeakButton } from "./SpeakButton";

interface Props {
  t: Strings;
  lang: Lang;
  entry: Entry;
  all: Vouchable[];
  /** Workers on this phone, to name witnesses. */
  crew: Worker[];
  requests: WageRequest[];
  receipt?: Receipt;
  fresh?: boolean;
}

/** One day in the register: date, work, how strong the proof is, and what's still owed. Tap for the full record. */
export function EntryRow({ t, lang, entry: e, all, crew, requests, receipt, fresh }: Props) {
  const [open, setOpen] = useState(false);
  const vouch = vouchesFor(e, all);
  const witnesses = witnessNames(vouch.names, crew, lang === "hi").join(", ");
  const differ = witnessNames(vouch.hoursMismatch, crew, lang === "hi").join(", ");
  const checks = proofChecks(e, vouch.count, Boolean(receipt), requests);
  const due = (e.agreed ?? 0) - (e.received ?? 0);
  const { day, rest } = dayParts(e.date, lang);
  const work = WORK_LABEL[e.workType][lang === "hi" ? 0 : 1];

  return (
    <li className={`border-b border-rule ${fresh ? "bg-hivis/25" : ""}`}>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="grid min-h-16 w-full grid-cols-[3.5rem_1fr_auto_1.25rem] items-center gap-3 py-2.5 text-left"
      >
        <span className="leading-none">
          <span className="block font-display text-2xl">{day}</span>
          <span className="text-xs text-ink-soft">{rest}</span>
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">
            {work}
            <span className="font-normal text-ink-soft">{e.hours != null && `, ${e.hours} ${t.hours}`}</span>
          </span>
          <span className="mt-1 flex items-center gap-2">
            <ProofMeter t={t} checks={checks} />
            {vouch.hoursMismatch.length > 0 && <AlertTriangle size={14} className="text-due" aria-label={t.mismatch(differ)} />}
          </span>
        </span>
        <span className={`text-right font-display text-xl tabular-nums ${due > 0 ? "text-due" : "text-ok"}`}>{rupees(due)}</span>
        <ChevronDown size={18} className={`text-ink-soft transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="grid gap-3 pb-4 pl-[4.25rem] text-sm">
          <SpeakButton t={t} lang={lang} text={t.daySpeech(dayLabel(e.date, lang), work, e.hours, e.agreed, e.received)} />
          <p>“{e.transcript}”</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-ink-soft">{t.agreed}</dt>
            <dd className="tabular-nums">{rupees(e.agreed)}</dd>
            <dt className="text-ink-soft">{t.received}</dt>
            <dd className="tabular-nums">{rupees(e.received)}</dd>
            <dt className="text-ink-soft">{t.site}</dt>
            <dd>{e.site}</dd>
            {vouch.count > 0 && (
              <>
                <dt className="text-ink-soft">{t.witnesses}</dt>
                <dd>{witnesses}</dd>
              </>
            )}
            {vouch.hoursMismatch.length > 0 && (
              <>
                <dt className="text-due">{t.check}</dt>
                <dd className="text-due">{t.mismatch(differ)}</dd>
              </>
            )}
          </dl>
          <div className="rounded-lg border border-rule bg-slip p-3">
            <p className="mb-2 font-bold">{t.proof}</p>
            <ProofList t={t} checks={checks} />
            <p className="mt-2 font-mono text-xs text-ink-soft">SHA-256 {shortHash(e.hash)}</p>
          </div>
        </div>
      )}
    </li>
  );
}
