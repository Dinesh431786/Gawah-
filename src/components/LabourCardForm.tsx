import type { Entry } from "../lib/chain";
import { HELPLINE } from "../lib/helpline";
import { LABOUR_CARD_DAYS, vouchesFor, type Vouchable } from "../lib/hisaab";
import { WORK_LABEL, type Lang } from "../lib/i18n";
import type { Worker } from "../lib/store";
import { BLANK, printedName, shortDate, witnessNames } from "../lib/format";
import { DocHeader, Fact } from "./Statement";

export interface LabourCardDetails {
  age: string;
  mobile: string;
  homeDistrict: string;
}

interface Props {
  lang: Lang;
  worker: Worker;
  /** Workers on this phone, to name witnesses. */
  crew: Worker[];
  mine: Entry[];
  all: Vouchable[];
  details: LabourCardDetails;
  today: Date;
}

/** 90-day work record for construction-worker (BOCW) registration, filled from sealed, crew-witnessed days. */
export function LabourCardForm({ lang, worker, crew, mine, all, details, today }: Props) {
  const hi = lang === "hi";
  const since = new Date(today);
  since.setFullYear(since.getFullYear() - 1);
  const cutoff = since.toISOString().slice(0, 10);
  const byDay = new Map<string, Entry>();
  for (const e of mine) if (e.date > cutoff && !byDay.has(e.date)) byDay.set(e.date, e);
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
  const witnessed = days.filter((e) => vouchesFor(e, all).count > 0).length;
  const enough = days.length >= LABOUR_CARD_DAYS;
  const witnessIds = new Set(days.flatMap((e) => vouchesFor(e, all).names));
  const witnesses = crew.filter((w) => w.name && witnessIds.has(w.id));

  const blank = (value: string) => value || "____________";

  return (
    <main className="mx-auto w-[800px] bg-white p-8 text-[13px] text-ink">
      <DocHeader
        title={hi ? "लेबर कार्ड (BOCW पंजीकरण) के लिए 90 दिन के काम का रिकॉर्ड" : "90-day work record for labour card (BOCW registration)"}
        stamp={<span className="rounded-md border-2 border-ink px-3 py-1 text-xs font-extrabold">{hi ? "प्रारूप: जमा करने से पहले जाँचें" : "Draft: check before submitting"}</span>}
      />

      <p className="mt-4">{hi ? "सेवा में," : "To,"}<br /><b>{hi ? "भवन एवं अन्य सन्निर्माण कर्मकार कल्याण बोर्ड" : "Building and Other Construction Workers Welfare Board"}</b></p>

      <h2 className="mt-5 border-b-2 border-ink pb-1 font-extrabold">{hi ? "1. मज़दूर" : "1. Worker"}</h2>
      <dl className="grid grid-cols-4 gap-4 py-3">
        <Fact label={hi ? "नाम" : "Name"} value={printedName(worker)} />
        <Fact label={hi ? "उम्र" : "Age"} value={blank(details.age)} />
        <Fact label={hi ? "मोबाइल" : "Mobile"} value={blank(details.mobile)} />
        <Fact label={hi ? "गृह ज़िला" : "Home district"} value={blank(details.homeDistrict)} />
      </dl>

      <h2 className="mt-2 border-b-2 border-ink pb-1 font-extrabold">{hi ? "2. पिछले 12 महीनों में निर्माण कार्य" : "2. Construction work in the last 12 months"}</h2>
      <div className={`mt-3 flex items-center justify-between rounded px-3 py-2.5 font-bold ${enough ? "bg-[#e3efe5] text-ok" : "bg-due-soft text-due"}`}>
        <span>{hi ? `${days.length} दिन काम दर्ज, ${witnessed} दिन साथियों की गवाही के साथ` : `${days.length} workdays recorded, ${witnessed} with crew witnesses`}</span>
        <span>{enough ? (hi ? "90 दिन पूरे" : "90 days met") : hi ? `${LABOUR_CARD_DAYS - days.length} दिन और चाहिए` : `${LABOUR_CARD_DAYS - days.length} more days needed`}</span>
      </div>
      <dl className="grid grid-cols-2 gap-4 py-3">
        <Fact label={hi ? "ठेकेदार / नियोक्ता" : "Contractor / employer"} value={worker.contractor || BLANK} />
        <Fact label={hi ? "काम की जगह" : "Work site"} value={worker.site || BLANK} />
      </dl>

      <table className="w-full border-collapse text-left tabular-nums">
        <thead>
          <tr className="border-b-2 border-ink text-[11px] text-ink-soft">
            <th className="py-1 pr-2 font-semibold">#</th>
            <th className="pr-2 font-semibold">{hi ? "तारीख" : "Date"}</th>
            <th className="pr-2 font-semibold">{hi ? "काम" : "Work"}</th>
            <th className="pr-2 text-right font-semibold">{hi ? "घंटे" : "Hours"}</th>
            <th className="font-semibold">{hi ? "गवाह साथी" : "Crew witnesses"}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((e, i) => {
            const names = witnessNames(vouchesFor(e, all).names, crew, hi);
            return (
              <tr key={e.id} className="break-inside-avoid border-b border-rule">
                <td className="py-1 pr-2 text-ink-soft">{i + 1}</td>
                <td className="whitespace-nowrap pr-2">{shortDate(e.date)}</td>
                <td className="pr-2">{WORK_LABEL[e.workType][hi ? 0 : 1]}</td>
                <td className="pr-2 text-right">{e.hours ?? "—"}</td>
                <td>{names.join(", ") || "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2 className="mt-6 border-b-2 border-ink pb-1 font-extrabold">{hi ? "3. साथी मज़दूरों की गवाही" : "3. Statement by co-workers"}</h2>
      <p className="mt-2 leading-relaxed">
        {hi
          ? `हम पुष्टि करते हैं कि ${worker.hiName || BLANK} ने ऊपर लिखे दिनों में ${worker.site || BLANK} पर हमारे साथ निर्माण कार्य किया।`
          : `We confirm that ${worker.name || BLANK} did construction work with us at ${worker.site || BLANK} on the days listed above.`}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-8">
        {(witnesses.length ? witnesses.slice(0, 2) : [null, null]).map((w, i) => (
          <div key={w?.id ?? i} className="border-t border-ink pt-1 text-xs text-ink-soft">
            {w ? (hi ? w.hiName : w.name) : hi ? "साथी का नाम" : "Co-worker name"}, {hi ? "हस्ताक्षर / अंगूठा" : "signature / thumb"}
          </div>
        ))}
      </div>

      <h2 className="mt-6 border-b-2 border-ink pb-1 font-extrabold">{hi ? "4. प्रमाणित करने वाला" : "4. Certified by"}</h2>
      <p className="mt-2 text-xs text-ink-soft">
        {hi ? "नियोक्ता / ठेकेदार, पंजीकृत मज़दूर यूनियन, या अधिकृत अधिकारी (राज्य के नियम के अनुसार)" : "Employer / contractor, registered trade union, or authorised officer (as the state's rules require)"}
      </p>
      <div className="mt-8 grid grid-cols-2 gap-8 text-xs text-ink-soft">
        <div className="border-t border-ink pt-1">{hi ? "नाम, पद, हस्ताक्षर" : "Name, designation, signature"}</div>
        <div className="border-t border-ink pt-1">{hi ? "मुहर और तारीख" : "Stamp and date"}</div>
      </div>

      <h2 className="mt-6 border-b-2 border-ink pb-1 font-extrabold">{hi ? "5. साथ लेकर जाएँ" : "5. Bring with you"}</h2>
      <p className="mt-2">
        {hi
          ? "आधार कार्ड, बैंक पासबुक, 2 पासपोर्ट फ़ोटो, उम्र का प्रमाण, मोबाइल फ़ोन, और गवाह का \"काम और मज़दूरी का हिसाब\" PDF। नज़दीकी CSC केंद्र, श्रम कार्यालय या अपनी यूनियन में जमा करें।"
          : "Aadhaar card, bank passbook, 2 passport photos, proof of age, your mobile phone, and the Gawah \"Work and wage statement\" PDF. Submit at the nearest CSC centre, labour office or your union."}
      </p>
      <p className="mt-4 text-[11px] text-ink-soft">
        {hi
          ? `यह रिकॉर्ड गवाह ऐप ने मज़दूर की आवाज़ से दर्ज, सील किए गए दिनों से भरा है। नियम हर राज्य में अलग हैं। मदद: ${HELPLINE.name} ${HELPLINE.display}`
          : `Filled by the Gawah app from voice-recorded, sealed days. Rules differ by state. Help: ${HELPLINE.name} ${HELPLINE.display}`}
      </p>
    </main>
  );
}
