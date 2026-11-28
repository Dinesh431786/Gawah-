import { BookOpen, Home, Mic } from "lucide-react";
import type { Strings } from "../lib/i18n";

type Screen = "home" | "hisaab";

interface Props {
  t: Strings;
  screen: Screen;
  onNav: (screen: Screen) => void;
  onMic: () => void;
  micDisabled?: boolean;
}

/** Tab bar with the mic as the raised centre button, in thumb reach. */
export function BottomBar({ t, screen, onNav, onMic, micDisabled }: Props) {
  const tab = (to: Screen, Icon: typeof Home, label: string) => (
    <button
      onClick={() => onNav(to)}
      aria-current={screen === to ? "page" : undefined}
      className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-sm font-bold ${screen === to ? "text-ink" : "text-ink-soft"}`}
    >
      <Icon size={24} strokeWidth={screen === to ? 2.5 : 2} />
      {label}
    </button>
  );

  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-10 border-t-2 border-ink bg-slip pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-md grid-cols-3 items-end">
        {tab("home", Home, t.home)}
        <div className="flex flex-col items-center pb-1.5">
          <button
            onClick={onMic}
            disabled={micDisabled}
            aria-label={t.speak}
            className="-mt-10 grid size-20 place-items-center rounded-full border-4 border-ink bg-hivis text-ink shadow-[0_6px_0_#1d2125] transition-transform active:translate-y-1 active:shadow-[0_2px_0_#1d2125] disabled:opacity-50"
          >
            <Mic size={36} strokeWidth={2.4} />
          </button>
          <span className="mt-1 text-sm font-extrabold">{t.micLabel}</span>
        </div>
        {tab("hisaab", BookOpen, t.hisaab)}
      </div>
    </nav>
  );
}
