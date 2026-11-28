export type WorkType =
  | "dhalai" | "chinai" | "plaster" | "sariya" | "shuttering" | "khudai" | "painting" | "tile" | "dhulai" | "kaam";

export interface Parsed {
  date: string;
  site: string | null;
  workType: WorkType;
  hours: number | null;
  agreed: number | null;
  received: number | null;
}

const norm = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/़/g, "")
    .replace(/ँ/g, "ं")
    .normalize("NFC")
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)))
    .replace(/(?<=\d),(?=\d)/g, "")
    .replace(/(?<=\d)(?=[^\d\s.])|(?<=[^\d\s.])(?=\d)/g, " ")
    .replace(/[।॥,!?;:"'“”‘’()\-–—/₹]|(?<!\d)\.|\.(?!\d)/g, " ");

const words = (s: string) => new Set(norm(s).split(/\s+/).filter(Boolean));

const HINDI_1_99 = `एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस
इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस
अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन
बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर
सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी
पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`;

const UNITS = new Map<string, number>([
  ...norm(HINDI_1_99).split(/\s+/).filter(Boolean).map((w, i): [string, number] => [w, i + 1]),
  ...Object.entries({
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, aath: 8,
    nau: 9, das: 10, gyarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17,
    atharah: 18, unnis: 19, bees: 20, pachees: 25, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50,
    saath: 60, sattar: 70, assi: 80, nabbe: 90, "छः": 6, "डेढ": 1.5, dedh: 1.5, "ढाई": 2.5, dhai: 2.5, dhaai: 2.5,
  }),
]);
const MULT: Record<string, number> = { "सौ": 100, sau: 100, hundred: 100, "हजार": 1000, hazar: 1000, hazaar: 1000, thousand: 1000 };
const BUMP: Record<string, number> = { "साढे": 0.5, sadhe: 0.5, saadhe: 0.5, "सवा": 0.25, sawa: 0.25, "पौने": -0.25, paune: -0.25 };

const HOURS = words("घंटे घंटा घण्टे ghante ghanta ghantey hours hour hrs hr");
const NOT_MONEY = words("बजे baje दिन din day days तारीख tarikh साल saal मंजिल manzil floor sector सेक्टर");
const CURRENCY = words("रुपये रुपए रुपया रु rupaye rupaiye rupees rupee rs");
const AGREED = words("तय tay tai tey fix fixed rate रेट दिहाड़ी dihadi मजदूरी mazdoori mazduri रोज roz daily agreed बात baat");
const RECEIVED = words("मिला मिले मिली मिल mila mile mili mil दिया दिए दिये diya diye paid got received खर्ची kharchi advance एडवांस");
const NEGATION = words("नहीं नही nahi nahin not");
const NOTHING = /(कुछ|कोई|एक पैसा|पैसे|पैसा|पेमेंट|मजदूरी|kuch|koi|ek paisa|paise|paisa|payment)\s+(भी\s+|bhi\s+)?(नहीं|नही|nahi|nahin)\s+(मिला|मिले|मिली|दिया|दिए|दिये|mila|mile|mili|diya|diye)|got nothing|nothing paid|not paid|no payment/;

const WORK: [WorkType, Set<string>][] = [
  ["dhalai", words("ढलाई dhalai dhalaai casting लेंटर lenter slab")],
  ["chinai", words("चिनाई chinai chunai ईंट eent brick bricks")],
  ["plaster", words("प्लास्टर plaster")],
  ["sariya", words("सरिया sariya saria बंधाई bandhai rebar")],
  ["shuttering", words("शटरिंग shuttering")],
  ["khudai", words("खुदाई khudai digging")],
  ["painting", words("पेंट पुताई paint painting putai")],
  ["tile", words("टाइल tile tiles")],
  ["dhulai", words("ढुलाई dhulai loading")],
];
const SITE_WORDS = words("साइट site saait");
const SITE_FILLER = words("आज aaj कल kal मैंने maine हमने main मैं ने की ki pe par पे पर में me mein on at the in of wali wale wala वाली वाले वाला");

function* phrases(tokens: string[]): Generator<[number, number, number]> {
  let i = 0;
  while (i < tokens.length) {
    const start = i;
    let total = 0, current = 0, bump = 0, seen = false, open = true;
    for (; i < tokens.length; i++) {
      const t = tokens[i];
      const unit = /^\d+(\.\d+)?$/.test(t) ? Number(t) : UNITS.get(t);
      if (t in BUMP && open && !bump && !seen) bump = BUMP[t];
      else if (unit !== undefined && open) { current += unit + bump; bump = 0; seen = true; open = false; }
      else if (t in MULT) {
        const base = current || 1 + bump;
        if (MULT[t] === 100) current = base * 100;
        else { total += base * 1000; current = 0; }
        bump = 0; seen = true; open = true;
      } else break;
    }
    if (seen) yield [start, i, total + current];
    else if (i === start) i++;
  }
}

function role(tokens: string[], start: number, end: number, prevEnd: number, nextStart: number) {
  const after = tokens.slice(end, Math.min(nextStart, end + 4));
  const before = tokens.slice(Math.max(prevEnd, start - 3), start).reverse();
  for (let k = 0; k < Math.max(after.length, before.length); k++) {
    for (const w of [after, before]) {
      const t = w[k];
      if (t === undefined) continue;
      if (RECEIVED.has(t)) return w.slice(0, k).some((x) => NEGATION.has(x)) ? "due" : "received";
      if (AGREED.has(t) || CURRENCY.has(t)) return "agreed";
    }
  }
  return null;
}

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function findSite(tokens: string[]): string | null {
  const at = tokens.findIndex((t) => SITE_WORDS.has(t));
  if (at <= 0) return null;
  const picked: string[] = [];
  for (let i = at - 1; i >= 0 && picked.length < 3; i--) {
    if (SITE_FILLER.has(tokens[i])) { if (picked.length) break; continue; }
    picked.unshift(tokens[i].replace(/^[a-z]/, (c) => c.toUpperCase()));
  }
  return picked.length ? picked.join(" ") : null;
}

export function parse(text: string, today = new Date()): Parsed {
  const n = norm(text ?? "");
  const tokens = n.split(/\s+/).filter(Boolean);
  const list = [...phrases(tokens)];
  let hours: number | null = null, agreed: number | null = null, received: number | null = null, due: number | null = null;

  list.forEach(([s, e, v], k) => {
    const next = tokens[e] ?? "";
    if (HOURS.has(next)) { hours ??= v; return; }
    if (NOT_MONEY.has(next) || NOT_MONEY.has(tokens[s - 1] ?? "") || (v < 10 && !CURRENCY.has(next))) return;
    const r = role(tokens, s, e, k ? list[k - 1][1] : 0, list[k + 1]?.[0] ?? tokens.length);
    if (r === "agreed") agreed ??= v;
    else if (r === "received") received = (received ?? 0) + v;
    else if (r === "due") due = (due ?? 0) + v;
  });
  if (received === null && (NOTHING.test(tokens.join(" ")) || due !== null)) received = 0;
  if (agreed === null && due !== null) agreed = due;

  const date = new Date(today);
  if (tokens.includes("kal") || tokens.includes("कल")) date.setDate(date.getDate() - 1);

  return {
    date: isoDay(date),
    site: findSite(tokens),
    workType: WORK.find(([, w]) => tokens.some((t) => w.has(t)))?.[0] ?? "kaam",
    hours, agreed, received,
  };
}

export { isoDay };
