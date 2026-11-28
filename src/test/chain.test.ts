import { describe, expect, it } from "vitest";
import { GENESIS, seal, verifyChain, type Entry, type EntryFields } from "../lib/chain";

const fields = (id: string, received: number): EntryFields => ({
  id, worker: "raju", site: "Green Mall site", date: "2026-11-28", createdAt: "2026-11-28T12:00:00Z",
  transcript: "x", workType: "dhalai", hours: 10, agreed: 600, received, lat: null, lng: null, audioHash: null,
});

async function chain(): Promise<Entry[]> {
  const a = await seal(fields("a", 0), GENESIS);
  const b = await seal(fields("b", 0), a.hash);
  const c = await seal(fields("c", 0), b.hash);
  return [a, b, c];
}

describe("hash chain", () => {
  it("verifies an untouched chain", async () => {
    expect(await verifyChain(await chain())).toEqual({ ok: true, broken: [] });
  });

  it("flags an entry whose amount was edited", async () => {
    const entries = await chain();
    entries[1] = { ...entries[1], received: 600 };
    expect((await verifyChain(entries)).broken).toEqual(["b"]);
  });

  it("flags a deleted entry", async () => {
    const [a, , c] = await chain();
    expect((await verifyChain([a, c])).broken).toEqual(["c"]);
  });
});
