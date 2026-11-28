import { ArrowLeft } from "lucide-react";
import type { Lang, Strings } from "../lib/i18n";
import { SpeakButton } from "./SpeakButton";

type Section = [title: string, body: string[]];

const HI: Section[] = [
  ["गवाह क्या रखता है", [
    "आप जो बोलते हैं उसका लिखा हुआ रूप, और उसमें से काम, घंटे, तय रकम और मिली रकम।",
    "हर दिन का समय, साइट का नाम, और जगह (GPS) अगर आप इजाज़त दें।",
    "आवाज़ की एक छाप (SHA-256 हैश)। आवाज़ की रिकॉर्डिंग गवाह सर्वर पर नहीं रखी जाती।",
    "शिकायत फ़ॉर्म भरवाने पर ही: आपका मोबाइल नंबर और गृह ज़िला, सिर्फ़ उस फ़ॉर्म में।",
  ]],
  ["क्यों", [
    "आपका काम और मज़दूरी का पक्का रिकॉर्ड बनाने के लिए, ताकि बकाया माँगते समय आपके पास सबूत हो।",
    "साथियों की गवाही मिलाने के लिए (उसी साइट, उसी दिन)।",
  ]],
  ["डेटा कहाँ जाता है", [
    "आपका पूरा हिसाब आपके फ़ोन में रहता है।",
    "हर दिन का सील किया रिकॉर्ड गवाह सर्वर पर भी रखा जाता है, ताकि सील पक्की रहे और फ़ोन खोने पर रिकॉर्ड वापस मिल सके।",
    "आवाज़ को लिखे शब्दों में बदलने और जवाब बोलने के लिए आवाज़ Microsoft Azure को भेजी जाती है। Azure न जुड़ा हो तो आपका ब्राउज़र (जैसे Chrome, जो Google की सेवा इस्तेमाल करता है) यह काम करता है।",
  ]],
  ["कौन देख सकता है", [
    "सिर्फ़ आप। आपके साथियों के फ़ोन को सिर्फ़ इतना पता चलता है कि आपने उसी दिन उसी साइट पर कितने घंटे काम दर्ज किया। आपकी रकम या आपकी बात नहीं।",
    "ठेकेदार को हिसाब सिर्फ़ तब दिखता है जब आप ख़ुद WhatsApp लिंक भेजें।",
    "हम आपका डेटा बेचते या किसी को नहीं देते।",
  ]],
  ["आपके अधिकार", [
    "अपना पूरा हिसाब कभी भी ऐप में या PDF में देखें।",
    "ग़लती हो तो नया रिकॉर्ड बोलें। पुराना सील रिकॉर्ड बदला नहीं जा सकता, यही उसकी ताक़त है।",
    "मेनू में \"मेरा सारा डेटा मिटाएँ\" से फ़ोन और सर्वर दोनों से सब मिटा दें। यह सहमति वापस लेना भी है।",
  ]],
  ["सुरक्षा", [
    "हर रिकॉर्ड SHA-256 से सील और पिछले रिकॉर्ड से जुड़ा है। सर्वर हर सील की हस्ताक्षरित रसीद देता है।",
    "Azure की चाबी सिर्फ़ सर्वर पर रहती है, आपके फ़ोन या ऐप में नहीं।",
  ]],
  ["शर्तें", [
    "गवाह आपका अपना रिकॉर्ड है। यह सरकारी प्रमाणपत्र, क़ानूनी सलाह या अदालत का अकेला सबूत नहीं है।",
    "शिकायत फ़ॉर्म एक प्रारूप है। जमा करने से पहले उसे ख़ुद या किसी मददगार से जाँच लें।",
    "डेमो डेटा (राजू, सुनीता, इमरान, देव, कविता) काल्पनिक है।",
    "यह हैकथॉन का प्रोटोटाइप है। हम भारत के डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम, 2023 की भावना के अनुसार चलने की कोशिश करते हैं।",
  ]],
];

const EN: Section[] = [
  ["What Gawah keeps", [
    "The text of what you say, and from it the work, hours, agreed amount and amount received.",
    "The time of each day, the site name, and your location (GPS) if you allow it.",
    "A fingerprint of the audio (SHA-256 hash). The recording itself is not stored on the Gawah server.",
    "Only if you ask for a complaint form: your mobile number and home district, used only in that form.",
  ]],
  ["Why", [
    "To build a reliable record of your work and wages, so you have proof when you ask for what you're owed.",
    "To match crew witnesses (same site, same day).",
  ]],
  ["Where your data goes", [
    "Your full account stays on your phone.",
    "Each sealed day is also kept on the Gawah server, so the seal holds and you can restore your record if you lose your phone.",
    "To turn speech into text and to speak replies, audio is sent to Microsoft Azure. Without Azure, your browser does this (Chrome, for example, uses a Google service).",
  ]],
  ["Who can see it", [
    "Only you. Co-workers' phones only learn that you recorded hours at the same site on the same day. Not your amounts or your words.",
    "The thekedar sees your account only when you send the WhatsApp link yourself.",
    "We don't sell or share your data.",
  ]],
  ["Your rights", [
    "See your full account any time, in the app or as a PDF.",
    "If something is wrong, record a new entry. A sealed record can't be changed, and that's its strength.",
    "Use \"Delete all my data\" in the menu to erase everything from the phone and the server. This also withdraws your consent.",
  ]],
  ["Security", [
    "Every record is sealed with SHA-256 and chained to the one before. The server issues a signed receipt for each seal.",
    "The Azure key lives only on the server, never on your phone or in the app.",
  ]],
  ["Terms", [
    "Gawah is your own record. It is not an official certificate, legal advice, or court evidence on its own.",
    "The complaint form is a draft. Check it yourself or with a helper before submitting.",
    "The demo data (Raju, Sunita, Imran, Dev, Kavita) is fictional.",
    "This is a hackathon prototype. We try to follow the spirit of India's Digital Personal Data Protection Act, 2023.",
  ]],
];

export function Policy({ t, lang, onBack }: { t: Strings; lang: Lang; onBack: () => void }) {
  const sections = lang === "hi" ? HI : EN;
  return (
    <main className="mx-auto max-w-md px-4 pb-36 pt-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <button onClick={onBack} className="flex min-h-12 items-center gap-2 rounded-lg border-2 border-ink bg-slip px-4 font-bold">
          <ArrowLeft /> {t.back}
        </button>
        <SpeakButton t={t} lang={lang} text={[t.policyTitle, ...sections.flatMap(([title, body]) => [title, ...body])].join("। ")} />
      </div>
      <h1 className="text-3xl font-extrabold">{t.policyTitle}</h1>
      <p className="mt-1 text-sm text-ink-soft">{t.policyUpdated}</p>
      {sections.map(([title, body], i) => (
        <section key={title} className="mt-6">
          <h2 className="border-b-2 border-ink pb-1 text-lg font-extrabold">{i + 1}. {title}</h2>
          <ul className="mt-2 grid gap-2">
            {body.map((line) => <li key={line} className="leading-relaxed">{line}</li>)}
          </ul>
        </section>
      ))}
    </main>
  );
}
