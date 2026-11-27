import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const base = "/rice-farm-booking";
const root = path.resolve("out");
const port = Number(process.env.PORT || 4317);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  if (url.pathname === base) {
    response.writeHead(302, { Location: `${base}/` });
    response.end();
    return;
  }
  if (url.pathname !== base && !url.pathname.startsWith(`${base}/`)) {
    response.writeHead(404);
    response.end("not found");
    return;
  }
  let relative = url.pathname.slice(base.length);
  if (relative === "" || relative.endsWith("/")) relative += "index.html";
  const file = path.resolve(root, `.${relative}`);
  if (!file.startsWith(root)) {
    response.writeHead(403);
    response.end("forbidden");
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404);
      response.end("not found");
      return;
    }
    response.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`preview http://127.0.0.1:${port}${base}/`);
});
