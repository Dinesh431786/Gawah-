import type { WorkType } from "./parse";

export interface EntryFields {
  id: string;
  worker: string;
  site: string;
  date: string;
  createdAt: string;
  transcript: string;
  workType: WorkType;
  hours: number | null;
  agreed: number | null;
  received: number | null;
  lat: number | null;
  lng: number | null;
  audioHash: string | null;
}

export interface Entry extends EntryFields {
  prevHash: string;
  hash: string;
}

export const GENESIS = "0".repeat(64);

export async function sha256(data: string | ArrayBuffer): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const body = (f: EntryFields) =>
  JSON.stringify([f.id, f.worker, f.site, f.date, f.createdAt, f.transcript, f.workType, f.hours, f.agreed, f.received, f.lat, f.lng]);

export const entryHash = (f: EntryFields, prevHash: string) => sha256(body(f) + (f.audioHash ?? "") + prevHash);

export async function seal(fields: EntryFields, prevHash: string): Promise<Entry> {
  return { ...fields, prevHash, hash: await entryHash(fields, prevHash) };
}

export async function verifyChain(entries: Entry[]): Promise<{ ok: boolean; broken: string[] }> {
  let prev = GENESIS;
  const broken: string[] = [];
  for (const e of entries) {
    if (e.prevHash !== prev || (await entryHash(e, prev)) !== e.hash) broken.push(e.id);
    prev = e.hash;
  }
  return { ok: broken.length === 0, broken };
}
