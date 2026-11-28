import { HardDrive, Info, MapPin, Mic, Trash2, Users, Volume2 } from "lucide-react";
import { useState } from "react";
import type { Lang, Strings } from "../lib/i18n";
import { say } from "../lib/speech";
import { LogoMark } from "./Logo";

const POINTS = {
  hi: [
    [Mic, "आप बोलते हैं, गवाह आपकी बात लिखता है। इसके लिए आवाज़ Microsoft Azure या आपके ब्राउज़र की सेवा को जाती है।"],
    [HardDrive, "आपका हिसाब आपके फ़ोन में रहता है। हर दिन की सील गवाह सर्वर पर भी रखी जाती है ताकि सबूत पक्का रहे।"],
    [MapPin, "जगह (GPS) सिर्फ़ आपकी इजाज़त से, ताकि साथियों की गवाही मिल सके।"],
    [Users, "साथी सिर्फ़ यह देखते हैं कि उसी दिन उसी साइट पर आपने भी काम दर्ज किया। आपकी रकम नहीं।"],
    [Trash2, "आप कभी भी मेनू से अपना सारा डेटा मिटा सकते हैं।"],
    [Info, "गवाह आपका अपना रिकॉर्ड है, सरकारी प्रमाणपत्र या क़ानूनी सलाह नहीं।"],
  ],
  en: [
    [Mic, "You speak, Gawah writes it down. For this, audio goes to Microsoft Azure or your browser's speech service."],
    [HardDrive, "Your account stays on your phone. Each day's seal is also kept on the Gawah server so the proof holds."],
    [MapPin, "Location (GPS) only with your permission, to match crew witnesses."],
    [Users, "Co-workers only see that you also recorded work at the same site that day. Not your amounts."],
    [Trash2, "You can delete all your data from the menu at any time."],
    [Info, "Gawah is your own record, not an official certificate or legal advice."],
  ],
} as const;

interface Props {
  t: Strings;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onAgree: () => void;
  onPolicy: () => void;
}

/** First-run consent in plain words, with read-aloud for workers who can't read. */
export function Consent({ t, lang, onLang, onAgree, onPolicy }: Props) {
  const [reading, setReading] = useState(false);
  const points = POINTS[lang];

  const readAloud = async () => {
    setReading(true);
    await say([t.consentTitle, ...points.map(([, text]) => text)].join(" "), lang);
    setReading(false);
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-cement" role="dialog" aria-modal="true" aria-label={t.consentTitle}>
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-5 px-4 pt-6">
        <div className="flex items-center justify-between">
          <LogoMark size={52} />
          <button onClick={() => onLang(lang === "hi" ? "en" : "hi")} className="grid size-12 place-items-center rounded-full border-2 border-ink bg-slip text-sm font-extrabold">
            {lang === "hi" ? "EN" : "हिं"}
          </button>
        </div>
        <h1 className="text-3xl font-extrabold leading-tight">{t.consentTitle}</h1>
        <button onClick={readAloud} disabled={reading} className="flex min-h-14 items-center justify-center gap-2 rounded-lg border-2 border-ink bg-slip font-bold">
          <Volume2 /> {reading ? t.reading : t.readAloud}
        </button>
        <ul className="grid gap-3">
          {points.map(([Icon, text]) => (
            <li key={text} className="flex gap-3 rounded-lg bg-slip p-3">
              <Icon className="mt-0.5 shrink-0 text-stamp" />
              <span className="leading-relaxed">{text}</span>
            </li>
          ))}
        </ul>
        <button onClick={onPolicy} className="min-h-12 font-bold text-stamp underline underline-offset-4">{t.policyTitle}</button>
        <div className="sticky bottom-0 -mx-4 mt-auto bg-cement px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
          <button onClick={onAgree} className="min-h-14 w-full rounded-lg bg-ink text-lg font-bold text-slip">{t.agree}</button>
        </div>
      </div>
    </div>
  );
}
