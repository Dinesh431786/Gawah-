// Vercel function holding the /api/live WebSocket: the same Voice Live relay as server.js.
import { createServer } from "node:http";
import { attachLive } from "../server/live.js";

const server = createServer((req, res) => {
  res.writeHead(426, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "websocket only" }));
});
attachLive(server, process.env);

export default server;
