import { ArrowDown, CheckCircle2, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sha256, type Entry } from "../lib/chain";
import { LABOUR_CARD_DAYS, labourDays, totals } from "../lib/hisaab";
import { rupees, SAMPLES, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import { startLive, type SaveArgs } from "../lib/live";
import type { ComplaintDetails } from "./ComplaintForm";
import type { LabourCardDetails } from "./LabourCardForm";
import { isoDay, parse, type WorkType } from "../lib/parse";
import { azureReady, canListen, hear, liveReady } from "../lib/speech";
import type { Draft } from "./Confirm";
import { Talk, type TalkView } from "./Talk";

interface Props {
  t: Strings;
  lang: Lang;
  mine: Entry[];
  site: string;
  workerName: string;
  spokenName: string;
  micAsk: boolean;
  onMicTaken: () => void;
  onHeard: (draft: Draft) => void;
  onLiveSave: (draft: Draft) => Promise<number>;
  onVoiceAvailable: (ok: boolean) => void;
  onMakePdf: () => Promise<void>;
  onComplaint: (details: ComplaintDetails) => Promise<void>;
  onLabourCard: (details: LabourCardDetails) => Promise<void>;
  onThekedarLink: () => Promise<string>;
}

const WORK_TYPES: WorkType[] = ["dhalai", "chinai", "plaster", "sariya", "shuttering", "khudai", "painting", "tile", "dhulai", "kaam"];
const EMPTY_VIEW: TalkView = { state: "connecting", lines: [], fields: { workType: null, hours: null, agreed: null, received: null }, pending: null, docs: [] };

const locate = () =>
  new Promise<GeolocationCoordinates | null>((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition((p) => resolve(p.coords), () => resolve(null), { timeout: 4000, maximumAge: 60000 });
  });

function amount(value: unknown, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) {
    throw new Error(`invalid value ${String(value)}`);
  }
  return value;
}

/** Live preview: what the worker has said so far, read by the same rule-based parser. */
function preview(lines: TalkView["lines"]): Partial<TalkView["fields"]> {
  const p = parse(lines.filter((l) => l.who === "worker").map((l) => l.text).join(", "));
  // Only a day's work report (hours or wage mentioned) fills the cards; a complaint like "पैसे नहीं दिए" shouldn't.
  if (p.hours === null && p.agreed === null) return {};
  const found = { workType: p.workType === "kaam" ? null : p.workType, hours: p.hours, agreed: p.agreed, received: p.received };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v !== null));
}

export function Home(props: Props) {
  const { t, lang, mine, site, workerName, spokenName, micAsk, onMicTaken, onHeard, onVoiceAvailable } = props;
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const [stop, setStop] = useState<(() => void) | null>(null);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [voiceOk, setVoiceOk] = useState(canListen);
  const [view, setView] = useState<TalkView | null>(null);
  const session = useRef<{ stop: () => void } | null>(null);
  const { pending } = totals(mine);
  const [today] = useState(() => isoDay(new Date()));
  const todays = mine.filter((e) => e.date === today);
  const labour = labourDays(mine);

  useEffect(() => {
    Promise.all([azureReady(), liveReady()]).then(([azure, liveOn]) => {
      setLive(liveOn);
      const ok = azure || liveOn || canListen;
      setVoiceOk(ok);
      onVoiceAvailable(ok);
    });
  }, [onVoiceAvailable]);

  useEffect(() => {
    if (!micAsk) return;
    onMicTaken();
    void toggle();
  }, [micAsk]); // eslint-disable-line react-hooks/exhaustive-deps

  // Peak-end: hold the sealed stamp briefly, then return home with the new total.
  useEffect(() => {
    if (view?.pending == null || view.state !== "closed") return;
    const timer = setTimeout(endTalk, 3500);
    return () => clearTimeout(timer);
  }, [view?.pending, view?.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const addLine = (who: "worker" | "gawah", text: string) =>
    setView((v) => {
      if (!v) return v;
      const lines = [...v.lines, { who, text }];
      return { ...v, lines, fields: who === "worker" && v.pending === null ? { ...v.fields, ...preview(lines) } : v.fields };
    });

  async function talk() {
    setError("");
    setView(EMPTY_VIEW);
    const where = locate();
    try {
      session.current = await startLive({ name: lang === "hi" ? spokenName : workerName, site, today, lang }, {
        onState: (state) => {
          setView((v) => (v ? { ...v, state } : v));
          if (state === "closed" || state === "error") session.current = null;
        },
        onUser: (text) => addLine("worker", text),
        onAgent: (text) => addLine("gawah", text),
        onTool: async (name, raw, { transcript, audioHash }) => {
          const p = latest.current;
          const addDoc = (doc: TalkView["docs"][number]) => setView((v) => v && { ...v, docs: [...v.docs, doc] });
          if (name === "get_hisaab") {
            const s = totals(p.mine);
            return { days: s.days, earned: s.earned, received: s.received, pending: s.pending, labour_days: labourDays(p.mine), labour_target: LABOUR_CARD_DAYS };
          }
          if (name === "make_pdf") {
            await p.onMakePdf();
            addDoc({ kind: "pdf" });
            return { downloaded: true };
          }
          if (name === "fill_complaint_form") {
            const mobile = String(raw.mobile ?? "").replace(/\D/g, "");
            if (mobile.length !== 10) throw new Error("mobile number must have 10 digits");
            await p.onComplaint({ mobile, homeDistrict: String(raw.home_district ?? ""), complaint: String(raw.complaint ?? "") });
            addDoc({ kind: "form" });
            return { form_downloaded: true };
          }
          if (name === "fill_labour_card") {
            const mobile = String(raw.mobile ?? "").replace(/\D/g, "");
            if (mobile.length !== 10) throw new Error("mobile number must have 10 digits");
            await p.onLabourCard({ age: String(raw.age ?? ""), mobile, homeDistrict: String(raw.home_district ?? "") });
            addDoc({ kind: "labour" });
            return { form_downloaded: true, days_recorded: labourDays(p.mine), days_needed: LABOUR_CARD_DAYS };
          }
          if (name === "ask_thekedar") {
            addDoc({ kind: "whatsapp", url: await p.onThekedarLink() });
            return { link_ready: true, tell_worker: "press the green WhatsApp button on screen" };
          }
          if (name === "show_helpline") {
            addDoc({ kind: "helpline" });
            return { button_shown: true };
          }
          if (name !== "save_entry") throw new Error(`unknown tool ${name}`);
          const args = raw as unknown as SaveArgs;
          const date = new Date();
          if (args.day === "yesterday") date.setDate(date.getDate() - 1);
          const workType = WORK_TYPES.includes(args.work_type as WorkType) ? (args.work_type as WorkType) : "kaam";
          const fields = { hours: amount(args.hours, 24), agreed: amount(args.agreed, 100000), received: amount(args.received, 100000) };
          const coords = await where;
          const pendingNow = await p.onLiveSave({
            date: isoDay(date), site: args.site?.trim() || site, workType, ...fields, transcript, audioHash,
            lat: coords?.latitude ?? null, lng: coords?.longitude ?? null,
          });
          navigator.vibrate?.(180);
          setView((v) => v && { ...v, pending: pendingNow, fields: { workType, ...fields } });
          return { saved: true, sealed: true, pending_total_rupees: pendingNow };
        },
      });
    } catch {
      setView(null);
      setError(t.notHeard);
    }
  }

  function endTalk() {
    session.current?.stop();
    session.current = null;
    setView(null);
  }

  async function toDraft(text: string, audio: Blob | null) {
    const p = parse(text);
    const [audioHash, coords] = await Promise.all([audio ? audio.arrayBuffer().then(sha256) : null, locate()]);
    onHeard({ ...p, site: p.site ?? site, transcript: text, audioHash, lat: coords?.latitude ?? null, lng: coords?.longitude ?? null });
  }

  async function toggle() {
    if (view) return;
    if (stop) return stop();
    if (live) return talk();
    setError("");
    try {
      const s = await hear(lang);
      setStop(() => s.stop);
      const { text, audio } = await s.done;
      if (text) await toDraft(text, audio);
      else setError(t.notHeard);
    } catch {
      setError(t.notHeard);
    } finally {
      setStop(null);
    }
  }

  return (
    <main className="grid gap-7">
      <section>
        <p className="font-semibold text-ink-soft">{t.pendingLabel}</p>
        <p className="font-display text-6xl leading-tight tabular-nums">{rupees(pending)}</p>
        <div className="mt-3">
          <div className="flex items-baseline justify-between text-sm font-semibold">
            <span>{t.labourGoal}</span>
            <span className="tabular-nums">{t.labour(labour, LABOUR_CARD_DAYS)}</span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-cement-deep">
            <div className="h-full rounded-full bg-stamp" style={{ width: `${Math.min(100, (labour / LABOUR_CARD_DAYS) * 100)}%` }} />
          </div>
        </div>
      </section>

      {stop ? (
        <section className="flex items-center justify-between gap-3 rounded-xl border-2 border-due bg-slip p-4">
          <span className="flex items-center gap-2 text-lg font-bold text-due"><Mic className="animate-pulse" /> {t.listening}</span>
          <button onClick={() => stop()} className="flex min-h-12 items-center gap-1.5 rounded-lg bg-due px-4 font-bold text-slip"><Square size={16} fill="currentColor" /> {t.stop}</button>
        </section>
      ) : todays.length ? (
        <section className="rounded-xl border-2 border-ok bg-slip p-4">
          <p className="flex items-center gap-2 text-lg font-bold text-ok"><CheckCircle2 /> {t.todayDone}</p>
          <p className="mt-1 text-ink-soft">
            {WORK_LABEL[todays.at(-1)!.workType][lang === "hi" ? 0 : 1]}, {todays.at(-1)!.hours} {t.hours}, {t.agreed} {rupees(todays.at(-1)!.agreed)}, {t.received} {rupees(todays.at(-1)!.received)}
          </p>
        </section>
      ) : (
        <section className="rounded-xl border-2 border-dashed border-ink-soft p-4">
          <p className="text-lg font-bold">{t.todayNot}</p>
          <p className="mt-1 flex items-center gap-1.5 text-ink-soft">{voiceOk ? <>{live ? t.liveHint : t.todayHint} <ArrowDown size={16} /></> : t.noVoice}</p>
          {error && <p className="mt-2 font-semibold text-due">{error}</p>}
        </section>
      )}

      {!voiceOk && (
        <section className="grid gap-2">
          <textarea value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.typeHere} rows={3}
            className="rounded-lg border-2 border-ink bg-slip p-3" />
          <button disabled={!typed.trim()} onClick={() => toDraft(typed, null)} className="min-h-12 rounded-lg bg-ink font-bold text-slip disabled:opacity-50">{t.use}</button>
          {SAMPLES.map((s) => (
            <button key={s} onClick={() => toDraft(s, null)} className="min-h-12 rounded-lg border-2 border-rule bg-slip p-2 text-left">{s}</button>
          ))}
        </section>
      )}

      {view && <Talk t={t} lang={lang} workerName={workerName} site={site} view={view} onEnd={endTalk} />}
    </main>
  );
}
