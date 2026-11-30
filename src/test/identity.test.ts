import { describe, expect, it } from "vitest";
import { BLANK, printedName, witnessNames } from "../lib/format";
import { crewOf } from "../lib/store";

const nobody = { name: "", site: "", contractor: "" };

describe("crewOf", () => {
  it("puts the phone's owner first and scopes every id to the phone", () => {
    const a = crewOf("aaaa", nobody), b = crewOf("bbbb", nobody);
    expect(a[0]).toMatchObject({ id: "aaaa-me", name: "", site: "", contractor: "" });
    expect(a.every((w) => w.id.startsWith("aaaa-"))).toBe(true);
    expect(a.map((w) => w.id).filter((id) => b.some((w) => w.id === id))).toEqual([]);
  });

  it("uses what the owner said and never the demo contractor", () => {
    const [me] = crewOf("aaaa", { name: "रमेश", site: "Sector 18", contractor: "मोहन" });
    expect(me).toMatchObject({ name: "रमेश", hiName: "रमेश", site: "Sector 18", contractor: "मोहन" });
    expect(crewOf("aaaa", nobody)[0].contractor).toBe("");
  });

  it("keeps ids short enough for the server ledger", () => {
    expect(Math.max(...crewOf("0123456789ab", nobody).map((w) => w.id.length))).toBeLessThanOrEqual(40);
  });
});

describe("documents", () => {
  const crew = crewOf("aaaa", { name: "रमेश", site: "", contractor: "" });

  it("leaves a blank line for a name not told yet and prints one script once", () => {
    expect(printedName(crewOf("aaaa", nobody)[0])).toBe(BLANK);
    expect(printedName(crew[0])).toBe("रमेश");
    expect(printedName(crew[1])).toBe("Raju (राजू)");
  });

  it("names witnesses on this phone and only counts those on other phones", () => {
    expect(witnessNames(["aaaa-raju", "zzzz-me", "yyyy-me", "aaaa-raju"], crew, true)).toEqual(["राजू", "2 साथी, दूसरे फ़ोन से"]);
    expect(witnessNames(["zzzz-me"], crew, false)).toEqual(["1 co-worker on other phones"]);
  });
});
