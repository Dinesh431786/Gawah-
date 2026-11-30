import type { Entry } from "../lib/chain";
import { totals, vouchesFor, type Vouchable } from "../lib/hisaab";
import { rupees, type Lang } from "../lib/i18n";
import type { Worker } from "../lib/store";
import type { WageRequest } from "../lib/sync";
import { HELPLINE } from "../lib/helpline";
import { BLANK, printedName, shortDate, witnessNames } from "../lib/format";
import { DocHeader, Fact } from "./Statement";

export interface ComplaintDetails {
  mobile: string;
  homeDistrict: string;
  complaint: string;
}

interface Props {
  lang: Lang;
  worker: Worker;
  /** Workers on this phone, to name witnesses. */
  crew: Worker[];
  mine: Entry[];
  all: Vouchable[];
  requests: WageRequest[];
  details: ComplaintDetails;
  chainOk: boolean;
  today: Date;
}

/** Wage-arrears complaint, pre-filled by Gawah from the worker's sealed records. A draft the worker signs and submits. */
export function ComplaintForm({ lang, worker, crew, mine, all, requests, details, chainOk, today }: Props) {
  const hi = lang === "hi";
  const s = totals(mine);
  const rows = [...mine].sort((a, b) => a.date.localeCompare(b.date));
  const unpaid = rows.filter((e) => (e.agreed ?? 0) > (e.received ?? 0));
  const witnessIds = new Set(rows.flatMap((e) => vouchesFor(e, all).names));
  const witnesses = witnessNames(witnessIds, crew, hi);
  const rate = rows.at(-1)?.agreed ?? 0;
  const last = requests[0];
  const reply = !last ? (hi ? "हिसाब नहीं भेजा गया" : "Not sent")
    : last.decision === "confirm" ? (hi ? "ठेकेदार ने हिसाब माना" : "Thekedar confirmed")
    : last.decision === "dispute" ? (hi ? "ठेकेदार ने ग़लत बताया" : "Thekedar disputed")
    : hi ? `${shortDate(last.to)} को भेजा, कोई जवाब नहीं` : `Sent ${shortDate(last.to)}, no reply`;

  const line = (label: string, value: string) => (
    <div className="grid grid-cols-[13rem_1fr] gap-3 border-b border-rule py-2">
      <span className="text-ink-soft">{label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );

  return (
    <main className="mx-auto w-[800px] bg-white p-8 text-[14px] text-ink">
      <DocHeader
        title={hi ? "मज़दूरी बकाया की शिकायत" : "Complaint for unpaid wages"}
        stamp={<span className="rounded-md border-2 border-ink px-3 py-1 text-xs font-extrabold">{hi ? "प्रारूप: जमा करने से पहले जाँचें" : "Draft: check before submitting"}</span>}
      />

      <p className="mt-4">{hi ? "सेवा में," : "To,"}<br /><b>{hi ? "श्रम विभाग / सहायक श्रम आयुक्त" : "Labour Department / Assistant Labour Commissioner"}</b><br />
        {hi ? "प्रति:" : "Copy:"} {HELPLINE.name}, {hi ? "मुफ़्त हेल्पलाइन" : "toll-free"} {HELPLINE.display}</p>

      <h2 className="mt-5 border-b-2 border-ink pb-1 font-extrabold">{hi ? "1. शिकायत करने वाले मज़दूर" : "1. Worker making the complaint"}</h2>
      <dl className="grid grid-cols-3 gap-4 py-3">
        <Fact label={hi ? "नाम" : "Name"} value={printedName(worker)} />
        <Fact label={hi ? "मोबाइल" : "Mobile"} value={details.mobile || "—"} />
        <Fact label={hi ? "गृह ज़िला" : "Home district"} value={details.homeDistrict || "—"} />
      </dl>

      <h2 className="mt-3 border-b-2 border-ink pb-1 font-extrabold">{hi ? "2. काम और ठेकेदार" : "2. Work and contractor"}</h2>
      {line(hi ? "ठेकेदार" : "Contractor", worker.contractor || BLANK)}
      {line(hi ? "काम की जगह" : "Work site", worker.site || BLANK)}
      {line(hi ? "काम की अवधि" : "Period worked", rows.length ? `${shortDate(rows[0].date)} – ${shortDate(rows.at(-1)!.date)}` : "—")}
      {line(hi ? "तय दिहाड़ी" : "Agreed daily wage", rupees(rate))}

      <h2 className="mt-5 border-b-2 border-ink pb-1 font-extrabold">{hi ? "3. बकाया" : "3. Amount owed"}</h2>
      {line(hi ? "काम के दिन" : "Days worked", String(s.days))}
      {line(hi ? "कुल कमाई (तय के हिसाब से)" : "Total earned (as agreed)", rupees(s.earned))}
      {line(hi ? "मिला" : "Received", rupees(s.received))}
      <div className="grid grid-cols-[13rem_1fr] gap-3 bg-due-soft px-2 py-2.5">
        <span className="font-bold text-due">{hi ? "बकाया राशि" : "Amount still owed"}</span>
        <span className="text-lg font-extrabold text-due">{rupees(s.pending)}</span>
      </div>
      {line(hi ? "जिन दिनों पूरा पैसा नहीं मिला" : "Days not paid in full", String(unpaid.length))}

      <h2 className="mt-5 border-b-2 border-ink pb-1 font-extrabold">{hi ? "4. क्या हुआ (मज़दूर के शब्दों में)" : "4. What happened (in the worker's words)"}</h2>
      <p className="mt-2 rounded border border-rule p-3 leading-relaxed">“{details.complaint}”</p>

      <h2 className="mt-5 border-b-2 border-ink pb-1 font-extrabold">{hi ? "5. सबूत" : "5. Evidence"}</h2>
      {line(hi ? "आवाज़ से दर्ज, सील रिकॉर्ड" : "Voice-recorded, sealed records", `${rows.length} ${hi ? "दिन" : "days"}, ${chainOk ? (hi ? "कोई बदलाव नहीं" : "none changed") : hi ? "बदलाव पकड़ा गया" : "change detected"}`)}
      {line(hi ? "गवाह साथी (उसी साइट, उसी दिन)" : "Crew witnesses (same site, same day)", witnesses.join(", ") || "—")}
      {line(hi ? "ठेकेदार को भेजा हिसाब" : "Account sent to thekedar", reply)}
      <p className="mt-2 text-xs text-ink-soft">{hi ? "पूरा रोज़ का हिसाब \"काम और मज़दूरी का हिसाब\" PDF में साथ लगाएँ।" : "Attach the full day-by-day \"Work and wage statement\" PDF."}</p>

      <p className="mt-6 text-sm leading-relaxed">
        {hi
          ? `मैं ${worker.hiName || BLANK} घोषणा करता/करती हूँ कि ऊपर दी गई जानकारी मेरे अपने रोज़ के रिकॉर्ड पर आधारित है और सही है। कृपया मेरी बकाया मज़दूरी ${rupees(s.pending)} दिलाने की कृपा करें।`
          : `I, ${worker.name || BLANK}, declare that the above is based on my own daily records and is true. Please help me recover my unpaid wages of ${rupees(s.pending)}.`}
      </p>

      <footer className="mt-12 grid grid-cols-2 gap-10 text-xs text-ink-soft">
        <div className="border-t border-ink pt-1">{hi ? "मज़दूर के हस्ताक्षर / अंगूठा" : "Worker's signature / thumb"}</div>
        <div className="border-t border-ink pt-1">{hi ? "तारीख" : "Date"}: {today.toLocaleDateString("en-IN")}</div>
      </footer>
      <p className="mt-6 text-[11px] text-ink-soft">
        {hi ? "यह फ़ॉर्म गवाह ऐप ने मज़दूर की आवाज़ से दर्ज रिकॉर्ड से भरा है। जमा करने से पहले मज़दूर या मदद करने वाला इसे जाँच ले।" : "Filled by the Gawah app from the worker's voice-recorded records. The worker or a helper should check it before submitting."}
        {" "}{hi ? `मुफ़्त मदद और समझौते के लिए ${HELPLINE.name}: ${HELPLINE.display}` : `Free help and mediation: ${HELPLINE.name}, ${HELPLINE.display}`}
      </p>
    </main>
  );
}
