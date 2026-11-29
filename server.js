import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { agentHandler } from "./server/agent.js";
import { azureHandler } from "./server/azure.js";
import { createLedger, ledgerHandler } from "./server/ledger.js";
import { attachLive } from "./server/live.js";

const DIST = join(import.meta.dirname, "dist");
const PORT = Number(process.env.PORT) || 3000;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2",
};
const ledger = ledgerHandler(createLedger(process.env.DATA_DIR || join(import.meta.dirname, "data")));
const agent = agentHandler(process.env);
const speech = azureHandler(process.env);

function serveStatic(req, res) {
  let file = join(DIST, normalize(decodeURIComponent(req.url.split("?")[0])));
  if (!file.startsWith(DIST + sep) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}

const server = createServer((req, res) => ledger(req, res, () => agent(req, res, () => speech(req, res, () => serveStatic(req, res)))));
attachLive(server, process.env);
server.listen(PORT, () => console.log(`Gawah on http://localhost:${PORT}`));
