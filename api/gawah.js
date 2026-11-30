// Vercel function: the same /api as server.js, with the ledger kept in a private Vercel Blob.
// The /api/live WebSocket has its own function, api/live.js.
import { get, put } from "@vercel/blob";
import { azureHandler } from "../server/azure.js";
import { emptyDb, ledgerFrom, ledgerHandler } from "../server/ledger.js";

const KEY = "ledger/gawah.json";
const speech = azureHandler(process.env);

async function loadDb() {
  const found = await get(KEY, { access: "private", useCache: false });
  return found ? JSON.parse(await new Response(found.stream).text()) : emptyDb();
}

export default async function handler(req, res) {
  // vercel.json rewrites /api/<path> to this function as ?path=<path>
  const url = new URL(req.url, "http://localhost");
  const path = url.searchParams.get("path");
  if (path !== null) {
    url.searchParams.delete("path");
    req.url = `/api/${path}${url.search}`;
  }
  const fallback = () => speech(req, res, () => {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  });
  if (!/^\/api\/(anchor|verify|site|backup|forget|requests)\b/.test(req.url)) return fallback();
  const db = await loadDb();
  let saving = null;
  const save = () => {
    saving = put(KEY, JSON.stringify(db), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json" });
  };
  // finish writing the ledger before the response ends
  const end = res.end.bind(res);
  res.end = (...args) => {
    Promise.resolve(saving).catch((err) => console.error("[gawah] blob save:", err)).finally(() => end(...args));
    return res;
  };
  await ledgerHandler(ledgerFrom(db, save))(req, res, fallback);
  if (!res.writableEnded) await new Promise((resolve) => res.on("finish", resolve));
}
