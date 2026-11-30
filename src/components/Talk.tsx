import { BadgeCheck, Check, Clock, FileCheck2, Hammer, HandCoins, Loader2, MessageCircle, Mic, Phone, PhoneOff, Volume2, Wallet, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { HELPLINE } from "../lib/helpline";
import { rupees, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import type { LiveState } from "../lib/live";
import type { WorkType } from "../lib/parse";

export interface TalkFields {
  workType: WorkType;
  hours: number;
  agreed: number;
  received: number;
}

export interface TalkView {
  state: LiveState;
  lines: { who: "worker" | "gawah"; text: string; partial?: boolean }[];
  /** The day's record as the agent read it back; null while the talk is about something else. */
  fields: TalkFields | null;
  pending: number | null;
  docs: { kind: "pdf" | "form" | "labour" | "whatsapp" | "helpline" | "hisaab"; url?: string; pending?: number; days?: number }[];
}

interface Props {
  t: Strings;
  lang: Lang;
  workerName: string;
  site: string;
  view: TalkView;
  onEnd: () => void;
}

export function Talk({ t, lang, workerName, site, view, onEnd }: Props) {
  const { state, lines, fields, pending, docs } = view;
  const said = (who: "worker" | "gawah") => [...lines].reverse().find((l) => l.who === who)?.text;
  const sealed = pending !== null;
  const speaking = state === "speaking";
  // after a save the talk goes on, so the orb keeps showing listening / speaking; the stamp below shows the seal
  const done = sealed && !["listening", "speaking", "thinking", "connecting"].includes(state);
  // Bring new buttons into view: workers may not know to scroll.
  const docsRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (docs.length) docsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [docs.length]);

  const card = (Icon: typeof Clock, label: string, value: string) => (
    <div className="grid gap-0.5 rounded-lg border-2 border-ink bg-slip p-3">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft"><Icon size={18} /> {label}</span>
      <span className="text-2xl font-extrabold">{value}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto bg-cement" role="dialog" aria-modal="true" aria-label={t.speak}>
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-5 px-4 pt-4">
        <header className="flex items-center justify-between">
          <div>
            <p className="text-xl font-extrabold">{workerName}</p>
            <p className="text-sm text-ink-soft">{site}</p>
          </div>
          <button onClick={onEnd} aria-label={t.endTalk} className="grid size-12 place-items-center rounded-full border-2 border-ink bg-slip">
            <X />
          </button>
        </header>

        <div className="flex flex-col items-center gap-3 pt-2">
          <div className={`hazard grid size-40 place-items-center rounded-full ${state === "listening" ? "hazard-live" : ""}`}>
            <span className={`grid size-[76%] place-items-center rounded-full border-[6px] border-ink ${speaking ? "orb-speak bg-stamp text-slip" : done ? "bg-ok text-slip" : "bg-hivis"}`}>
              {done ? <BadgeCheck size={52} /> : speaking ? <Volume2 size={48} /> : state === "connecting" || state === "thinking" ? <Loader2 size={48} className="animate-spin" /> : <Mic size={52} />}
            </span>
          </div>
          <p className="font-bold text-ink-soft">
            {done ? t.sealedDone : state === "connecting" ? t.connecting : state === "thinking" ? t.thinking : state === "closed" || state === "error" ? t.notHeard : speaking ? t.gawahSpeaking : t.listening}
          </p>
        </div>

        {said("gawah") && (
          <p className="rounded-lg border-2 border-stamp bg-slip p-4 text-2xl font-bold leading-snug" aria-live="polite">
            {said("gawah")}
          </p>
        )}
        {said("worker") && <p className="text-ink-soft"><b>{t.youSaid}:</b> {said("worker")}</p>}

        {fields && (
          <div className="grid grid-cols-2 gap-2">
            {card(Hammer, t.work, WORK_LABEL[fields.workType][lang === "hi" ? 0 : 1])}
            {card(Clock, t.hours, String(fields.hours))}
            {card(HandCoins, t.agreed, rupees(fields.agreed))}
            {card(Wallet, t.received, rupees(fields.received))}
          </div>
        )}

        {sealed && (
          <div className="stamp stamp-in mx-auto flex flex-col items-center rounded-lg border-4 border-stamp px-6 py-3 text-stamp">
            <span className="flex items-center gap-2 text-2xl font-extrabold"><BadgeCheck size={28} /> {t.sealedDone}</span>
            <span className="font-bold">{t.pending}: {rupees(pending)}</span>
          </div>
        )}

        {docs.length > 0 && (
          <ul ref={docsRef} className="grid scroll-mb-24 gap-2">
            {docs.map((d, i) => (
              <li key={i}>
                {d.kind === "hisaab" ? (
                  <div className="rounded-lg border-2 border-ink bg-slip px-4 py-3">
                    <p className="text-sm font-semibold text-ink-soft">{t.pendingLabel}</p>
                    <p className="font-display text-4xl tabular-nums">{rupees(d.pending ?? 0)}</p>
                    <p className="text-sm font-semibold text-ink-soft">{d.days} {t.days}</p>
                  </div>
                ) : d.kind === "helpline" ? (
                  <a href={HELPLINE.tel} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-ok text-lg font-bold text-slip">
                    <Phone /> {t.callHelpline(HELPLINE.display)}
                  </a>
                ) : d.kind === "whatsapp" ? (
                  <a href={d.url} target="_blank" rel="noopener" className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-ok text-lg font-bold text-slip">
                    <MessageCircle /> {t.openWhatsapp}
                  </a>
                ) : (
                  <p className="flex min-h-14 items-center gap-2 rounded-lg border-2 border-ok bg-slip px-4 font-bold text-ok">
                    <FileCheck2 /> {d.kind === "pdf" ? t.pdfReady : d.kind === "labour" ? t.labourReady : t.formReady}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="sticky bottom-0 -mx-4 mt-auto bg-cement px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
          <button onClick={onEnd} className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-full text-lg font-bold text-slip ${sealed ? "bg-ink" : "bg-due"}`}>
            {sealed ? <Check /> : <PhoneOff />} {sealed ? t.done : t.endTalk}
          </button>
        </div>
      </div>
    </div>
  );
}
