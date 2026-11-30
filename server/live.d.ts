import type { Server } from "node:http";

type Env = Record<string, string | undefined>;

export function azureKey(env: Env): string;

export function liveConfig(env: Env): { key: string; url: string; voice: string; transcription: Record<string, unknown> } | null;

export function attachLive(httpServer: Server, env: Env): void;
