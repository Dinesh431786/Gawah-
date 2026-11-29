/** What the worker asked for, when no AI agent is available (no keys): simple Hindi / Hinglish / English keywords. */
export type Intent = "complaint" | "labour" | "pdf" | "thekedar" | "helpline" | "balance";

const RULES: [Intent, RegExp][] = [
  ["complaint", /शिकायत|सिकायत|complain|complaint|shikayat|shikaayat/i],
  ["labour", /लेबर\s*कार्ड|labou?r\s*card|बीओसीडब्ल्यू|\bbocw\b|कार्ड\s*बनवा/i],
  ["pdf", /\bpdf\b|पीडीएफ|पी\s*डी\s*एफ/i],
  ["thekedar", /(ठेकेदार|thekedar|contractor)\s*(को|ko|से|se)?.*(भेज|bhej|send|पुष्टि|confirm|whatsapp|व्हाट्सएप)/i],
  ["helpline", /मदद|help|हेल्पलाइन|helpline|क्या\s*करूँ|क्या\s*करूं|kya\s*karu|नहीं\s*दे\s*रहा|nahi\s*de\s*raha|not\s*pay/i],
  ["balance", /कितना|कितने|बाकी|बकाया|हिसाब|kitna|baaki|baki|hisaab|pending|how\s*much|balance/i],
];

/** Explicit requests win; "help" and "how much" only count when the sentence isn't a day's work report. */
export function detectIntent(text: string, isWorkReport: boolean): Intent | null {
  for (const [intent, re] of RULES) {
    if (!re.test(text)) continue;
    if (isWorkReport && (intent === "helpline" || intent === "balance")) continue;
    return intent;
  }
  return null;
}
