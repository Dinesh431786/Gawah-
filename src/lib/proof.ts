import type { Entry } from "./chain";
import type { WageRequest } from "./sync";

export type ProofKey = "voice" | "place" | "crew" | "server" | "thekedar";

export interface ProofCheck {
  key: ProofKey;
  ok: boolean;
}

/** How hard a day's record is to deny: each independent check adds weight. */
export function proofChecks(e: Entry, crew: number, anchored: boolean, requests: WageRequest[]): ProofCheck[] {
  const confirmed = requests.some((r) => r.decision === "confirm" && r.from <= e.date && e.date <= r.to);
  return [
    { key: "voice", ok: Boolean(e.transcript) },
    { key: "place", ok: e.lat != null && e.lng != null },
    { key: "crew", ok: crew > 0 },
    { key: "server", ok: anchored },
    { key: "thekedar", ok: confirmed },
  ];
}

export const proofLevel = (checks: ProofCheck[]) => {
  const n = checks.filter((c) => c.ok).length;
  return n >= 4 ? "strong" : n >= 3 ? "good" : "weak";
};
