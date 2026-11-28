import { Volume2 } from "lucide-react";
import { useState } from "react";
import type { Lang, Strings } from "../lib/i18n";
import { say } from "../lib/speech";

interface Props {
  t: Strings;
  lang: Lang;
  text: string;
  compact?: boolean;
}

/** Reads the screen (or one item) aloud, for workers who can't read. */
export function SpeakButton({ t, lang, text, compact }: Props) {
  const [speaking, setSpeaking] = useState(false);
  const speak = async () => {
    setSpeaking(true);
    try {
      await say(text, lang);
    } finally {
      setSpeaking(false);
    }
  };
  return (
    <button
      onClick={speak}
      disabled={speaking}
      aria-label={t.readAloud}
      className={`flex shrink-0 items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-slip font-bold disabled:bg-hivis ${compact ? "size-11" : "min-h-12 px-4"}`}
    >
      <Volume2 size={compact ? 20 : 22} className={speaking ? "animate-pulse" : ""} />
      {!compact && (speaking ? t.reading : t.listen)}
    </button>
  );
}
