import { Calendar, Check, Clock, Hammer, HandCoins, MapPin, RotateCcw, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EntryFields } from "../lib/chain";
import { rupees, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import { hear, say, yesNo } from "../lib/speech";
import { dayLabel } from "../lib/format";

export type Draft = Omit<EntryFields, "id" | "worker" | "createdAt">;
type NumKey = "hours" | "agreed" | "received";

interface Props {
  t: Strings;
  lang: Lang;
  draft: Draft;
  onSave: (d: Draft) => void;
  onRetry: () => void;
}

export function Confirm({ t, lang, draft, onSave, onRetry }: Props) {
  const [d, setD] = useState(draft);
  const [listening, setListening] = useState(false);
  const asked = useRef(false);
  const missing = (["hours", "agreed", "received"] as NumKey[]).filter((k) => d[k] == null);
  const spoken = (n: number | null) => (n == null ? "—" : String(n));

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    (async () => {
      await say(t.readBack(spoken(draft.hours), spoken(draft.agreed), spoken(draft.received)), lang);
      if (["hours", "agreed", "received"].some((k) => draft[k as NumKey] == null)) return;
      try {
        const session = await hear(lang, { maxMs: 6000, keepAudio: false });
        setListening(true);
        const answer = yesNo((await session.done).text);
        if (answer === "yes") confirm();
        if (answer === "no") onRetry();
      } catch {
        /* buttons still work */
      } finally {
        setListening(false);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function confirm() {
    void say(t.savedSpoken, lang);
    onSave(d);
  }

  const card = (Icon: typeof Clock, label: string, value: React.ReactNode, key?: NumKey) => (
    <div className={`grid gap-1 rounded border-2 bg-slip p-3 ${key && d[key] == null ? "border-due" : "border-ink"}`}>
      <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-soft"><Icon size={18} /> {label}</span>
      {key && d[key] == null ? (
        <input
          type="number"
          inputMode="numeric"
          placeholder={t.missing}
          aria-label={label}
          onChange={(e) => setD({ ...d, [key]: e.target.value === "" ? null : Number(e.target.value) })}
          className="min-h-12 w-full rounded border-2 border-due bg-white px-2 text-2xl font-extrabold"
        />
      ) : (
        <span className="text-2xl font-extrabold">{value}</span>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-10 overflow-y-auto bg-ink/60" role="dialog" aria-modal="true" aria-label={t.confirmTitle}>
      <div className="mx-auto mt-10 max-w-md rounded-t-xl bg-cement p-4 pb-8">
        <h2 className="text-2xl font-extrabold">{t.confirmTitle}</h2>
        <p className="mt-1 text-ink-soft">“{d.transcript}”</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {card(Clock, t.hours, d.hours, "hours")}
          {card(HandCoins, t.agreed, rupees(d.agreed), "agreed")}
          {card(Wallet, t.received, rupees(d.received), "received")}
          {card(Hammer, t.work, WORK_LABEL[d.workType][lang === "hi" ? 0 : 1])}
          {card(Calendar, t.date, dayLabel(d.date, lang))}
          {card(MapPin, t.site, <span className="text-lg">{d.site}</span>)}
        </div>
        <p className={`mt-4 text-center font-semibold ${listening ? "text-stamp" : "text-ink-soft"}`}>
          {missing.length ? t.missing : t.sayYesNo}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={onRetry} className="flex min-h-14 items-center justify-center gap-2 rounded border-2 border-due bg-slip font-bold text-due">
            <RotateCcw /> {t.no}
          </button>
          <button
            onClick={confirm}
            disabled={missing.length > 0}
            className="flex min-h-14 items-center justify-center gap-2 rounded bg-ink font-bold text-slip disabled:opacity-40"
          >
            <Check /> {t.yes}
          </button>
        </div>
      </div>
    </div>
  );
}
