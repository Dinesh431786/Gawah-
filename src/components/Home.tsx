import { ArrowDown, CheckCircle2, MessageCircle, Mic, Phone, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { agentTurn, playReply, SHOW_ONLY, type AgentItem } from "../lib/agent";
import { sha256, type Entry } from "../lib/chain";
import { HELPLINE } from "../lib/helpline";
import { LABOUR_CARD_DAYS, labourDays, totals } from "../lib/hisaab";
import { rupees, SAMPLES, WORK_LABEL, type Lang, type Strings } from "../lib/i18n";
import { detectIntent } from "../lib/intent";
import { startLive, type LiveState, type SaveArgs } from "../lib/live";
import type { ComplaintDetails } from "./ComplaintForm";
import type { LabourCardDetails } from "./LabourCardForm";
import { isoDay, parse, type WorkType } from "../lib/parse";
import { agentReady, azureReady, canListen, hear, hush, liveReady, say } from "../lib/speech";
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
  const { t, lang, mine, site, workerName, spokenName, micAsk, onMicTaken, onHeard, onVoiceAvailable } = props;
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
  const recentSaid = useRef<string[]>([]);
  const remember = (text: string) => { recentSaid.current = [...recentSaid.current.slice(-2), text]; };
  // a mobile number is only used after Gawah has read it back
  const readBack = (mobile: string) => recentSaid.current.some((said) => spokenDigits(said).includes(mobile));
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

  const addLine = (who: "worker" | "gawah", text: string) => {
    if (who === "gawah") remember(text);
    setView((v) => v && { ...v, lines: [...v.lines, { who, text }] });
  };

  /** Runs a tool the agent called and returns what the agent should tell the worker. The screen shows only what the agent is doing. */
  async function runTool(name: string, raw: Record<string, unknown>, transcript: string, audioHash: string | null, where: Promise<GeolocationCoordinates | null>) {
    const p = latest.current;
    if (name === "show_record") {
      const { workType, hours, agreed, received } = record(raw);
      setView((v) => v && { ...v, fields: { workType, hours, agreed, received } });
      return { shown: true };
    }
    // any other task replaces the half-told record on screen
    if (name !== "save_entry") setView((v) => v && { ...v, fields: null });
    const addDoc = (doc: TalkView["docs"][number]) => setView((v) => v && { ...v, docs: [...v.docs, doc] });
    if (name === "get_hisaab") {
      const s = totals(p.mine);
      addDoc({ kind: "hisaab", pending: s.pending, days: s.days });
      return { days: s.days, earned: s.earned, received: s.received, pending: s.pending, labour_days: labourDays(p.mine), labour_target: LABOUR_CARD_DAYS };
    }
    if (name === "make_pdf") {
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
    const date = new Date();
    if (day === "yesterday") date.setDate(date.getDate() - 1);
    if (!recentSaid.current.some((said) => said.includes(String(fields.agreed)))) {
      throw new Error("before saving, read back the work, site, hours, rupees agreed and rupees received in one sentence with digits, and wait for the worker to say yes");
    }
    const coords = await where;
    const pendingNow = await p.onLiveSave({
      date: isoDay(date), site: saidSite?.trim() || site, workType, ...fields, transcript, audioHash,
      lat: coords?.latitude ?? null, lng: coords?.longitude ?? null,
    });
    navigator.vibrate?.(180);
    setView((v) => v && { ...v, pending: pendingNow, fields: { workType, ...fields } });
    return { saved: true, sealed: true, pending_total_rupees: pendingNow };
  }

  const agentName = lang === "hi" ? spokenName : workerName;
  const setState = (state: LiveState) => setView((v) => (v ? { ...v, state } : v));

  /** Voice-to-voice over one WebSocket (Docker / Node server). */
  async function talk() {
    recentSaid.current = [];
    setError("");
    setView(EMPTY_VIEW);
    const where = locate();
    try {
      session.current = await startLive({ name: agentName, site, today, lang }, {
        onState: (state) => {
          setState(state);
          if (state === "closed" || state === "error") session.current = null;
        },
        onUser: (text) => addLine("worker", text),
        onAgent: (text, final) => {
          if (final) remember(text);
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

  /** The same agent turn by turn over HTTP (hosts without WebSockets): the browser listens, Gawah replies in its own voice. */
  async function turnTalk() {
    recentSaid.current = [];
    setError("");
    setView({ ...EMPTY_VIEW, state: "thinking" });
    const where = locate();
    const items: AgentItem[] = [];
    const heard: string[] = [];
    let audioHash: string | null = null;
    let stopped = false;
    let current: { stop: () => void } | null = null;
    session.current = { stop: () => { stopped = true; current?.stop(); } };

    const respond = async () => {
      // a reply may call tools; their results go back to the agent until it simply speaks
      for (let round = 0; round < 4 && !stopped; round++) {
        setState("thinking");
        const r = await agentTurn(items, { name: agentName, site, today, lang });
        if (stopped) return;
        if (r.text) {
          items.push({ type: "message", role: "assistant", text: r.text });
          addLine("gawah", r.text);
        }
        if (r.audio) {
          setState("speaking");
          const playing = playReply(r.audio);
          current = playing;
          await playing.done;
          current = null;
        }
        if (!r.calls.length) return;
        let shownOnly = Boolean(r.text);
        for (const c of r.calls) {
          let output: Record<string, unknown>;
          try {
            output = { ok: true, ...(await runTool(c.name, JSON.parse(c.arguments || "{}"), heard.join(" "), audioHash, where)) };
          } catch (err) {
            output = { ok: false, error: (err as Error).message };
          }
          if (!SHOW_ONLY.has(c.name) || !output.ok) shownOnly = false;
          items.push({ type: "function_call", call_id: c.call_id, name: c.name, arguments: c.arguments });
          items.push({ type: "function_call_output", call_id: c.call_id, output: JSON.stringify(output) });
        }
        if (shownOnly) return;
      }
    };

    try {
      await respond();
      let silent = 0;
      while (!stopped && silent < 2) {
        setState("listening");
        const listening = await hear(lang);
        current = listening;
        const { text, audio } = await listening.done;
        current = null;
        if (stopped) break;
        if (!text) {
          silent++;
          continue;
        }
        silent = 0;
        if (audio) audioHash = await sha256(await audio.arrayBuffer());
        heard.push(text);
        addLine("worker", text);
        items.push({ type: "message", role: "user", text });
        await respond();
      }
      if (!stopped) {
        // nothing heard twice: say so and go back home
        session.current = null;
        setView(null);
        setError(t.notHeard);
        void say(t.notHeard, lang);
      }
    } catch (err) {
      console.warn("Gawah: talk ended", err);
      if (!stopped) {
        setView(null);
        setError(t.notHeard);
      }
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
    const [azure, liveOn, agentOn] = await Promise.all([azureReady(), liveReady(), agentReady()]).finally(() => { starting.current = false; });
    if (liveOn) return talk();
    if (agentOn && (azure || canListen)) return turnTalk();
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

      {view && <Talk t={t} lang={lang} workerName={workerName} site={site} view={view} onEnd={endTalk} />}
    </main>
  );
}
