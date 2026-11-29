// Server ledger: anchors sealed entries (signed receipt + server time), backs them up,
// matches crew across phones, and stores thekedar confirmation requests.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Must match entryHash() in src/lib/chain.ts. */
export function entryHash(e) {
  const body = JSON.stringify([e.id, e.worker, e.site, e.date, e.createdAt, e.transcript, e.workType, e.hours, e.agreed, e.received, e.lat, e.lng]);
  return createHash("sha256").update(body + (e.audioHash ?? "") + e.prevHash).digest("hex");
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const isStr = (v, max = 500) => typeof v === "string" && v.length <= max;
const isNum = (v) => v === null || (typeof v === "number" && Number.isFinite(v));
const HEX64 = /^[0-9a-f]{64}$/;

function checkEntry(e) {
  const ok = e && isStr(e.id, 64) && isStr(e.worker, 40) && isStr(e.site, 120) && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
    && isStr(e.createdAt, 40) && isStr(e.transcript, 2000) && isStr(e.workType, 20)
    && [e.hours, e.agreed, e.received, e.lat, e.lng].every(isNum)
    && (e.audioHash === null || HEX64.test(e.audioHash)) && HEX64.test(e.prevHash) && HEX64.test(e.hash);
  if (!ok) throw new HttpError(400, "bad entry");
  if (entryHash(e) !== e.hash) throw new HttpError(400, "hash does not match entry");
}

export const emptyDb = () => ({ secret: randomBytes(32).toString("hex"), anchors: {}, requests: {} });

/** Ledger kept in a JSON file (Docker / Node server). */
export function createLedger(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "gawah.json");
  const fresh = !existsSync(file);
  const db = fresh ? emptyDb() : JSON.parse(readFileSync(file, "utf8"));
  const persist = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(db));
    renameSync(`${file}.tmp`, file);
  };
  if (fresh) persist();
  return ledgerFrom(db, persist);
}

/** Ledger operations on a db object; persist() runs after every change. */
export function ledgerFrom(db, persist) {
  const sign = (hash, at) => createHmac("sha256", db.secret).update(`${hash}|${at}`).digest("hex");
  const receipt = ({ receivedAt, receipt: sig }) => ({ receivedAt, receipt: sig });

  return {
    anchor(entry) {
      checkEntry(entry);
      const known = db.anchors[entry.id];
      if (known) {
        if (known.entry.hash !== entry.hash) throw new HttpError(409, "entry already anchored with a different hash");
        return receipt(known);
      }
      const receivedAt = new Date().toISOString();
      db.anchors[entry.id] = { entry, receivedAt, receipt: sign(entry.hash, receivedAt) };
      persist();
      return receipt(db.anchors[entry.id]);
    },

    verify(id) {
      const a = db.anchors[id];
      if (!a) return { anchored: false };
      const expected = Buffer.from(sign(a.entry.hash, a.receivedAt), "hex");
      const ok = entryHash(a.entry) === a.entry.hash && timingSafeEqual(expected, Buffer.from(a.receipt, "hex"));
      return { anchored: true, ok, receivedAt: a.receivedAt };
    },

    /** Only what crew vouching needs; other workers' amounts and words never leave the server. */
    site(site) {
      return Object.values(db.anchors)
        .filter((a) => a.entry.site === site)
        .map(({ entry: e }) => ({ id: e.id, worker: e.worker, site: e.site, date: e.date, hours: e.hours, lat: e.lat, lng: e.lng }));
    },

    backup(worker) {
      return Object.values(db.anchors)
        .filter((a) => a.entry.worker === worker)
        .map((a) => ({ entry: a.entry, ...receipt(a) }))
        .sort((x, y) => x.entry.createdAt.localeCompare(y.entry.createdAt));
    },

    createRequest(body) {
      const t = body?.totals;
      const ok = body && isStr(body.worker, 40) && isStr(body.name, 60) && isStr(body.site, 120)
        && isStr(body.from, 10) && isStr(body.to, 10) && t && ["days", "hours", "earned", "received", "pending"].every((k) => isNum(t[k]));
      if (!ok) throw new HttpError(400, "bad request");
      const id = randomUUID();
      const summary = { worker: body.worker, name: body.name, site: body.site, from: body.from, to: body.to, totals: t };
      db.requests[id] = {
        id, ...summary, createdAt: new Date().toISOString(), decision: null, repliedAt: null,
        hash: createHash("sha256").update(JSON.stringify(summary)).digest("hex"),
      };
      persist();
      return db.requests[id];
    },

    request(id) {
      const r = db.requests[id];
      if (!r) throw new HttpError(404, "request not found");
      return r;
    },

    reply(id, decision) {
      const r = this.request(id);
      if (decision !== "confirm" && decision !== "dispute") throw new HttpError(400, "bad decision");
      if (r.decision) throw new HttpError(409, "already answered");
      Object.assign(r, { decision, repliedAt: new Date().toISOString() });
      persist();
      return r;
    },

    /** Erases everything held for a worker (right to erasure). */
    forget(worker) {
      if (!isStr(worker, 40) || !worker) throw new HttpError(400, "bad worker");
      let entries = 0, requests = 0;
      for (const [id, a] of Object.entries(db.anchors)) if (a.entry.worker === worker) { delete db.anchors[id]; entries++; }
      for (const [id, r] of Object.entries(db.requests)) if (r.worker === worker) { delete db.requests[id]; requests++; }
      persist();
      return { deleted: { entries, requests } };
    },

    requests(worker) {
      return Object.values(db.requests).filter((r) => r.worker === worker).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  };
}

function readJson(req, limit = 64 * 1024) {
  if (req.body !== undefined) return Promise.resolve(typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body ?? {});
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, "too large")); req.destroy(); } else chunks.push(c);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { reject(new HttpError(400, "bad json")); }
    });
    req.on("error", reject);
  });
}

export function ledgerHandler(ledger) {
  return async (req, res, next) => {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    const send = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    };
    try {
      if (path === "/api/anchor" && req.method === "POST") return send(200, ledger.anchor((await readJson(req)).entry));
      if (path === "/api/verify") return send(200, ledger.verify(url.searchParams.get("id") ?? ""));
      if (path === "/api/site") return send(200, ledger.site(url.searchParams.get("site") ?? ""));
      if (path === "/api/backup") return send(200, ledger.backup(url.searchParams.get("worker") ?? ""));
      if (path === "/api/forget" && req.method === "POST") return send(200, ledger.forget((await readJson(req)).worker));
      if (path === "/api/requests" && req.method === "POST") return send(200, ledger.createRequest(await readJson(req)));
      if (path === "/api/requests") return send(200, ledger.requests(url.searchParams.get("worker") ?? ""));
      const m = path.match(/^\/api\/requests\/([0-9a-f-]{36})(\/reply)?$/);
      if (m && m[2] && req.method === "POST") return send(200, ledger.reply(m[1], (await readJson(req)).decision));
      if (m && !m[2]) return send(200, ledger.request(m[1]));
      next();
    } catch (err) {
      if (err instanceof HttpError) return send(err.status, { error: err.message });
      console.error("[gawah] ledger:", err);
      send(500, { error: "server error" });
    }
  };
}
