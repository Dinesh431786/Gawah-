import type { Lang } from "./i18n";

/** Tools that only put something on screen; a reply that also spoke needs no follow-up. */
export const SHOW_ONLY = new Set(["show_record"]);

/** One turn of the conversation, in the shape /api/agent replays to the voice model. */
export type AgentItem =
  | { type: "message"; role: "user" | "assistant"; text: string }
  | { type: "function_call"; call_id: string; name: string; arguments: string }
  | { type: "function_call_output"; call_id: string; output: string };

export interface AgentReply {
  text: string;
  /** 24 kHz 16-bit PCM, base64 */
  audio: string;
  calls: { call_id: string; name: string; arguments: string }[];
}

export interface AgentParams {
  name: string;
  site: string;
  today: string;
  lang: Lang;
}

/** Asks Gawah for its next reply, given the conversation so far; one retry covers a dropped network or a busy voice service. */
export async function agentTurn(items: AgentItem[], params: AgentParams): Promise<AgentReply> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch("api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, params }),
      });
      if (res.ok) return await res.json();
      if (res.status < 500 || attempt > 0) throw new Error(`agent ${res.status}`);
    } catch (err) {
      if (attempt > 0 || (err as Error).message.startsWith("agent 4")) throw err;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
}

/** Plays Gawah's spoken reply; done resolves when it ends or stop() is called. */
export function playReply(b64: string): { done: Promise<void>; stop: () => void } {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const pcm = new Int16Array(bytes.buffer, 0, bytes.byteLength >> 1);
  const ctx = new AudioContext({ sampleRate: 24000 });
  const buffer = ctx.createBuffer(1, Math.max(1, pcm.length), 24000);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  let finish = () => {};
  const done = new Promise<void>((resolve) => { finish = resolve; });
  // the timer ends the turn even if the phone never reports the end of playback
  const end = () => { clearTimeout(timer); void ctx.close().catch(() => {}); finish(); };
  const timer = setTimeout(end, buffer.duration * 1000 + 1500);
  source.onended = end;
  void ctx.resume();
  source.start();
  return { done, stop: () => { try { source.stop(); } catch { /* not started */ } end(); } };
}
