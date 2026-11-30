import { SHOW_ONLY } from "./agent";
import { sha256 } from "./chain";
import type { Lang } from "./i18n";

const RATE = 24000;
// Start a reply slightly late so small network delays don't chop words.
const PREBUFFER = 0.25;

export type LiveState = "connecting" | "thinking" | "listening" | "speaking" | "closed" | "error";

export interface SaveArgs {
  day: "today" | "yesterday";
  site: string;
  work_type: string;
  hours: number;
  agreed: number;
  received: number;
}

interface Callbacks {
  onState: (state: LiveState) => void;
  onUser: (text: string) => void;
  /** Gawah's words as they stream in (final false), then the finished line (final true). */
  onAgent: (text: string, final: boolean) => void;
  /** Runs a tool the agent called (save_entry, make_pdf, ...) and returns what the agent should tell the worker. */
  onTool: (name: string, args: Record<string, unknown>, context: { transcript: string; audioHash: string }) => Promise<Record<string, unknown>>;
}

const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Voice-to-voice session with Azure Voice Live through the app's /api/live relay. */
export async function startLive(params: { name: string; site: string; today: string; lang: Lang }, cb: Callbacks) {
  const url = new URL(`api/live?${new URLSearchParams(params)}`, location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const ctx = new AudioContext({ sampleRate: RATE });
  const ws = new WebSocket(url);
  const captured: Int16Array[] = [];
  const userLines: string[] = [];
  const playing = new Set<AudioBufferSourceNode>();
  let playAt = 0;
  let partial = "";
  let closed = false;
  // Azure allows one response at a time; a reply requested mid-response waits for response.done.
  let responding = false;
  let replyQueued = false;
  let spoke = false;
  const requestReply = () => {
    if (responding) replyQueued = true;
    else send({ type: "response.create" });
  };

  const send = (msg: object) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

  const source = ctx.createMediaStreamSource(stream);
  const mic = ctx.createScriptProcessor(2048, 1, 1);
  mic.onaudioprocess = (e) => {
    const input = e.inputBuffer.getChannelData(0);
    const pcm = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) pcm[i] = Math.max(-1, Math.min(1, input[i])) * 0x7fff;
    captured.push(pcm);
    send({ type: "input_audio_buffer.append", audio: toBase64(new Uint8Array(pcm.buffer)) });
  };
  source.connect(mic);
  mic.connect(ctx.destination);

  function stopPlayback() {
    playing.forEach((node) => node.stop());
    playing.clear();
    playAt = 0;
  }

  function play(b64: string) {
    const bytes = fromBase64(b64);
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 1);
    const buffer = ctx.createBuffer(1, pcm.length, RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000;
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    if (playAt < ctx.currentTime) playAt = ctx.currentTime + PREBUFFER;
    node.start(playAt);
    playAt += buffer.duration;
    playing.add(node);
    node.onended = () => {
      playing.delete(node);
      if (!playing.size && !closed) cb.onState("listening");
    };
    cb.onState("speaking");
  }

  async function audioHash() {
    const total = captured.reduce((n, c) => n + c.length, 0);
    const all = new Int16Array(total);
    let at = 0;
    for (const c of captured) { all.set(c, at); at += c.length; }
    return sha256(all.buffer);
  }

  async function handleTool(name: string, callId: string, raw: string) {
    let output: Record<string, unknown>;
    try {
      output = { ok: true, ...(await cb.onTool(name, JSON.parse(raw || "{}"), { transcript: userLines.join(" "), audioHash: await audioHash() })) };
    } catch (err) {
      output = { ok: false, error: String((err as Error).message) };
    }
    send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: callId, output: JSON.stringify(output) } });
    if (!(SHOW_ONLY.has(name) && output.ok && spoke)) requestReply();
  }

  function stop() {
    if (closed) return;
    closed = true;
    mic.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    stopPlayback();
    ws.close();
    void ctx.close();
    cb.onState("closed");
  }

  ws.onopen = () => cb.onState("listening");
  ws.onerror = () => cb.onState("error");
  ws.onclose = () => stop();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data as string);
    switch (msg.type) {
      case "response.audio.delta":
        spoke = true;
        play(msg.delta);
        break;
      case "input_audio_buffer.speech_started":
        stopPlayback();
        cb.onState("listening");
        break;
      case "conversation.item.input_audio_transcription.completed":
        if (msg.transcript?.trim()) {
          userLines.push(msg.transcript.trim());
          cb.onUser(msg.transcript.trim());
        }
        break;
      case "response.audio_transcript.done":
        if (msg.transcript?.trim()) cb.onAgent(msg.transcript.trim(), true);
        partial = "";
        break;
      case "response.created":
        responding = true;
        spoke = false;
        partial = "";
        break;
      case "response.audio_transcript.delta":
        partial += msg.delta ?? "";
        if (partial.trim()) cb.onAgent(partial.trim(), false);
        break;
      case "response.done":
        responding = false;
        if (replyQueued) {
          replyQueued = false;
          send({ type: "response.create" });
        }
        break;
      case "response.function_call_arguments.done":
        void handleTool(msg.name, msg.call_id, msg.arguments);
        break;
      case "error":
        console.warn("Gawah voice live:", msg.error);
        break;
    }
  };

  cb.onState("connecting");
  return { stop };
}
