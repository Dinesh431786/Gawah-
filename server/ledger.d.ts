import type { IncomingMessage, ServerResponse } from "node:http";

export interface Ledger {
  anchor(entry: unknown): { receivedAt: string; receipt: string };
  verify(id: string): { anchored: boolean; ok?: boolean; receivedAt?: string };
  site(site: string): unknown[];
  backup(worker: string): unknown[];
  createRequest(body: unknown): Record<string, unknown>;
  request(id: string): Record<string, unknown>;
  reply(id: string, decision: string): Record<string, unknown>;
  requests(worker: string): Record<string, unknown>[];
  forget(worker: string): { deleted: { entries: number; requests: number } };
}

export function entryHash(entry: Record<string, unknown>): string;
export interface LedgerDb { secret: string; anchors: Record<string, unknown>; requests: Record<string, unknown> }
export function emptyDb(): LedgerDb;
export function createLedger(dir: string): Ledger;
export function ledgerFrom(db: LedgerDb, persist: () => void): Ledger;
export function ledgerHandler(ledger: Ledger): (req: IncomingMessage, res: ServerResponse, next: () => void) => Promise<void>;
