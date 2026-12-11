// A stand-in for Confluence Cloud: serves a fake page with the board macro in a frame and answers
// the attachment calls the macro makes, as Confluence Cloud serves them today: v2's listing and
// download link, v1's upload (v1's other content endpoints answer HTTP 410). Every upload is kept
// as its own version under harness/data/<page>/<file>.v<n>, so the .storm files can be read and
// edited on disk. No dependencies: Node's own http server and Request.formData().
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(here, "public");
const dataDir = resolve(process.env.HARNESS_DATA_DIR ?? join(here, "data"));
const port = Number(process.env.PORT ?? 5198);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".map": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
};

const attachmentId = (fileName) => `att-${Buffer.from(fileName).toString("base64url")}`;
const safeSegment = (segment) => segment.replace(/[^A-Za-z0-9._-]/g, "_");

async function versionsOf(pageId, fileName) {
  const dir = join(dataDir, safeSegment(pageId));
  const prefix = `${safeSegment(fileName)}.v`;
  const names = await readdir(dir).catch(() => []);
  return names
    .filter((name) => name.startsWith(prefix))
    .map((name) => Number(name.slice(prefix.length)))
    .filter(Number.isInteger)
    .sort((a, b) => a - b);
}

async function latest(pageId, fileName) {
  const versions = await versionsOf(pageId, fileName);
  const version = versions.at(-1);
  if (version === undefined) return undefined;
  const path = join(dataDir, safeSegment(pageId), `${safeSegment(fileName)}.v${version}`);
  return { version, path };
}

async function attachmentsOf(pageId) {
  const names = await readdir(join(dataDir, safeSegment(pageId))).catch(() => []);
  const files = [...new Set(names.map((name) => name.replace(/\.v\d+$/, "")))];
  return Promise.all(
    files.map(async (fileName) => {
      const { version, path } = await latest(pageId, fileName);
      return {
        id: attachmentId(fileName),
        status: "current",
        title: fileName,
        pageId,
        mediaType: "text/plain",
        fileSize: (await stat(path)).size,
        downloadLink: `/download/attachments/${encodeURIComponent(pageId)}/${encodeURIComponent(fileName)}?version=${version}&api=v2`,
        version: { number: version },
      };
    }),
  );
}

function json(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

/** v2's listing of a page's attachments. */
async function listAttachments(response, url, pageId) {
  const filename = url.searchParams.get("filename");
  const all = await attachmentsOf(pageId);
  const results = filename ? all.filter((attachment) => attachment.title === filename) : all;
  return json(response, 200, { results, _links: { base: `${url.origin}/wiki` } });
}

/** A `downloadLink` of the listing, for its `version` (the latest without one). */
async function download(response, url, pageId, fileName) {
  const requested = Number(url.searchParams.get("version"));
  const found = await latest(pageId, fileName);
  if (!found) return json(response, 404, { message: "No such attachment" });
  const version = requested > 0 ? requested : found.version;
  const path = join(dataDir, safeSegment(pageId), `${safeSegment(fileName)}.v${version}`);
  response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  return createReadStream(path).pipe(response);
}

/** v1's upload, which Confluence Cloud still serves: a new file or the next version of one. */
async function upload(request, response, url, pageId) {
  if (request.headers["x-atlassian-token"] !== "nocheck") {
    return json(response, 403, { message: "XSRF check failed" });
  }
  const form = await new Request(url, {
    method: "PUT",
    headers: request.headers,
    body: request,
    duplex: "half",
  }).formData();
  const file = form.get("file");
  if (!(file instanceof File)) return json(response, 400, { message: "No file in the upload" });
  const version = ((await latest(pageId, file.name))?.version ?? 0) + 1;
  const dir = join(dataDir, safeSegment(pageId));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${safeSegment(file.name)}.v${version}`), await file.text());
  const result = { id: attachmentId(file.name), title: file.name, version: { number: version } };
  console.log(`[harness] ${pageId}/${file.name} v${version} (${form.get("comment") ?? ""})`);
  return json(response, 200, { results: [result], size: 1 });
}

const ROUTES = [
  [
    "GET",
    /^\/wiki\/api\/v2\/pages\/([^/]+)\/attachments$/,
    (req, res, url, [page]) => listAttachments(res, url, page),
  ],
  [
    "GET",
    /^\/wiki\/download\/attachments\/([^/]+)\/([^/]+)$/,
    (req, res, url, [page, file]) => download(res, url, page, file),
  ],
  [
    "PUT",
    /^\/wiki\/rest\/api\/content\/([^/]+)\/child\/attachment$/,
    (req, res, url, [page]) => upload(req, res, url, page),
  ],
];

async function handleApi(request, response, url) {
  for (const [method, pattern, handle] of ROUTES) {
    const match = url.pathname.match(pattern);
    if (match && request.method === method) {
      return handle(request, response, url, match.slice(1).map(decodeURIComponent));
    }
  }
  if (url.pathname.startsWith("/wiki/rest/api/content/")) {
    return json(response, 410, { message: "This deprecated endpoint has been removed." });
  }
  return json(response, 404, { message: "Not a harness route" });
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
    : handleStatic(response, url);
  handle.catch((error) => {
    console.error(error);
    if (!response.headersSent) json(response, 500, { message: String(error) });
  });
}).listen(port, () => {
  console.log(`[harness] fake Confluence on http://localhost:${port}, data in ${dataDir}`);
});
