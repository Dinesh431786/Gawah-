import { Check, MapPin, Mic, ServerCog, ShieldCheck, Users, X, HardHat } from "lucide-react";
import type { Strings } from "../lib/i18n";
import { proofLevel, type ProofCheck, type ProofKey } from "../lib/proof";

const ICON: Record<ProofKey, typeof Mic> = { voice: Mic, place: MapPin, crew: Users, server: ServerCog, thekedar: HardHat };
const TONE = { strong: "text-ok", good: "text-stamp", weak: "text-due" } as const;
const FILL = { strong: "bg-ok", good: "bg-stamp", weak: "bg-due" } as const;

/** Five segments, one per independent check, plus a one-word verdict. */
export function ProofMeter({ t, checks }: { t: Strings; checks: ProofCheck[] }) {
  const level = proofLevel(checks);
  return (
    <span className={`flex items-center gap-1.5 text-xs font-bold ${TONE[level]}`} aria-label={`${t.proof}: ${t.proofLevel[level]}`}>
      <ShieldCheck size={14} />
      <span className="flex gap-0.5" aria-hidden="true">
        {checks.map((c) => <i key={c.key} className={`h-2 w-3 rounded-sm ${c.ok ? FILL[level] : "bg-cement-deep"}`} />)}
      </span>
      {t.proofLevel[level]}
    </span>
  );
}

/** The same checks spelled out, for the opened day. */
export function ProofList({ t, checks }: { t: Strings; checks: ProofCheck[] }) {
  return (
    <ul className="grid gap-1">
      {checks.map((c) => {
        const Icon = ICON[c.key];
        return (
          <li key={c.key} className={`flex items-center gap-2 ${c.ok ? "" : "text-ink-soft"}`}>
            <Icon size={16} className="shrink-0" />
            <span className="flex-1">{t.proofCheck[c.key]}</span>
            {c.ok ? <Check size={16} className="text-ok" /> : <X size={16} className="text-due" />}
          </li>
        );
      })}
    </ul>
  );
}
