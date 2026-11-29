// Turn-by-turn Gawah agent over plain HTTP, for hosts without WebSockets (Vercel).
// The browser sends the conversation so far; one Voice Live turn replies with text, voice and tool calls.
import { WebSocket } from "ws";
import { agentSession, liveConfig } from "./live.js";

const MAX_ITEMS = 60;
const PER_MINUTE = 30;
const recent = new Map();

/** A few turns a minute per caller is plenty for a person; more is someone hammering the public link. */
function tooMany(req) {
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket?.remoteAddress ?? "").split(",")[0].trim();
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60000);
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) recent.clear();
  return hits.length > PER_MINUTE;
}
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

function isItem(i) {
  if (!i || typeof i !== "object") return false;
  if (i.type === "message") return (i.role === "user" || i.role === "assistant") && typeof i.text === "string" && i.text.length <= 2000;
  if (i.type === "function_call") return typeof i.call_id === "string" && typeof i.name === "string" && typeof i.arguments === "string" && i.arguments.length <= 4000;
  if (i.type === "function_call_output") return typeof i.call_id === "string" && typeof i.output === "string" && i.output.length <= 4000;
  return false;
}

function toRealtime(i) {
  if (i.type === "message") return { type: "message", role: i.role, content: [{ type: i.role === "user" ? "input_text" : "text", text: i.text }] };
  if (i.type === "function_call") return { type: "function_call", call_id: i.call_id, name: i.name, arguments: i.arguments };
  return { type: "function_call_output", call_id: i.call_id, output: i.output };
}

export function agentTurn(cfg, params, items) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(cfg.url, { headers: { "api-key": cfg.key } });
    const audio = [];
    const texts = [];
    const calls = [];
    const fail = (err) => { clearTimeout(timer); ws.terminate(); reject(err); };
    const timer = setTimeout(() => fail(new Error("voice service timed out")), 45000);
    ws.on("open", () => ws.send(JSON.stringify({ type: "session.update", session: agentSession(cfg, params) })));
    ws.on("message", (data) => {
      const m = JSON.parse(data.toString());
      // items sent before the session is ready are dropped, so wait for it
      if (m.type === "session.updated") {
        for (const item of items) ws.send(JSON.stringify({ type: "conversation.item.create", item: toRealtime(item) }));
        ws.send(JSON.stringify({ type: "response.create" }));
      } else if (m.type === "response.audio.delta") audio.push(Buffer.from(m.delta, "base64"));
      else if (m.type === "response.audio_transcript.done" && m.transcript) texts.push(m.transcript);
      else if (m.type === "response.text.done" && m.text) texts.push(m.text);
      else if (m.type === "response.function_call_arguments.done") calls.push({ call_id: m.call_id, name: m.name, arguments: m.arguments });
      else if (m.type === "error") fail(new Error(m.error?.message || "voice service error"));
      else if (m.type === "response.done") {
        clearTimeout(timer);
        ws.close();
        resolve({ text: texts.join(" ").trim(), audio: Buffer.concat(audio).toString("base64"), calls });
      }
    });
    ws.on("error", fail);
  });
}

function readJson(req) {
  if (req.body !== undefined) return Promise.resolve(typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body ?? {});
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > 256 * 1024) { reject(new Error("too large")); req.destroy(); } else chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { reject(new Error("bad json")); }
    });
    req.on("error", reject);
  });
}

const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
};

export function agentHandler(env) {
  return async (req, res, next) => {
    if (req.url.split("?")[0] !== "/api/agent" || req.method !== "POST") return next();
    const cfg = liveConfig(env);
    if (!cfg) return send(res, 503, { error: "key not set" });
    if (tooMany(req)) return send(res, 429, { error: "too many requests" });
    let body;
    try { body = await readJson(req); } catch { return send(res, 400, { error: "bad request" }); }
    const items = Array.isArray(body.items) ? body.items.slice(-MAX_ITEMS) : null;
    if (!items || !items.every(isItem)) return send(res, 400, { error: "bad items" });
    const p = body.params ?? {};
    const params = { name: str(p.name, 60), site: str(p.site, 120), today: str(p.today, 10), lang: p.lang === "en" ? "en" : "hi" };
    try {
      send(res, 200, await agentTurn(cfg, params, items));
    } catch (err) {
      console.error("[gawah] agent:", err.message);
      send(res, 502, { error: "voice service failed" });
    }
  };
}
