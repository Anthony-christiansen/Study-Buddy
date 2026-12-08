// Minimal static file server for local testing and CI, with HTTP Range support (like GitHub Pages).
// Browsers can only seek in audio when the server answers Range requests with 206; Python's
// http.server does not, which made seeking and resume look broken in tests.
// Usage: node tools/serve.mjs [port] [root]
import { createServer } from "node:http";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { join, normalize, extname, resolve } from "node:path";
const port = Number(process.argv[2] || 8765);
const root = resolve(process.argv[3] || ".");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".mp3": "audio/mpeg", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".wasm": "application/wasm" };
createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = normalize(join(root, p));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    let s = await stat(file).catch(() => null);
    if (s && s.isDirectory()) { file = join(file, "index.html"); s = await stat(file).catch(() => null); }
    if (!s) { res.writeHead(404, { "content-type": "text/plain" }).end("Not found"); return; }
    const type = TYPES[extname(file).toLowerCase()] || "application/octet-stream";
    const base = { "content-type": type, "accept-ranges": "bytes", "cache-control": "no-cache" };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : Math.max(0, s.size - Number(m[2]));
      let end = m[1] && m[2] ? Math.min(Number(m[2]), s.size - 1) : s.size - 1;
      if (start > end || start >= s.size) { res.writeHead(416, { "content-range": `bytes */${s.size}` }).end(); return; }
      res.writeHead(206, { ...base, "content-range": `bytes ${start}-${end}/${s.size}`, "content-length": end - start + 1 });
      if (req.method === "HEAD") { res.end(); return; }
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { ...base, "content-length": s.size });
    if (req.method === "HEAD") { res.end(); return; }
    createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(500).end(String(e)); }
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}/`));
