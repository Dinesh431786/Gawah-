import { ChevronRight, CloudDownload, FileDown, HardHat, IdCard, Loader2, Phone, ShieldCheck, ShieldX, Volume2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { verifyChain, type Entry } from "../lib/chain";
import { LABOUR_CARD_DAYS, labourDays, totals, type Vouchable } from "../lib/hisaab";
import { rupees, type Lang, type Strings } from "../lib/i18n";
import { say } from "../lib/speech";
import type { Worker } from "../lib/store";
import { thekedarLink, type Receipt, type WageRequest } from "../lib/sync";
import { HELPLINE } from "../lib/helpline";
import { EntryRow } from "./EntryRow";

interface Props {
  t: Strings;
  lang: Lang;
  worker: Worker;
  /** Workers on this phone, to name witnesses. */
  crew: Worker[];
  mine: Entry[];
  all: Vouchable[];
  local: Entry[];
  receipts: Record<string, Receipt>;
  freshId: string | null;
  requests: WageRequest[];
  onRequestsChanged: () => Promise<void>;
  onLabourCard: () => Promise<void>;
  onPdf: () => Promise<void>;
  onRestore: () => Promise<void>;
}

const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

export function Hisaab({ t, lang, worker, crew, mine, all, local, receipts, freshId, requests, onRequestsChanged, onLabourCard, onPdf, onRestore }: Props) {
  const [chain, setChain] = useState<{ ok: boolean; broken: string[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const s = totals(mine);
  const labour = labourDays(mine);


  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setNote("");
    try {
      await fn();
    } catch {
      setNote(t.serverDown);
    } finally {
      setBusy(null);
    }
  }

  const askThekedar = () => run("thekedar", async () => {
    window.open(await thekedarLink(worker, mine), "_blank", "noopener");
    await onRequestsChanged();
  });

  const action = (key: string, Icon: typeof FileDown, label: string, hint: string, onClick: () => void, extra?: ReactNode) => (
    <li className="border-b border-rule last:border-0">
      <button onClick={onClick} disabled={busy !== null} className="flex min-h-16 w-full items-center gap-3 py-2 text-left disabled:opacity-60">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-cement">
          {busy === key ? <Loader2 className="animate-spin" /> : <Icon />}
        </span>
        <span className="flex-1">
          <span className="block font-bold">{label}</span>
          <span className="block text-sm text-ink-soft">{hint}</span>
        </span>
        <ChevronRight className="text-ink-soft" />
      </button>
      {extra}
    </li>
  );

  return (
    <main className="grid gap-7">
      <section>
        <p className="font-semibold text-ink-soft">{t.pendingLabel}</p>
        <p className="font-display text-6xl leading-tight tabular-nums">{rupees(s.pending)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-3 border-t-2 border-ink pt-3">
          {[[t.days, String(s.days)], [t.earned, rupees(s.earned)], [t.received, rupees(s.received)]].map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-ink-soft">{k}</dt>
              <dd className="text-lg font-extrabold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-sm font-semibold">
            <span>{t.labourGoal}</span>
            <span className="tabular-nums">{t.labour(labour, LABOUR_CARD_DAYS)}</span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-cement-deep">
            <div className="h-full rounded-full bg-stamp" style={{ width: `${Math.min(100, (labour / LABOUR_CARD_DAYS) * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-ink-soft">{t.labourNote}</p>
        </div>
      </section>

      <section className="rounded-xl border-2 border-ink bg-slip px-3">
        <ul>
          {action("speak", Volume2, t.readPending, t.readPendingHint, () => run("speak", () => say(t.pendingSpoken(s.pending), lang)))}
          {action("pdf", FileDown, t.downloadPdf, t.pdfHint, () => run("pdf", onPdf))}
          {action("labour", IdCard, t.labourCard, t.labourCardHint(labour, LABOUR_CARD_DAYS), () => run("labour", onLabourCard))}
          <li className="border-b border-rule">
            <a href={HELPLINE.tel} className="flex min-h-16 w-full items-center gap-3 py-2">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ok text-slip"><Phone /></span>
              <span className="flex-1">
                <span className="block font-bold">{t.helpTitle}</span>
                <span className="block text-sm text-ink-soft">{t.helpHint(HELPLINE.name, HELPLINE.display)}</span>
              </span>
              <ChevronRight className="text-ink-soft" />
            </a>
          </li>
          {action("thekedar", HardHat, t.askThekedar, t.askThekedarNote, askThekedar, requests.length > 0 && (
            <ul className="mb-3 grid gap-1 pl-14 text-sm">
              {requests.slice(0, 3).map((r) => (
                <li key={r.id} className="flex justify-between gap-2">
                  <span className="text-ink-soft">{r.from} → {r.to}</span>
                  <b className={r.decision === "confirm" ? "text-ok" : r.decision === "dispute" ? "text-due" : "text-ink-soft"}>
                    {r.decision === "confirm" ? t.thekedarYes : r.decision === "dispute" ? t.thekedarNo : t.thekedarSilent(daysSince(r.createdAt))}
                  </b>
                </li>
              ))}
            </ul>
          ))}
        </ul>
      </section>
      <div className="-mt-4 grid gap-1">
        <button onClick={() => run("verify", async () => setChain(await verifyChain(local)))} className="flex min-h-12 items-center gap-2 self-start font-bold text-stamp">
          {busy === "verify" ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />} {t.verify}
        </button>
        {chain && (
          <p className={`flex items-center gap-1.5 text-sm font-bold ${chain.ok ? "text-ok" : "text-due"}`}>
            {chain.ok ? <ShieldCheck size={16} /> : <ShieldX size={16} />} {chain.ok ? t.chainOk : t.chainBad(chain.broken.length)}
          </p>
        )}
        {note && <p className="font-semibold text-due">{note}</p>}
      </div>

      <section>
        <div className="mb-1 flex items-baseline justify-between border-b-2 border-ink pb-1">
          <h2 className="text-lg font-extrabold">{t.allDays}</h2>
          <span className="text-sm text-ink-soft">{t.owed}</span>
        </div>
        {mine.length === 0 ? (
          <div className="grid gap-3 py-4">
            <p className="text-ink-soft">{t.empty}</p>
            <button onClick={() => run("restore", onRestore)} className="flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-slip font-bold">
              <CloudDownload /> {t.restore}
            </button>
          </div>
        ) : (
          <ul>
            {[...mine].reverse().map((e) => <EntryRow key={e.id} t={t} lang={lang} entry={e} all={all} crew={crew} requests={requests} receipt={receipts[e.id]} fresh={e.id === freshId} />)}
          </ul>
        )}
      </section>
    </main>
  );
}
