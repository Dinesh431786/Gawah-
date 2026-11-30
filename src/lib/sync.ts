import { get, set } from "idb-keyval";
import type { Entry } from "./chain";
import { totals, type Vouchable } from "./hisaab";
import { rupees } from "./i18n";
import type { Worker } from "./store";

export interface Receipt {
  receivedAt: string;
  receipt: string;
}

export interface WageRequest {
  id: string;
  worker: string;
  name: string;
  site: string;
  from: string;
  to: string;
  totals: ReturnType<typeof totals>;
  createdAt: string;
  decision: "confirm" | "dispute" | null;
  repliedAt: string | null;
  hash: string;
}

const RECEIPTS = "gawah.receipts";

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? undefined : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? String(res.status));
  return res.json() as Promise<T>;
}

export const loadReceipts = async () => ((await get(RECEIPTS)) as Record<string, Receipt> | undefined) ?? {};

/** Sends sealed entries the server hasn't signed yet; works as backup and retry after being offline. */
export async function anchorPending(entries: Entry[], receipts: Record<string, Receipt>) {
  const next = { ...receipts };
  for (const entry of entries.filter((e) => !next[e.id] && !e.id.startsWith("demo-"))) {
    try {
      next[entry.id] = await call<Receipt>("api/anchor", { entry });
    } catch {
      break;
    }
  }
  await set(RECEIPTS, next);
  return next;
}

export const siteEntries = (site: string) => call<Vouchable[]>(`api/site?site=${encodeURIComponent(site)}`).catch(() => [] as Vouchable[]);

export async function restore(worker: string) {
  const rows = await call<(Receipt & { entry: Entry })[]>(`api/backup?worker=${encodeURIComponent(worker)}`);
  const receipts = Object.fromEntries(rows.map((r) => [r.entry.id, { receivedAt: r.receivedAt, receipt: r.receipt }]));
  await set(RECEIPTS, { ...(await loadReceipts()), ...receipts });
  return rows.map((r) => r.entry);
}

export const createRequest = (body: Omit<WageRequest, "id" | "createdAt" | "decision" | "repliedAt" | "hash">) =>
  call<WageRequest>("api/requests", body);
export const getRequest = (id: string) => call<WageRequest>(`api/requests/${id}`);
export const replyRequest = (id: string, decision: "confirm" | "dispute") => call<WageRequest>(`api/requests/${id}/reply`, { decision });
export const listRequests = (worker: string) => call<WageRequest[]>(`api/requests?worker=${encodeURIComponent(worker)}`).catch(() => [] as WageRequest[]);

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Creates a confirmation request for the last 7 days and returns the WhatsApp link that carries it to the thekedar. */
export async function thekedarLink(worker: Worker, mine: Entry[]): Promise<string> {
  const to = new Date();
  const from = new Date(to);
  from.setDate(to.getDate() - 6);
  const week = mine.filter((e) => e.date >= isoDate(from));
  const r = await createRequest({ worker: worker.id, name: worker.name, site: worker.site, from: isoDate(from), to: isoDate(to), totals: totals(week) });
  const link = `${location.origin}${location.pathname}#/c/${r.id}`;
  const text = `${worker.hiName ? `${worker.hiName} का` : "मेरा"} हिसाब (${r.from} से ${r.to}): ${r.totals.days} दिन, बाकी ${rupees(r.totals.pending)}। कृपया देखकर हाँ या ना बताएँ: ${link}

`
    + `${worker.name ? `${worker.name}'s` : "My"} wages ${r.from} to ${r.to}: ${rupees(r.totals.pending)} pending. Please confirm: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export const forgetMe = (worker: string) => call<{ deleted: { entries: number; requests: number } }>("api/forget", { worker });
