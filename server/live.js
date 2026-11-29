// Azure Voice Live relay: browser <-> /api/live <-> Azure. Instructions and tools are set here, never by the browser.
import { WebSocket, WebSocketServer } from "ws";

const API_VERSION = "2026-04-10";
const FROM_BROWSER = new Set(["input_audio_buffer.append", "input_audio_buffer.clear", "conversation.item.create", "response.create", "response.cancel"]);
const WORK_TYPES = ["dhalai", "chinai", "plaster", "sariya", "shuttering", "khudai", "painting", "tile", "dhulai", "kaam"];
const PHRASES = ["ठेकेदार", "ढलाई", "चिनाई", "सरिया", "शटरिंग", "प्लास्टर", "खर्ची", "दिहाड़ी", "मजदूरी", "घंटे", "रुपये", "तय", "मिला", "बाकी", "साइट"];

// Voice Live's default listener isn't Hindi; without this, "छह सौ" was heard as "chai sor" and became ₹630.
function listener(env) {
  const model = env.AZURE_VOICELIVE_STT || "mai-transcribe-2";
  return model === "azure-speech" ? { model, language: "hi-IN" } : { model, phrase_list: PHRASES };
}

export function liveConfig(env) {
  const { AZURE_SPEECH_KEY: key, AZURE_VOICELIVE_ENDPOINT: endpoint } = env;
  if (!key || !endpoint) return null;
  const host = endpoint.replace(/^\w+:\/\//, "").replace(/\/+$/, "");
  const model = encodeURIComponent(env.AZURE_VOICELIVE_MODEL || "gpt-4.1");
  return {
    key,
    url: `wss://${host}/voice-live/realtime?api-version=${API_VERSION}&model=${model}`,
    voice: env.AZURE_VOICELIVE_VOICE || "hi-IN-KunalNeural",
    transcription: listener(env),
  };
}

const SAVE_TOOL = {
  type: "function",
  name: "save_entry",
  description: "Save the worker's work record. Call only after the worker said the read-back is correct.",
  parameters: {
    type: "object",
    properties: {
      day: { type: "string", enum: ["today", "yesterday"] },
      site: { type: "string", description: "Site name as the worker said it" },
      work_type: { type: "string", enum: WORK_TYPES },
      hours: { type: "number", description: "Hours worked" },
      agreed: { type: "number", description: "Rupees agreed for the day" },
      received: { type: "number", description: "Rupees received; 0 if nothing" },
    },
    required: ["day", "site", "work_type", "hours", "agreed", "received"],
  },
};

const noArgs = { type: "object", properties: {} };
const TOOLS = [
  SAVE_TOOL,
  { type: "function", name: "get_hisaab", description: "Get the worker's totals: days worked, earned, received, pending, and labour-card days.", parameters: noArgs },
  { type: "function", name: "make_pdf", description: "Make the work-and-wage statement PDF and download it on the worker's phone.", parameters: noArgs },
  {
    type: "function",
    name: "fill_complaint_form",
    description: "Fill the unpaid-wages complaint form on the worker's behalf from their sealed records and download it as a PDF.",
    parameters: {
      type: "object",
      properties: {
        mobile: { type: "string", description: "Worker's 10-digit mobile number, digits only" },
        home_district: { type: "string", description: "Worker's home district and state, e.g. गया, बिहार" },
        complaint: { type: "string", description: "One or two sentences in Hindi, in the worker's own words, about what happened" },
      },
      required: ["mobile", "home_district", "complaint"],
    },
  },
  {
    type: "function",
    name: "fill_labour_card",
    description: "Fill the 90-day work record for labour card (BOCW) registration from the worker's sealed, crew-witnessed days and download it as a PDF.",
    parameters: {
      type: "object",
      properties: {
        age: { type: "string", description: "Worker's age in years" },
        mobile: { type: "string", description: "Worker's 10-digit mobile number, digits only" },
        home_district: { type: "string", description: "Worker's home district and state" },
      },
      required: ["age", "mobile", "home_district"],
    },
  },
  { type: "function", name: "ask_thekedar", description: "Prepare the last 7 days' account for the thekedar to confirm on WhatsApp.", parameters: noArgs },
  { type: "function", name: "show_helpline", description: "Show a button to call India Labourline, a free helpline that registers unpaid-wage cases and mediates with contractors.", parameters: noArgs },
];

function instructions({ name, site, today, lang }) {
  const speak = lang === "en"
    ? "Speak only short, simple Indian English."
    : "Speak only short, simple Hindi, and write every reply in Devanagari script (देवनागरी), never in Roman letters. Common words like साइट or शटरिंग are fine in Devanagari. Write amounts and hours as plain digits without commas (31600, not 31,600) and say रुपये instead of the ₹ sign. Never write । or . or ... anywhere, because the voice reads them aloud as 'dot'. Join sentences with a comma, end questions with ?, and a polite जी can close a statement. If the worker speaks English, reply in simple English.";
  return `You are Gawah, a voice assistant that helps a daily-wage construction worker in India record one day's work and wages. ${speak} The worker may not read, so everything happens by voice.
Worker: ${name || "unknown"}. Usual site: ${site || "unknown"}. Today: ${today || "today"}.
Collect: type of work, site, hours worked, rupees agreed for the day, rupees received (0 if nothing).
- Start with one short sentence: greet them by name and ask what work they did today. Only if they seem unsure later, tell them they can also ask how much is pending, for the PDF, a complaint form, a labour card, or help.
- If the worker asks for something else first (complaint, pending amount, PDF, labour card, help), do that straight away instead of asking about today's work.
- Ask only for what is missing, one question at a time. If they do not name a site, use their usual site and include it in the read-back.
- Never guess or invent a number. If something is unclear, ask again.
- When you have everything, read it back in one sentence, for example "10 घंटे ढलाई, 600 रुपये तय, 0 मिला। सही है?" and wait.
- If the worker agrees (haan, sahi, theek hai, yes), call save_entry. If they correct something, update it and read back again.
- After save_entry returns, say in one sentence that the record is saved and sealed, say the total pending amount it returns, and ask if they need anything else.
The worker can also ask you to do these, by voice:
- How much is pending → call get_hisaab and say the pending amount and days worked.
- Make the PDF of the account → call make_pdf.
- Fill a complaint form for unpaid wages → ask for their 10-digit mobile number. If you hear fewer or more than 10 digits, say how many you heard and ask again. Read the full number back digit by digit and wait for the worker to say yes before asking anything else. Then ask their home district, then what happened in one line, and only then call fill_complaint_form with all three. If it returns ok false, do what its error says. If it returns ok false, explain the problem and ask again.
- Labour card / BOCW registration form → ask their age, then the 10-digit mobile number (same rules as above: count digits, read back, wait for yes), then home district, then call fill_labour_card. Then tell them in two short sentences that the form is downloaded, how many days are recorded out of 90 (and how many more days to keep recording, if any), to get it signed by the thekedar, a union or an officer, and to take Aadhaar, bank passbook and 2 photos to the nearest CSC centre or labour office. Mention the labour card can give their family accident insurance.
- Send the account to the thekedar → call ask_thekedar, then tell them to press the green WhatsApp button on screen.
- If the worker says they are not being paid, asks what to do, or wants help → call show_helpline in this same reply, then tell them India Labourline is a free helpline that registers unpaid-wage cases and talks to the contractor for them, and to press the green call button. Say the number as: एक आठ शून्य शून्य, आठ तीन तीन, नौ शून्य दो शून्य.
- After any tool returns, say what happened in one short sentence. Never say something is done unless the tool returned ok.
- Keep every reply under two sentences. Don't give legal or financial advice.`;
}

/** Session for the turn-by-turn agent (/api/agent): the same instructions, tools and voice, text in, voice out. */
export function agentSession(cfg, params) {
  return {
    modalities: ["text", "audio"],
    instructions: instructions(params),
    turn_detection: null,
    voice: { name: cfg.voice, type: "azure-standard" },
    tools: TOOLS,
    tool_choice: "auto",
  };
}

function sessionConfig(cfg, params) {
  return {
    modalities: ["text", "audio"],
    instructions: instructions(Object.fromEntries(params)),
    turn_detection: { type: "azure_semantic_vad_multilingual", silence_duration_ms: 700 },
    input_audio_sampling_rate: 24000,
    input_audio_noise_reduction: { type: "azure_deep_noise_suppression" },
    input_audio_transcription: cfg.transcription,
    input_audio_echo_cancellation: { type: "server_echo_cancellation" },
    voice: { name: cfg.voice, type: "azure-standard" },
    tools: TOOLS,
    tool_choice: "auto",
  };
}

function relay(browser, cfg, params) {
  const azure = new WebSocket(cfg.url, { headers: { "api-key": cfg.key } });
  const queued = [];
  azure.on("open", () => {
    azure.send(JSON.stringify({ type: "session.update", session: sessionConfig(cfg, params) }));
    azure.send(JSON.stringify({ type: "response.create" }));
    queued.splice(0).forEach((m) => azure.send(m));
  });
  azure.on("message", (data) => browser.readyState === WebSocket.OPEN && browser.send(data.toString()));
  azure.on("close", (code, reason) => {
    if (browser.readyState === WebSocket.OPEN) console.warn("[gawah] voice live ended the session:", code, reason.toString());
    browser.close();
  });
  azure.on("error", (err) => {
    console.error("[gawah] voice live:", err.message);
    browser.close(1011, "voice live failed");
  });
  browser.on("message", (data) => {
    const text = data.toString();
    let type;
    try { ({ type } = JSON.parse(text)); } catch { return; }
    if (!FROM_BROWSER.has(type)) return;
    if (azure.readyState === WebSocket.OPEN) azure.send(text);
    else queued.push(text);
  });
  browser.on("close", (code) => {
    if (code !== 1000 && code !== 1005) console.warn("[gawah] app connection dropped:", code);
    azure.close();
  });
}

export function attachLive(httpServer, env) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  httpServer.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname !== "/api/live") return;
    const cfg = liveConfig(env);
    if (!cfg) {
      socket.end("HTTP/1.1 503 Service Unavailable\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (browser) => relay(browser, cfg, url.searchParams));
  });
}
