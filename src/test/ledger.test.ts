import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLedger } from "../../server/ledger.js";
import { GENESIS, seal, type EntryFields } from "../lib/chain";

const fields: EntryFields = {
  id: "e1", worker: "raju", site: "Green Mall site", date: "2026-11-28", createdAt: "2026-11-28T12:00:00.000Z",
  transcript: "आज ढलाई की, 10 घंटे, 600 तय, कुछ नहीं मिला", workType: "dhalai", hours: 10, agreed: 600, received: 0,
  lat: 28.62, lng: 77.37, audioHash: null,
};
const fresh = () => createLedger(mkdtempSync(join(tmpdir(), "gawah-")));

describe("server ledger", () => {
  it("accepts an entry sealed in the browser and signs a receipt", async () => {
    const ledger = fresh();
    const entry = await seal(fields, GENESIS);
    const r = ledger.anchor(entry);
    expect(r.receipt).toMatch(/^[0-9a-f]{64}$/);
    expect(ledger.verify("e1")).toEqual({ anchored: true, ok: true, receivedAt: r.receivedAt });
  });

  it("rejects an entry whose amounts were changed after sealing", async () => {
    const entry = await seal(fields, GENESIS);
    expect(() => fresh().anchor({ ...entry, received: 600 })).toThrow("hash does not match");
  });

  it("keeps the first receipt when the same entry is sent twice", async () => {
    const ledger = fresh();
    const entry = await seal(fields, GENESIS);
    expect(ledger.anchor(entry)).toEqual(ledger.anchor(entry));
  });

  it("lets the thekedar answer a request only once", () => {
    const ledger = fresh();
    const totals = { days: 5, hours: 47, earned: 3000, received: 500, pending: 2500 };
    const { id } = ledger.createRequest({ worker: "raju", name: "Raju", site: "Green Mall site", from: "2026-11-22", to: "2026-11-28", totals }) as { id: string };
    expect(ledger.reply(id, "dispute").decision).toBe("dispute");
    expect(() => ledger.reply(id, "confirm")).toThrow("already answered");
  });

  it("forgets everything held for a worker and nothing else", async () => {
    const ledger = fresh();
    ledger.anchor(await seal(fields, GENESIS));
    ledger.anchor(await seal({ ...fields, id: "e2", worker: "sunita" }, GENESIS));
    expect(ledger.forget("raju")).toEqual({ deleted: { entries: 1, requests: 0 } });
    expect(ledger.verify("e1")).toEqual({ anchored: false });
    expect(ledger.verify("e2").anchored).toBe(true);
  });

  it("shares only vouching fields with other phones at the site", async () => {
    const ledger = fresh();
    ledger.anchor(await seal(fields, GENESIS));
    expect(ledger.site("Green Mall site")).toEqual([{ id: "e1", worker: "raju", site: "Green Mall site", date: "2026-11-28", hours: 10, lat: 28.62, lng: 77.37 }]);
  });
});
