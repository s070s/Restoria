/**
 * A built `out/` folder served on 127.0.0.1 for the page compare of an engine upgrade, with Cloudflare's clean-URL
 * order (`path`, `path.html`, `path/index.html`, else `404.html`). Nothing outside the folder is read, and the
 * Cloudflare rule files (`_headers`, `_redirects`) are not applied.
 */
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";

export interface ServedFolder {
  readonly origin: string;
  close(): Promise<void>;
}

const HTML_TYPE = "text/html; charset=utf-8";
const TEXT_TYPE = "text/plain; charset=utf-8";
const OTHER_TYPE = "application/octet-stream";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  ".html": HTML_TYPE,
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".txt": TEXT_TYPE,
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

/** Ports `fetch` refuses to open. Port 0 does not pick them in practice. */
const BLOCKED_PORTS: ReadonlySet<number> = new Set([4190, 6000, 6665, 6666, 6667, 6668, 6669]);

/** `path` when it is a file inside `root`, else `null`: a `..` that leads out of the folder is never read. */
async function fileInside(root: string, path: string): Promise<string | null> {
  if (!path.startsWith(root + sep)) return null;
  try {
    return (await stat(path)).isFile() ? path : null;
  } catch {
    return null;
  }
}

/** The file a request's decoded path names, in Cloudflare's order. */
async function findFile(root: string, pathname: string): Promise<string | null> {
  const asked = resolve(root, `.${pathname}`);
  if (asked !== root && !asked.startsWith(root + sep)) return null;
  for (const candidate of [asked, `${asked}.html`, resolve(asked, "index.html")]) {
    const found = await fileInside(root, candidate);
    if (found) return found;
  }
  return null;
}

/** The request's path without its query, decoded; `null` when it cannot be read. */
function decodedPath(url: string): string | null {
  try {
    return decodeURIComponent(url.split(/[?#]/, 1)[0]);
  } catch {
    return null;
  }
}

async function answer(root: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { allow: "GET, HEAD" });
    response.end();
    return;
  }
  const pathname = decodedPath(request.url ?? "/");
  const found = pathname === null ? null : await findFile(root, pathname);
  const file = found ?? (await fileInside(root, resolve(root, "404.html")));
  const type = file ? (CONTENT_TYPES[extname(file).toLowerCase()] ?? OTHER_TYPE) : TEXT_TYPE;
  const body = file ? await readFile(file) : "not found";
  response.writeHead(found ? 200 : 404, { "content-type": type });
  response.end(request.method === "HEAD" ? undefined : body);
}

/** Listens on a free loopback port and answers its number. */
function listen(server: Server): Promise<number> {
  return new Promise((done, failed) => {
    server.once("error", failed);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", failed);
      const address = server.address();
      if (address && typeof address === "object") done(address.port);
      else failed(new Error("the server has no port"));
    });
  });
}

function stop(server: Server): Promise<void> {
  return new Promise((done) => {
    server.close(() => done());
    // A browser keeps its connections open; without this the port stays taken until they time out.
    server.closeAllConnections();
  });
}

export async function serveStaticFolder(root: string): Promise<ServedFolder> {
  const folder = resolve(root);
  const server = createServer((request, response) => {
    // One bad request must not stop the server in the middle of a compare.
    answer(folder, request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  let port = await listen(server);
  while (BLOCKED_PORTS.has(port)) {
    await stop(server);
    port = await listen(server);
  }
  return { origin: `http://127.0.0.1:${port}`, close: () => stop(server) };
}
