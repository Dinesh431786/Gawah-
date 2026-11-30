import type { IncomingMessage, ServerResponse } from "node:http";

type Env = Record<string, string | undefined>;

export function azureConfig(env: Env): { key: string; endpoint: string; tts: string; model: string; voices: { hi: string; en: string } } | null;

export function azureHandler(env: Env): (req: IncomingMessage, res: ServerResponse, next: () => void) => Promise<void>;
