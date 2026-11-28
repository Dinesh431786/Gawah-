import { describe, expect, it } from "vitest";
import { parse } from "../lib/parse";

const TODAY = new Date(2026, 10, 28);
const pick = (text: string) => {
  const { date, site, workType, hours, agreed, received } = parse(text, TODAY);
  return { date, site, workType, hours, agreed, received };
};

describe("parse", () => {
  it.each([
    ["आज मॉल वाली साइट पे ढलाई की, 10 घंटे, 600 तय थे, कुछ नहीं मिला",
      { date: "2026-11-28", site: "मॉल", workType: "dhalai", hours: 10, agreed: 600, received: 0 }],
    ["Aaj mall wali site pe dhalai ki, 10 ghante, 600 tay the, kuch nahi mila",
      { date: "2026-11-28", site: "Mall", workType: "dhalai", hours: 10, agreed: 600, received: 0 }],
    ["Aaj Green Mall site pe chinai ki, 9 ghante, 650 tay the, 200 mile",
      { date: "2026-11-28", site: "Green Mall", workType: "chinai", hours: 9, agreed: 650, received: 200 }],
    ["Kal shuttering ka kaam kiya, 8 hours, 600 rupees agreed, got nothing",
      { date: "2026-11-27", site: null, workType: "shuttering", hours: 8, agreed: 600, received: 0 }],
    ["कल दस घंटे काम किया, छह सौ रुपये तय थे, दो सौ मिले",
      { date: "2026-11-27", site: null, workType: "kaam", hours: 10, agreed: 600, received: 200 }],
    ["साढ़े आठ घंटे प्लास्टर, दिहाड़ी 700, पूरे 700 मिल गए",
      { date: "2026-11-28", site: null, workType: "plaster", hours: 8.5, agreed: 700, received: 700 }],
    ["paanch sau tay the, 9 ghante, ek paisa nahi mila",
      { date: "2026-11-28", site: null, workType: "kaam", hours: 9, agreed: 500, received: 0 }],
    ["Worked 9 hours, 800 rupees agreed, paid 300",
      { date: "2026-11-28", site: null, workType: "kaam", hours: 9, agreed: 800, received: 300 }],
    ["१० घंटे काम, ६०० तय", { date: "2026-11-28", site: null, workType: "kaam", hours: 10, agreed: 600, received: null }],
    ["आज ढलाई की", { date: "2026-11-28", site: null, workType: "dhalai", hours: null, agreed: null, received: null }],
    ["Sector 62 site pe 10 ghante, chhe sau tay, 300 advance", 
      { date: "2026-11-28", site: "Sector 62", workType: "kaam", hours: 10, agreed: 600, received: 300 }],
  ])("%s", (text, want) => expect(pick(text)).toEqual(want));
});
