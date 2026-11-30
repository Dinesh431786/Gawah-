import { ArrowDown, CheckCircle2, MessageCircle, Mic, Phone, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { sha256, type Entry } from "../lib/chain";
import { HELPLINE } from "../lib/helpline";
import { LABOUR_CARD_DAYS, labourDays, totals } from "../lib/hisaab";
import { rupees, SAMPLES, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import { detectIntent } from "../lib/intent";
import { startLive, type LiveState, type SaveArgs } from "../lib/live";
import type { ComplaintDetails } from "./ComplaintForm";
import type { LabourCardDetails } from "./LabourCardForm";
import { isoDay, parse, type WorkType } from "../lib/parse";
import { azureReady, canListen, hear, hush, liveReady, say } from "../lib/speech";
import type { Profile } from "../lib/store";
import type { Draft } from "./Confirm";
import { Talk, type TalkView } from "./Talk";

interface Props {
  t: Strings;
  lang: Lang;
  mine: Entry[];
  site: string;
  contractor: string;
  workerName: string;
  spokenName: string;
  /** Keeps what the worker says about themselves: name, usual site, thekedar. */
  onProfile: (said: Partial<Profile>) => void;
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
const EMPTY_VIEW: TalkView = { state: "connecting", lines: [], fields: null, pending: null, docs: [] };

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

const DIGIT_WORDS: Record<string, string> = {
  शून्य: "0", एक: "1", दो: "2", तीन: "3", चार: "4", पांच: "5", पाँच: "5", छह: "6", छः: "6", सात: "7", आठ: "8", नौ: "9",
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
/** The digits in a spoken sentence, whether written as digits or as words (नौ आठ … / nine eight …). */
const spokenDigits = (text: string) =>
  text.toLowerCase().split(/[\s,.:;!?।-]+/).map((w) => DIGIT_WORDS[w] ?? w.replace(/\D/g, "")).join("");

/** The day's record as the agent understood it, checked before it is shown or saved. */
function record(raw: Record<string, unknown>) {
  const args = raw as unknown as SaveArgs;
  const workType = WORK_TYPES.includes(args.work_type as WorkType) ? (args.work_type as WorkType) : "kaam";
  return { day: args.day, site: args.site, workType, hours: amount(args.hours, 24), agreed: amount(args.agreed, 100000), received: amount(args.received, 100000) };
}

export function Home(props: Props) {
  const { t, lang, mine, site, contractor, workerName, spokenName, micAsk, onMicTaken, onHeard, onVoiceAvailable } = props;
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const [stop, setStop] = useState<(() => void) | null>(null);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const starting = useRef(false);
  const [notice, setNotice] = useState<{ text: string; href?: string; label?: string; icon?: "call" | "whatsapp" } | null>(null);
  const [voiceOk, setVoiceOk] = useState(canListen);
  const [view, setView] = useState<TalkView | null>(null);
  const session = useRef<{ stop: () => void } | null>(null);
  // everything Gawah has said in this talk: a form may come several questions after the number was read back
  const gawahSaid = useRef<string[]>([]);
  // what the worker has told Gawah about themselves in this talk, ahead of the next render
  const told = useRef<Partial<Profile>>({});
  // a mobile number is only used after Gawah has read it back
  const readBack = (mobile: string) => gawahSaid.current.some((said) => spokenDigits(said).includes(mobile));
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

  const addWorkerLine = (text: string) => setView((v) => v && { ...v, lines: [...v.lines, { who: "worker", text }] });

  /** Runs a tool the agent called and returns what the agent should tell the worker. The screen shows only what the agent is doing. */
  async function runTool(name: string, raw: Record<string, unknown>, transcript: string, audioHash: string | null, where: Promise<GeolocationCoordinates | null>) {
    const p = latest.current;
    if (name === "show_record") {
      const { workType, hours, agreed, received } = record(raw);
      setView((v) => v && { ...v, fields: { workType, hours, agreed, received } });
      return { shown: true };
    }
    if (name === "save_profile") {
      const said = { name: String(raw.name ?? ""), site: String(raw.site ?? ""), contractor: String(raw.thekedar ?? "") };
      for (const [key, value] of Object.entries(said) as [keyof Profile, string][]) if (value.trim()) told.current[key] = value.trim();
      p.onProfile(said);
      return { saved: true };
    }
    // any other task replaces the half-told record on screen
    if (name !== "save_entry") setView((v) => v && { ...v, fields: null });
    const knownName = told.current.name || p.workerName;
    const addDoc = (doc: TalkView["docs"][number]) => setView((v) => v && { ...v, docs: [...v.docs, doc] });
    if (name === "get_hisaab") {
      const s = totals(p.mine);
      addDoc({ kind: "hisaab", pending: s.pending, days: s.days });
      return { days: s.days, earned: s.earned, received: s.received, pending: s.pending, labour_days: labourDays(p.mine), labour_target: LABOUR_CARD_DAYS };
    }
    if (name === "make_pdf") {
      if (!p.mine.length) throw new Error("no days are recorded yet, so the account PDF would be empty; say so and offer to record today's work");
      await p.onMakePdf();
      addDoc({ kind: "pdf" });
      return { downloaded: true };
    }
    if (name === "fill_complaint_form") {
      const mobile = String(raw.mobile ?? "").replace(/\D/g, "");
      const homeDistrict = String(raw.home_district ?? "").trim();
      const complaint = String(raw.complaint ?? "").trim();
      // the form must not be filled before the worker has given everything
      if (mobile.length !== 10) throw new Error("ask for the 10-digit mobile number and read it back first");
      if (!readBack(mobile)) throw new Error("read the mobile number back digit by digit and wait for the worker to say yes first");
      if (homeDistrict.length < 2) throw new Error("ask for the home district and state first");
      if (complaint.length < 5) throw new Error("ask what happened, in the worker's own words, first");
      if (!knownName) throw new Error("ask the worker's name and save it with save_profile first; the form needs it");
      await p.onComplaint({ mobile, homeDistrict, complaint });
      addDoc({ kind: "form" });
      return { form_downloaded: true };
    }
    if (name === "fill_labour_card") {
      const mobile = String(raw.mobile ?? "").replace(/\D/g, "");
      const age = String(raw.age ?? "").replace(/\D/g, "");
      const homeDistrict = String(raw.home_district ?? "").trim();
      if (!age) throw new Error("ask the worker's age first");
      if (Number(age) < 18 || Number(age) > 60) throw new Error("labour card registration is for construction workers aged 18 to 60; tell the worker kindly");
      if (mobile.length !== 10) throw new Error("ask for the 10-digit mobile number and read it back first");
      if (!readBack(mobile)) throw new Error("read the mobile number back digit by digit and wait for the worker to say yes first");
      if (homeDistrict.length < 2) throw new Error("ask for the home district and state first");
      if (!knownName) throw new Error("ask the worker's name and save it with save_profile first; the form needs it");
      await p.onLabourCard({ age, mobile, homeDistrict });
      addDoc({ kind: "labour" });
      const days = labourDays(p.mine);
      return { form_downloaded: true, days_recorded: days, days_required: LABOUR_CARD_DAYS, more_days_needed: Math.max(0, LABOUR_CARD_DAYS - days) };
    }
    if (name === "ask_thekedar") {
      addDoc({ kind: "whatsapp", url: await p.onThekedarLink() });
      return { link_ready: true, sent: false, tell_worker: "the account is ready but not sent yet; press the green WhatsApp button on screen to send it" };
    }
    if (name === "show_helpline") {
      addDoc({ kind: "helpline" });
      return { button_shown: true };
    }
    if (name !== "save_entry") throw new Error(`unknown tool ${name}`);
    const { day, site: saidSite, workType, ...fields } = record(raw);
    const workSite = saidSite?.trim() || told.current.site || p.site;
    if (!workSite) throw new Error("ask which site they worked at, then read the record back again");
    const date = new Date();
    if (day === "yesterday") date.setDate(date.getDate() - 1);
    // the read-back is the last thing Gawah said before the yes, give or take a short aside
    if (!gawahSaid.current.slice(-3).some((said) => said.includes(String(fields.agreed)))) {
      throw new Error("before saving, read back the work, site, hours, rupees agreed and rupees received in one sentence with digits, and wait for the worker to say yes");
    }
    const coords = await where;
    const pendingNow = await p.onLiveSave({
      date: isoDay(date), site: workSite, workType, ...fields, transcript, audioHash,
      lat: coords?.latitude ?? null, lng: coords?.longitude ?? null,
    });
    navigator.vibrate?.(180);
    // the first site a worker records becomes their usual site
    if (!p.site && !told.current.site) {
      told.current.site = workSite;
      p.onProfile({ site: workSite });
    }
    setView((v) => v && { ...v, pending: pendingNow, fields: { workType, ...fields } });
    return { saved: true, sealed: true, pending_total_rupees: pendingNow };
  }

  const agentName = lang === "hi" ? spokenName : workerName;
  const setState = (state: LiveState) => setView((v) => (v ? { ...v, state } : v));

  /** Voice-to-voice over one WebSocket (Docker / Node server). */
  async function talk() {
    gawahSaid.current = [];
    told.current = {};
    setError("");
    setView(EMPTY_VIEW);
    const where = locate();
    try {
      const s = totals(mine);
      const context = { name: agentName, site, contractor, today, lang, days: String(s.days), pending: String(s.pending) };
      session.current = await startLive(context, {
        onState: (state) => {
          setState(state);
          if (state === "closed" || state === "error") session.current = null;
        },
        onUser: addWorkerLine,
        onAgent: (text, final) => {
          if (final) gawahSaid.current.push(text);
          setView((v) => {
            if (!v) return v;
            const last = v.lines.at(-1);
            const line = { who: "gawah" as const, text, partial: !final };
            return { ...v, lines: last?.who === "gawah" && last.partial ? [...v.lines.slice(0, -1), line] : [...v.lines, line] };
          });
        },
        onTool: (name, raw, { transcript, audioHash }) => runTool(name, raw, transcript, audioHash, where),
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

  function reply(text: string, action?: { href: string; label: string; icon: "call" | "whatsapp" }) {
    setNotice({ text, ...action });
    void say(text, lang);
  }

  /** Without an AI agent (no keys): a day's work goes to the confirm screen, a request is handled directly. */
  async function toDraft(text: string, audio: Blob | null) {
    setNotice(null);
    const p = parse(text);
    const isWorkReport = p.hours !== null || p.agreed !== null;
    const intent = detectIntent(text, isWorkReport);
    const s = totals(mine);
    if (intent === "complaint") {
      await props.onComplaint({ mobile: "", homeDistrict: "", complaint: text });
      return reply(t.complaintKeyless, { href: HELPLINE.tel, label: t.callHelpline(HELPLINE.display), icon: "call" });
    }
    if (intent === "labour") {
      await props.onLabourCard({ age: "", mobile: "", homeDistrict: "" });
      return reply(t.labourReady);
    }
    if (intent === "pdf") {
      await props.onMakePdf();
      return reply(t.pdfReady);
    }
    if (intent === "thekedar") return reply(t.openWhatsapp, { href: await props.onThekedarLink(), label: t.openWhatsapp, icon: "whatsapp" });
    if (intent === "helpline") return reply(t.helplineSpeech, { href: HELPLINE.tel, label: t.callHelpline(HELPLINE.display), icon: "call" });
    if (intent === "balance") return reply(t.hisaabSpeech(s.days, s.earned, s.received, s.pending));
    if (!isWorkReport) return reply(t.notUnderstood);
    const [audioHash, coords] = await Promise.all([audio ? audio.arrayBuffer().then(sha256) : null, locate()]);
    onHeard({ ...p, site: p.site ?? site, transcript: text, audioHash, lat: coords?.latitude ?? null, lng: coords?.longitude ?? null });
  }

  async function toggle() {
    if (view || starting.current) return;
    if (stop) return stop();
    hush();
    // decided on every tap: a screen that has just opened must never fall back to the no-key parser while a key is set
    starting.current = true;
    const liveOn = await liveReady().finally(() => { starting.current = false; });
    if (liveOn) return talk();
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

      {notice && (
        <section className="grid gap-3 rounded-xl border-2 border-stamp bg-slip p-4" aria-live="polite">
          <p className="text-lg font-bold leading-snug">{notice.text}</p>
          {notice.href && (
            <a href={notice.href} target={notice.icon === "whatsapp" ? "_blank" : undefined} rel="noopener"
              className="flex min-h-14 items-center justify-center gap-2 rounded-lg bg-ok text-lg font-bold text-slip">
              {notice.icon === "whatsapp" ? <MessageCircle /> : <Phone />} {notice.label}
            </a>
          )}
        </section>
      )}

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

      {view && <Talk t={t} lang={lang} workerName={workerName || t.me} site={site} view={view} onEnd={endTalk} />}
    </main>
  );
}
