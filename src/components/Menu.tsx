import { Check, Database, FileText, RotateCcw, Trash2, X } from "lucide-react";
import { useState } from "react";
import type { Lang, Strings } from "../lib/i18n";
import type { Worker } from "../lib/store";

interface Props {
  t: Strings;
  lang: Lang;
  /** The phone's owner first, then the demo crew. */
  crew: Worker[];
  workerId: string;
  onLang: (lang: Lang) => void;
  onWorker: (id: string) => void;
  onDemo: () => void;
  onReset: () => void;
  onPolicy: () => void;
  onForget: () => Promise<void>;
  onClose: () => void;
}

/** Everything secondary lives here, grouped, so the main screens keep one job each. */
export function Menu({ t, lang, crew, workerId, onLang, onWorker, onDemo, onReset, onPolicy, onForget, onClose }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const act = (fn: () => void) => () => { fn(); onClose(); };
  const forget = async () => {
    if (!confirming) return setConfirming(true);
    try {
      await onForget();
      onClose();
    } catch {
      setNote(t.serverDown);
    }
  };
  const group = (title: string) => <h3 className="mb-2 mt-5 text-sm font-bold text-ink-soft first:mt-0">{title}</h3>;
  const choice = (selected: boolean, label: React.ReactNode, onClick: () => void) => (
    <button onClick={onClick} className={`flex min-h-14 w-full items-center justify-between rounded-lg border-2 px-4 text-lg font-bold ${selected ? "border-ink bg-hivis" : "border-rule bg-slip"}`}>
      <span>{label}</span>
      {selected && <Check />}
    </button>
  );

  return (
    <div className="fixed inset-0 z-30 flex items-end bg-ink/50" role="dialog" aria-modal="true" aria-label={t.menu} onClick={onClose}>
      <div className="mx-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-cement p-4 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-2xl font-extrabold">{t.menu}</h2>
          <button onClick={onClose} aria-label={t.close} className="grid size-12 place-items-center rounded-full border-2 border-ink bg-slip"><X /></button>
        </div>

        {group(t.languageLabel)}
        <div className="grid grid-cols-2 gap-2">
          {choice(lang === "hi", "हिन्दी", () => onLang("hi"))}
          {choice(lang === "en", "English", () => onLang("en"))}
        </div>

        {group(t.switchWorker)}
        <ul className="grid gap-1.5">
          {crew.map((w, i) => (
            <li key={w.id}>{choice(w.id === workerId, i === 0
              ? <>{t.me} {w.name && <span className="font-normal text-ink-soft">{w.name}</span>}</>
              : <>{lang === "hi" ? w.hiName : w.name} <span className="font-normal text-ink-soft">{lang === "hi" ? w.name : w.hiName}</span></>, act(() => onWorker(w.id)))}</li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-ink-soft">{t.demoNote}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button onClick={act(onDemo)} className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-ink font-bold text-slip"><Database size={20} /> {t.demo}</button>
          <button onClick={act(onReset)} className="flex min-h-14 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-slip font-bold"><RotateCcw size={20} /> {t.reset}</button>
        </div>

        {group(t.privacyGroup)}
        <div className="grid gap-1">
          <button onClick={onPolicy} className="flex min-h-12 items-center gap-2 font-bold"><FileText size={20} /> {t.policyTitle}</button>
          <button onClick={forget} className={`flex min-h-12 items-center gap-2 text-left font-bold text-due ${confirming ? "rounded-lg bg-due-soft px-2" : ""}`}>
            <Trash2 size={20} className="shrink-0" /> {confirming ? t.deleteConfirm : t.deleteMine}
          </button>
          {note && <p className="text-sm font-semibold text-due">{note}</p>}
        </div>
      </div>
    </div>
  );
}
