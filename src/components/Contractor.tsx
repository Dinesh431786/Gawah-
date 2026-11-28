import { BadgeCheck, Check, Languages, X } from "lucide-react";
import { useEffect, useState } from "react";
import { rupees, type Lang, type Strings } from "../lib/i18n";
import { getRequest, replyRequest, type WageRequest } from "../lib/sync";
import { Logo } from "./Logo";

interface Props {
  id: string;
  t: Strings;
  lang: Lang;
  onLang: (lang: Lang) => void;
}

export function Contractor({ id, t, lang, onLang }: Props) {
  const [request, setRequest] = useState<WageRequest | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => { getRequest(id).then(setRequest, () => setError(t.requestMissing)); }, [id, t.requestMissing]);

  async function answer(decision: "confirm" | "dispute") {
    setSending(true);
    try {
      setRequest(await replyRequest(id, decision));
    } catch {
      setRequest(await getRequest(id).catch(() => request));
    } finally {
      setSending(false);
    }
  }

  const s = request?.totals;
  return (
    <main className="mx-auto grid max-w-md gap-5 px-4 py-4">
      <header className="flex items-center justify-between">
        <Logo tagline={t.tagline} />
        <button onClick={() => onLang(lang === "hi" ? "en" : "hi")} className="flex min-h-12 items-center gap-1 rounded border-2 border-ink bg-slip px-2 font-bold">
          <Languages size={20} /> {lang === "hi" ? "EN" : "हिं"}
        </button>
      </header>

      {error && <p className="rounded border-2 border-due p-4 font-semibold text-due">{error}</p>}

      {request && s && (
        <>
          <section className="border-b-2 border-ink pb-4">
            <p className="font-semibold">{t.cTitle(request.name, request.site)}</p>
            <p className="text-ink-soft">{request.from} → {request.to}</p>
            <p className="mt-2 font-display text-6xl leading-none text-due">{rupees(s.pending)}</p>
            <p className="font-semibold">{t.pending}</p>
          </section>

          <dl className="grid grid-cols-2 gap-3">
            {[[t.days, String(s.days)], [t.hours, String(s.hours)], [t.earned, rupees(s.earned)], [t.received, rupees(s.received)]].map(([k, v]) => (
              <div key={k} className="border-l-4 border-ink pl-2.5">
                <dt className="text-sm text-ink-soft">{k}</dt>
                <dd className="text-xl font-extrabold">{v}</dd>
              </div>
            ))}
          </dl>

          {request.decision ? (
            <div className={`stamp stamp-in mx-auto flex flex-col items-center rounded-lg border-4 px-6 py-3 ${request.decision === "confirm" ? "border-ok text-ok" : "border-due text-due"}`}>
              <span className="flex items-center gap-2 text-2xl font-extrabold"><BadgeCheck size={28} /> {request.decision === "confirm" ? t.thekedarYes : t.thekedarNo}</span>
              <span className="text-sm font-semibold">{request.repliedAt && new Date(request.repliedAt).toLocaleString("en-IN")}</span>
            </div>
          ) : (
            <section className="grid gap-3">
              <h1 className="text-2xl font-extrabold">{t.cAsk}</h1>
              <p className="text-ink-soft">{t.cNote}</p>
              <div className="grid grid-cols-2 gap-2">
                <button disabled={sending} onClick={() => answer("dispute")} className="flex min-h-16 items-center justify-center gap-2 rounded-lg border-2 border-due bg-slip text-lg font-bold text-due">
                  <X /> {t.cNo}
                </button>
                <button disabled={sending} onClick={() => answer("confirm")} className="flex min-h-16 items-center justify-center gap-2 rounded-lg bg-ink text-lg font-bold text-slip">
                  <Check /> {t.cYes}
                </button>
              </div>
            </section>
          )}
          <p className="break-all text-xs text-ink-soft">SHA-256 {request.hash}</p>
        </>
      )}
    </main>
  );
}
