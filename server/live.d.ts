import type { Server } from "node:http";

export function attachLive(httpServer: Server, env: Record<string, string | undefined>): void;
