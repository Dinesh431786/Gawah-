// Azure MAI speech proxy. The key stays on the server; the browser only calls /api/*.
import { liveConfig } from "./live.js";

const PHRASES = [
  "ठेकेदार", "ढलाई", "चिनाई", "सरिया", "शटरिंग", "प्लास्टर", "खर्ची", "दिहाड़ी", "मजदूरी", "घंटे", "तय", "मिला",
  "बाकी", "साइट", "thekedar", "dhalai", "chinai", "kharchi", "dihadi", "ghante", "tay", "mila", "Green Mall",
];
const VOICES = { hi: "hi-IN-KunalNeural", en: "en-IN-Priya:MAI-Voice-2.1-Flash" };

/** One-shot speech (MAI-Transcribe + Azure voice). The resource's own endpoint works, so the Voice Live endpoint is enough. */
export function azureConfig(env) {
  const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = env;
  const endpoint = (env.AZURE_SPEECH_ENDPOINT || env.AZURE_VOICELIVE_ENDPOINT || (region ? `https://${region}.api.cognitive.microsoft.com` : "")).replace(/\/+$/, "");
  if (!key || !endpoint) return null;
  return {
    key,
    endpoint,
    tts: region && !env.AZURE_SPEECH_ENDPOINT && !env.AZURE_VOICELIVE_ENDPOINT
      ? `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`
      : `${endpoint}/tts/cognitiveservices/v1`,
    model: env.AZURE_STT_MODEL || "MAI-Transcribe-2",
    voices: { hi: env.AZURE_TTS_VOICE_HI || VOICES.hi, en: env.AZURE_TTS_VOICE_EN || VOICES.en },
  };
}

function readBody(req, limit) {
  // hosts like Vercel may hand over the body already read
  if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === "string") return Promise.resolve(Buffer.from(req.body));
  if (req.body && typeof req.body === "object") return Promise.resolve(Buffer.from(JSON.stringify(req.body)));
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("body too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function transcribe(cfg, wav) {
  const form = new FormData();
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "note.wav");
  form.append("definition", JSON.stringify({
    enhancedMode: { enabled: true, model: cfg.model },
    phraseList: { phrases: PHRASES },
  }));
  const res = await fetch(`${cfg.endpoint}/speechtotext/transcriptions:transcribe?api-version=2025-10-15`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": cfg.key },
    body: form,
  });
  if (!res.ok) throw new Error(`transcribe ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.combinedPhrases ?? []).map((p) => p.text).join(" ").trim();
}

const XML = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };

async function synthesize(cfg, text, lang) {
  const voice = cfg.voices[lang] ?? cfg.voices.hi;
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${voice.slice(0, 5)}">`
    + `<voice name="${voice}">${text.replace(/[<>&'"]/g, (c) => XML[c])}</voice></speak>`;
  const res = await fetch(cfg.tts, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": cfg.key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-160kbitrate-mono-mp3",
      "User-Agent": "gawah",
    },
    body: ssml,
  });
  if (!res.ok) throw new Error(`synthesize ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

/** websockets: false on hosts that cannot hold the /api/live connection (Vercel); the turn-by-turn agent still works. */
export function azureHandler(env, { websockets = true } = {}) {
  return async (req, res, next) => {
    const path = req.url.split("?")[0];
    if (!path.startsWith("/api/")) return next();
    const cfg = azureConfig(env);
    try {
      if (path === "/api/health") return send(res, 200, { azure: Boolean(cfg), live: websockets && Boolean(liveConfig(env)), agent: Boolean(liveConfig(env)) });
      if (!cfg) return send(res, 503, { error: "key not set" });
      if (path === "/api/stt" && req.method === "POST") {
        return send(res, 200, { text: await transcribe(cfg, await readBody(req, 10 * 1024 * 1024)) });
      }
      if (path === "/api/tts" && req.method === "POST") {
        const { text, lang } = JSON.parse((await readBody(req, 8 * 1024)).toString());
        return send(res, 200, await synthesize(cfg, String(text).slice(0, 500), lang), "audio/mpeg");
      }
      send(res, 404, { error: "not found" });
    } catch (err) {
      console.error("[gawah] speech:", err.message);
      send(res, 502, { error: "speech service failed" });
    }
  };
}
