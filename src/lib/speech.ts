import type { Lang } from "./i18n";
import { recordWav } from "./wav";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};
type RecognitionCtor = new () => Recognition;

const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
const BrowserRecognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
export const canListen = Boolean(BrowserRecognition);

let health: Promise<{ azure: boolean; live: boolean; agent: boolean }> | null = null;
// a failed check is not kept, so one network blip never sends every later tap past the agent
const status = () =>
  (health ??= fetch("api/health")
    .then((r): Promise<{ azure?: boolean; live?: boolean; agent?: boolean }> => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d) => ({ azure: Boolean(d.azure), live: Boolean(d.live), agent: Boolean(d.agent) }))
    .catch(() => { health = null; return { azure: false, live: false, agent: false }; }));

let azure: Promise<boolean> | null = null;
/** True when the server has an Azure key (MAI-Transcribe + Azure voice); otherwise the browser's speech is used. */
export const azureReady = () => azure ?? status().then((s) => s.azure);
/** True when Azure Voice Live is configured for voice-to-voice conversation. */
export const liveReady = () => status().then((s) => s.live);
/** True when the turn-by-turn agent (/api/agent) is available, e.g. on hosts without WebSockets. */
export const agentReady = () => status().then((s) => s.agent);

function azureFailed(err: unknown) {
  console.warn("Gawah: Azure speech failed, using browser speech from now on.", err);
  azure = Promise.resolve(false);
}

export interface Heard {
  text: string;
  audio: Blob | null;
}

export interface Session {
  done: Promise<Heard>;
  stop: () => void;
}

function browserListen(lang: Lang): { done: Promise<string>; stop: () => void } {
  const rec = new BrowserRecognition!();
  rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
  rec.interimResults = false;
  rec.continuous = false;
  let text = "";
  const done = new Promise<string>((resolve, reject) => {
    rec.onresult = (e) => { text = Array.from(e.results).map((r) => r[0].transcript).join(" "); };
    rec.onerror = (e) => (e.error === "no-speech" ? resolve("") : reject(new Error(e.error)));
    rec.onend = () => resolve(text.trim());
  });
  rec.start();
  return { done, stop: () => rec.stop() };
}

async function recordClip(): Promise<{ stop: () => Promise<Blob | null> } | null> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.start();
    return {
      stop: () => new Promise((resolve) => {
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(chunks.length ? new Blob(chunks, { type: rec.mimeType }) : null);
        };
        rec.stop();
      }),
    };
  } catch (err) {
    console.info("Gawah: audio clip not recorded, saving transcript only.", err);
    return null;
  }
}

/** Listens once. Uses MAI-Transcribe when available, else the browser's SpeechRecognition. */
export async function hear(lang: Lang, { maxMs = 20000, keepAudio = true } = {}): Promise<Session> {
  if (await azureReady()) {
    const rec = await recordWav(maxMs);
    const done = rec.done.then(async (wav): Promise<Heard> => {
      if (!wav) return { text: "", audio: null };
      const res = await fetch("api/stt", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav });
      if (!res.ok) {
        azureFailed(res.status);
        throw new Error("speech service failed");
      }
      return { text: ((await res.json()) as { text: string }).text, audio: keepAudio ? wav : null };
    });
    return { done, stop: rec.stop };
  }
  if (!canListen) throw new Error("no-voice");
  const clip = keepAudio ? await recordClip() : null;
  const session = browserListen(lang);
  const done = session.done.then(
    async (text) => ({ text, audio: (await clip?.stop()) ?? null }),
    async (err) => { await clip?.stop(); throw err; },
  );
  return { done, stop: session.stop };
}

let reading = 0;
let playing: HTMLAudioElement | null = null;
/** Stops whatever the app is reading aloud, including a reading still being fetched, so it never talks over the worker. */
export function hush() {
  reading++;
  playing?.pause();
  playing = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

function browserSay(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "hi" ? "hi-IN" : "en-IN";
    u.voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith(lang)) ?? null;
    u.onend = u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

/** Speaks text. Uses the Azure Hindi voice when available, else the browser voice. */
export async function say(text: string, lang: Lang): Promise<void> {
  hush();
  const mine = reading;
  if (await azureReady()) {
    try {
      const res = await fetch("api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      if (mine !== reading) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      playing = audio;
      await new Promise<void>((resolve) => {
        audio.onended = audio.onerror = audio.onpause = () => resolve();
        audio.play().catch(() => resolve());
      });
      URL.revokeObjectURL(url);
      return;
    } catch (err) {
      azureFailed(err);
    }
  }
  if (mine !== reading) return;
  return browserSay(text, lang);
}

const YES = /\b(haan|ha|haa|han|sahi|theek|thik|yes|ok|okay)\b|(^|\s)(हाँ|हां|हा|सही|ठीक|हाँजी)/;
const NO = /\b(nahi|nahin|na|galat|no|nope)\b|(^|\s)(नहीं|नही|ना|गलत|ग़लत)/;

export function yesNo(text: string): "yes" | "no" | null {
  const t = text.toLowerCase().trim();
  if (NO.test(t)) return "no";
  if (YES.test(t)) return "yes";
  return null;
}
