// A stand-in for Confluence Cloud: serves a fake page with the board macro in a frame and answers
// the custom content calls the board makes, as Confluence Cloud does today: the raw body of a
// version, and an update that only takes the next version number (HTTP 400 "Version must be
// incremented … Current Version" otherwise). Every version is kept as harness/data/<id>.v<n>, so
// the .storm text can be read and edited on disk. No dependencies: Node's own http server.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { extname, join, normalize, resolve } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(here, "public");
const dataDir = resolve(process.env.HARNESS_DATA_DIR ?? join(here, "data"));
const port = Number(process.env.PORT ?? 5198);
const TYPE = "forge:harness:local:event-storming-board";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".map": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
};

const safeId = (id) => id.replace(/[^A-Za-z0-9_-]/g, "_");
const versionPath = (id, version) => join(dataDir, `${safeId(id)}.v${version}`);

async function latestVersion(id) {
  const prefix = `${safeId(id)}.v`;
  const names = await readdir(dataDir).catch(() => []);
  const versions = names
    .filter((name) => name.startsWith(prefix))
    .map((name) => Number(name.slice(prefix.length)));
  return Math.max(0, ...versions.filter(Number.isInteger));
}

async function writeVersion(id, version, text) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(versionPath(id, version), text);
}

/** A board the harness has not seen yet starts empty, as version 1. */
async function ensureBoard(id) {
  const version = await latestVersion(id);
  if (version > 0) return version;
  await writeVersion(id, 1, "");
  return 1;
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function getBoard(response, url, id) {
  const latest = await ensureBoard(id);
  const version = Number(url.searchParams.get("version")) || latest;
  const content = {
    id,
    type: TYPE,
    status: "current",
    title: `Harness board ${id}`,
    spaceId: "harness",
    version: { number: version },
  };
  if (url.searchParams.get("body-format") === "raw") {
    content.body = { raw: { value: await readFile(versionPath(id, version), "utf8") } };
  }
  return json(response, 200, content);
}

async function updateBoard(request, response, id) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const update = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const current = await ensureBoard(id);
  const provided = update.version?.number;
  if (provided !== current + 1) {
    return json(response, 400, {
      errors: [
        {
          status: 400,
          code: "BAD_REQUEST",
          title: `Version must be incremented when updating a ${TYPE}. Current Version: [${current}]. Provided version: [${provided}]`,
        },
      ],
    });
  }
  await writeVersion(id, provided, update.body?.value ?? "");
  console.log(`[harness] ${id} v${provided} (${update.version?.message ?? ""})`);
  return json(response, 200, {
    id,
    type: TYPE,
    status: "current",
    title: update.title,
    version: { number: provided },
  });
}

/** A board whose id starts with "readonly-" is one the harness user may only read. */
const readOnly = (id) => id.startsWith("readonly-");

function operations(response, id) {
  const allowed = readOnly(id) ? ["read"] : ["read", "update", "delete"];
  return json(response, 200, {
    operations: allowed.map((operation) => ({ operation, targetType: "custom-content" })),
  });
}

const previewPath = (id) => join(dataDir, `${safeId(id)}.preview.png`);

/** Confluence's v1 attachment upload: the board's picture, a multipart form with its `file`. */
async function uploadPreview(request, response, url, id) {
  const form = await new Request(url, {
    method: "PUT",
    headers: request.headers,
    body: Readable.toWeb(request),
    duplex: "half",
  }).formData();
  const file = form.get("file");
  if (!(file instanceof Blob)) return json(response, 400, { message: "No file in the form" });
  await mkdir(dataDir, { recursive: true });
  await writeFile(previewPath(id), Buffer.from(await file.arrayBuffer()));
  console.log(`[harness] ${id} picture (${file.size} bytes)`);
  return json(response, 200, { results: [{ title: file.name }] });
}

async function handleApi(request, response, url) {
  const upload = url.pathname.match(/^\/wiki\/rest\/api\/content\/([^/]+)\/child\/attachment$/);
  if (upload && request.method === "PUT") {
    return uploadPreview(request, response, url, decodeURIComponent(upload[1]));
  }
  const match = url.pathname.match(/^\/wiki\/api\/v2\/custom-content\/([^/]+?)(\/operations)?$/);
  if (!match) return json(response, 404, { message: "Not a harness route" });
  const id = decodeURIComponent(match[1]);
  if (match[2]) return operations(response, id);
  if (request.method === "GET") return getBoard(response, url, id);
  if (request.method === "PUT" && readOnly(id)) {
    return json(response, 403, { message: "Not permitted to update this board" });
  }
  if (request.method === "PUT") return updateBoard(request, response, id);
  return json(response, 405, { message: "Method not allowed" });
}

async function handlePreview(response, url) {
  const id = url.searchParams.get("board") ?? "";
  try {
    response.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
    response.end(await readFile(previewPath(id)));
  } catch {
    json(response, 404, { message: "The board has no picture yet" });
  }
}

async function handleStatic(response, url) {
  const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const path = normalize(join(publicDir, relative));
  if (!path.startsWith(publicDir)) return json(response, 403, { message: "Outside the harness" });
  try {
    const body = await readFile(path);
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    json(response, 404, { message: `No file ${relative}` });
  }
}

createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const handle = url.pathname.startsWith("/wiki/")
    ? handleApi(request, response, url)
    : url.pathname === "/preview.png"
      ? handlePreview(response, url)
      : handleStatic(response, url);
  handle.catch((error) => {
    console.error(error);
    if (!response.headersSent) json(response, 500, { message: String(error) });
  });
}).listen(port, () => {
  console.log(`[harness] fake Confluence on http://localhost:${port}, data in ${dataDir}`);
});
