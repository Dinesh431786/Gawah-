import { Menu as MenuIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BottomBar } from "./components/BottomBar";
import { Confirm, type Draft } from "./components/Confirm";
import { Consent } from "./components/Consent";
import { Contractor } from "./components/Contractor";
import { Hisaab } from "./components/Hisaab";
import { Home } from "./components/Home";
import { Logo } from "./components/Logo";
import { Menu } from "./components/Menu";
import { SpeakButton } from "./components/SpeakButton";
import { Policy } from "./components/Policy";
import { ComplaintForm, type ComplaintDetails } from "./components/ComplaintForm";
import { LabourCardForm, type LabourCardDetails } from "./components/LabourCardForm";
import { Statement } from "./components/Statement";
import { verifyChain, type Entry } from "./lib/chain";
import { demoEntries } from "./lib/demo";
import { pdfName } from "./lib/format";
import { renderToPdf } from "./lib/docs";
import { LABOUR_CARD_DAYS, labourDays, totals, type Vouchable } from "./lib/hisaab";
import { isoDay } from "./lib/parse";
import { STRINGS, type Lang } from "./lib/i18n";
import { append, appendMany, crewOf, loadDevice, loadEntries, loadProfile, loadWorker, resetAll, saveEntries, saveProfile, saveWorker, type Profile } from "./lib/store";
import { say } from "./lib/speech";
import { anchorPending, forgetMe, listRequests, loadReceipts, restore, siteEntries, thekedarLink, type Receipt, type WageRequest } from "./lib/sync";

type Screen = "home" | "hisaab" | "policy";

const CONSENT = "gawah.consent.v1";
const hasConsent = () => { try { return localStorage.getItem(CONSENT) !== null; } catch { return false; } };
const giveConsent = () => { try { localStorage.setItem(CONSENT, new Date().toISOString()); } catch { /* private mode: ask again next time */ } };

const contractorId = () => location.hash.match(/^#\/c\/([0-9a-f-]{36})$/)?.[1] ?? null;

export default function App() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [remote, setRemote] = useState<Vouchable[]>([]);
  const [receipts, setReceipts] = useState<Record<string, Receipt>>({});
  const [requests, setRequests] = useState<WageRequest[]>([]);
  const [device, setDevice] = useState("");
  const [profile, setProfile] = useState<Profile>({ name: "", site: "", contractor: "" });
  const [workerId, setWorkerId] = useState("");
  const [lang, setLang] = useState<Lang>("hi");
  const [screen, setScreen] = useState<Screen>("home");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [micAsk, setMicAsk] = useState(false);
  const [voiceOk, setVoiceOk] = useState(true);
  const [requestId] = useState(contractorId);
  const [consented, setConsented] = useState(hasConsent);
  const t = STRINGS[lang];
  const crew = useMemo(() => crewOf(device, profile), [device, profile]);
  const worker = crew.find((w) => w.id === workerId) ?? crew[0];
  const mine = useMemo(() => entries.filter((e) => e.worker === worker.id), [entries, worker.id]);
  // Crew entries from other phones (via the server) count for vouching too.
  const all = useMemo(() => {
    const ids = new Set(entries.map((e) => e.id));
    return [...entries, ...remote.filter((e) => !ids.has(e.id))] as Vouchable[];
  }, [entries, remote]);

  const latest = useRef(entries);
  useEffect(() => { latest.current = entries; }, [entries]);
  // what the worker told Gawah mid-talk, before React re-renders: a form may be filled in the same turn
  const profileNow = useRef(profile);

  const sync = useCallback(async (list: Entry[], site: string) => {
    setReceipts(await anchorPending(list, await loadReceipts()));
    setRemote(await siteEntries(site));
  }, []);

  useEffect(() => {
    if (requestId) return;
    Promise.all([loadEntries(), loadWorker(), loadDevice(), loadProfile()]).then(([list, id, dev, me]) => {
      const current = crewOf(dev, me).find((w) => w.id === id) ?? crewOf(dev, me)[0];
      profileNow.current = me;
      setEntries(list);
      setDevice(dev);
      setProfile(me);
      setWorkerId(current.id);
      void sync(list, current.site);
    });
  }, [requestId, sync]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { if (!requestId && workerId) void listRequests(workerId).then(setRequests); }, [workerId, requestId]);

  // Jakob's law: the phone's back button closes the menu or returns to the previous screen instead of leaving the app.
  useEffect(() => {
    history.replaceState({ screen: "home" }, "");
    const onPop = (e: PopStateEvent) => {
      const state = (e.state ?? {}) as { screen?: Screen; menu?: boolean };
      setMenuOpen(Boolean(state.menu));
      setScreen(state.screen ?? "home");
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  if (requestId) return <Contractor id={requestId} t={t} lang={lang} onLang={setLang} />;

  const update = (next: Entry[]) => {
    latest.current = next;
    setEntries(next);
    void sync(next, worker.site);
  };

  const switchWorker = (id: string) => { setWorkerId(id); void saveWorker(id); };

  const storeProfile = (next: Profile) => {
    profileNow.current = next;
    setProfile(next);
    void saveProfile(next);
  };
  /** Keeps what the worker said about themselves; blank answers never erase what is known. */
  const updateProfile = (said: Partial<Profile>) => {
    const next = { ...profileNow.current };
    for (const key of ["name", "site", "contractor"] as const) {
      const value = said[key]?.trim();
      if (value) next[key] = value.slice(0, 60);
    }
    storeProfile(next);
  };
  /** The current worker with everything they have said so far. */
  const current = () => crewOf(device, profileNow.current).find((w) => w.id === worker.id) ?? worker;

  const save = async (d: Draft) => {
    const id = crypto.randomUUID();
    const next = await append(latest.current, { ...d, id, worker: worker.id, createdAt: new Date().toISOString() });
    update(next);
    setFreshId(id);
    setDraft(null);
    return totals(next.filter((e) => e.worker === worker.id)).pending;
  };

  const makePdf = async () => {
    const { ok } = await verifyChain(latest.current);
    const w = current();
    await renderToPdf(<Statement t={t} lang={lang} worker={w} mine={mine} all={all} receipts={receipts} chainOk={ok} />, pdfName("Hisaab", w));
  };

  const makeComplaint = async (details: ComplaintDetails) => {
    const [{ ok }, requests] = await Promise.all([verifyChain(latest.current), listRequests(worker.id)]);
    const w = current();
    await renderToPdf(
      <ComplaintForm lang={lang} worker={w} crew={crew} mine={mine} all={all} requests={requests} details={details} chainOk={ok} today={new Date()} />,
      pdfName("Shikayat", w),
    );
  };

  const makeLabourCard = async (details: LabourCardDetails = { age: "", mobile: "", homeDistrict: "" }) => {
    const w = current();
    await renderToPdf(<LabourCardForm lang={lang} worker={w} crew={crew} mine={mine} all={all} details={details} today={new Date()} />, pdfName("LabourCard", w));
  };

  const restoreMine = async () => {
    const backup = await restore(worker.id);
    await saveEntries(backup);
    update(backup);
  };

  const forgetMine = async () => {
    await forgetMe(worker.id);
    if (worker.id === crew[0].id) storeProfile({ name: "", site: "", contractor: "" });
    const rest = latest.current.filter((e) => e.worker !== worker.id);
    await saveEntries(rest);
    update(rest);
  };

  const go = (next: Screen) => {
    if (next === screen) return;
    history.pushState({ screen: next }, "");
    setScreen(next);
  };
  const back = () => history.back();
  const openMenu = () => {
    history.pushState({ screen, menu: true }, "");
    setMenuOpen(true);
  };
  const openPolicy = () => {
    if (menuOpen) {
      history.replaceState({ screen: "policy" }, "");
      setMenuOpen(false);
      setScreen("policy");
    } else go("policy");
  };

  const mic = () => { go("home"); setMicAsk(true); };
  const bar = <BottomBar t={t} screen={screen === "hisaab" ? "hisaab" : "home"} onNav={go} micDisabled={!voiceOk} onMic={mic} />;
  const sum = totals(mine);
  const screenSpeech = screen === "hisaab"
    ? t.hisaabSpeech(sum.days, sum.earned, sum.received, sum.pending)
    : t.homeSpeech(sum.pending, labourDays(mine), LABOUR_CARD_DAYS, mine.some((e) => e.date === isoDay(new Date())));

  if (screen === "policy") return <><Policy t={t} lang={lang} onBack={back} />{bar}</>;

  if (!consented) {
    return <Consent t={t} lang={lang} onLang={setLang} onPolicy={openPolicy} onAgree={() => { giveConsent(); setConsented(true); void say(t.welcomeSpeech, lang); }} />;
  }

  return (
    <div className="mx-auto max-w-md px-4 pb-36 pt-3">
      <header className="mb-6 flex items-center justify-between gap-2">
        <Logo tagline={t.tagline} />
        <div className="flex items-center gap-2">
          <SpeakButton t={t} lang={lang} text={screenSpeech} compact />
          <button onClick={openMenu} className="flex min-h-12 items-center gap-2 rounded-full border-2 border-ink bg-slip px-4 font-bold">
            <MenuIcon size={20} /> {t.menu}
          </button>
        </div>
      </header>

      {screen === "home" ? (
        <Home t={t} lang={lang} mine={mine} site={worker.site} contractor={worker.contractor}
          workerName={worker.name} spokenName={worker.hiName} onProfile={updateProfile} micAsk={micAsk} onMicTaken={() => setMicAsk(false)} onHeard={setDraft} onLiveSave={save}
          onVoiceAvailable={setVoiceOk}
          onMakePdf={makePdf} onComplaint={makeComplaint} onLabourCard={makeLabourCard} onThekedarLink={() => thekedarLink(current(), mine)} />
      ) : (
        <Hisaab t={t} lang={lang} worker={worker} crew={crew} mine={mine} all={all} local={entries} receipts={receipts} freshId={freshId}
          requests={requests} onRequestsChanged={async () => setRequests(await listRequests(worker.id))}
          onLabourCard={() => makeLabourCard()}
          onPdf={makePdf} onRestore={restoreMine} />
      )}

      {bar}

      {menuOpen && (
        <Menu t={t} lang={lang} crew={crew} workerId={worker.id} onLang={setLang} onWorker={switchWorker} onClose={back}
          onDemo={async () => update(await appendMany(demoEntries(crew.slice(1))))}
          onReset={async () => { await resetAll(); storeProfile({ name: "", site: "", contractor: "" }); update([]); switchWorker(crew[0].id); }}
          onPolicy={openPolicy} onForget={forgetMine} />
      )}
      {draft && <Confirm t={t} lang={lang} draft={draft} onSave={save} onRetry={() => setDraft(null)} />}
    </div>
  );
}
