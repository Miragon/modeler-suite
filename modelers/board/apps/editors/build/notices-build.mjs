import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { composeNotices, NOTICES_FILE } from "./notices.mjs";

/**
 * The notices of a build for the two bundlers of the board's apps: esbuild, whose metafile names
 * every file with a byte in an output (the VS Code extension), and Vite, whose plugin reads the
 * modules of the chunks, the sources of the emitted assets and what the sheets import (the web
 * app).
 */

const BUILT_TEXT = /\.(?:[cm]?js|css)$/;
// A font or a picture comes out as a file of its own and may count no byte in the script or sheet
// that names it.
const ASSET = /\.(?:woff2?|ttf|otf|eot|png|jpe?g|gif|webp|svg)$/;
// esbuild names an input a plugin loaded `<namespace>:<path>`; a drive letter is no namespace.
const NAMESPACE = /^[a-z][\w-]+:/i;
const SHEET_IMPORT = /@import\s+(?:url\(\s*)?["']([^"']+)["']/g;

/** A module id or an input of a metafile, which may carry a query (`diagram-js.css?base`). */
class ModuleId {
  /** @param {string} id */
  constructor(id) {
    this.path = id.replace(/[?#].*$/, "");
  }
}

/** The files a sheet imports: Vite inlines them into the sheet, so they are no module of a chunk. */
class SheetImports {
  /** @type {Set<string>} */
  files = new Set();

  /**
   * @param {string} sheet an absolute path
   * @param {string} css
   * @param {(specifier: string, importer: string) => Promise<string | undefined>} resolveId
   * @returns {Promise<void>}
   */
  async follow(sheet, css, resolveId) {
    for (const [, specifier] of css.matchAll(SHEET_IMPORT)) {
      if (specifier === undefined || /^(?:[a-z]+:)?\/\//i.test(specifier)) continue;
      const beside = resolve(dirname(sheet), new ModuleId(specifier).path);
      const resolved = (await resolveId(specifier, sheet)) ?? (existsSync(beside) ? beside : "");
      const file = new ModuleId(resolved).path;
      if (!isAbsolute(file) || this.files.has(file) || !existsSync(file)) continue;
      this.files.add(file);
      if (file.endsWith(".css")) await this.follow(file, readFileSync(file, "utf8"), resolveId);
    }
  }
}

/** What went into a Vite build: its files, and its scripts and sheets by their path. */
class ViteBuildContent {
  /** @type {Record<string, string>} */
  outputs = {};
  /** @type {Set<string>} */
  #files;
  #root;

  /**
   * @param {string} root the config's root, which asset names are relative to
   * @param {Iterable<string>} imported
   */
  constructor(root, imported) {
    this.#root = root;
    this.#files = new Set(imported);
  }

  get files() {
    return [...this.#files].filter((file) => existsSync(file));
  }

  /** @param {import("vite").Rollup.OutputBundle} bundle */
  add(bundle) {
    for (const [path, item] of Object.entries(bundle)) {
      if (item.type === "chunk") this.#addChunk(path, item);
      else this.#addAsset(path, item);
    }
  }

  /**
   * @param {string} path
   * @param {import("vite").Rollup.OutputChunk} chunk
   */
  #addChunk(path, { code, modules }) {
    this.outputs[path] = code;
    for (const [id, { renderedLength }] of Object.entries(modules)) {
      const file = new ModuleId(id).path;
      if (isAbsolute(file) && (renderedLength > 0 || file.endsWith(".css"))) this.#files.add(file);
    }
  }

  /**
   * @param {string} path
   * @param {import("vite").Rollup.OutputAsset} asset
   */
  #addAsset(path, { source, originalFileNames }) {
    if (BUILT_TEXT.test(path) && typeof source === "string") this.outputs[path] = source;
    for (const original of originalFileNames) this.#files.add(resolve(this.#root, original));
  }
}

/**
 * @typedef {{
 *   outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }>,
 * }} Metafile what this module reads of esbuild's metafile
 */

/**
 * The files an esbuild build was made of: every input with a byte in an output, and every font
 * or picture an output names.
 *
 * @param {Metafile} metafile
 * @param {string} workingDirectory the build's `absWorkingDir`, which the metafile's paths are
 *   relative to
 * @returns {string[]} absolute paths, in the metafile's order
 */
export function metafileInputs(metafile, workingDirectory) {
  /** @type {Set<string>} */
  const files = new Set();
  for (const { inputs } of Object.values(metafile.outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(inputs)) {
      const file = resolve(workingDirectory, new ModuleId(input.replace(NAMESPACE, "")).path);
      if ((bytesInOutput > 0 || ASSET.test(file)) && existsSync(file)) files.add(file);
    }
  }
  return [...files];
}

/**
 * Writes the notices of an esbuild build next to its bundles: `THIRD_PARTY_NOTICES.md` in
 * `outdir`, and every licence file a bundle names beside that bundle.
 *
 * @param {{
 *   product: string,
 *   outdir: string,
 *   metafiles: readonly Metafile[],
 *   workingDirectory: string,
 * }} build the metafiles of every build that writes into `outdir`
 * @returns {{ written: string[], problems: string[] }} the files written, as paths in `outdir`
 */
export function writeBundleNotices({ product, outdir, metafiles, workingDirectory }) {
  const files = metafiles.flatMap((metafile) => metafileInputs(metafile, workingDirectory));
  /** @type {Record<string, string>} */
  const outputs = {};
  for (const output of metafiles.flatMap((metafile) => Object.keys(metafile.outputs))) {
    const built = resolve(workingDirectory, output);
    if (BUILT_TEXT.test(built) && existsSync(built)) {
      outputs[relative(outdir, built).split("\\").join("/")] = readFileSync(built, "utf8");
    }
  }
  const { text, beside, problems } = composeNotices({ product, files, outputs });
  const written = { [NOTICES_FILE]: text, ...beside };
  for (const [path, content] of Object.entries(written)) {
    mkdirSync(dirname(join(outdir, path)), { recursive: true });
    writeFileSync(join(outdir, path), content);
  }
  return { written: Object.keys(written), problems };
}

/**
 * A Vite plugin that puts the notices into a production build: one file at the root of the
 * output (a `.txt`, which every static host shows as text), and every licence file a chunk names
 * beside that chunk. A build whose notices are not whole fails.
 *
 * @param {{ product: string, fileName?: string | undefined }} options
 * @returns {import("vite").Plugin}
 */
export function noticesPlugin({ product, fileName = NOTICES_FILE.replace(/\.md$/, ".txt") }) {
  let root = process.cwd();
  const imports = new SheetImports();
  return {
    name: "board-third-party-notices",
    apply: "build",
    enforce: "pre",
    configResolved(config) {
      root = config.root;
    },
    async transform(code, id) {
      const sheet = new ModuleId(id).path;
      if (sheet.endsWith(".css") && isAbsolute(sheet)) {
        const resolveId = async (/** @type {string} */ specifier, /** @type {string} */ from) =>
          (await this.resolve(specifier, from))?.id;
        await imports.follow(sheet, code, resolveId);
      }
      return null;
    },
    generateBundle(_options, bundle) {
      const content = new ViteBuildContent(root, imports.files);
      content.add(bundle);
      const { text, beside, problems } = composeNotices({
        product,
        files: content.files,
        outputs: content.outputs,
      });
      if (problems.length > 0) {
        this.error(
          `the third-party notices of this build are not whole:\n- ${problems.join("\n- ")}`,
        );
      }
      this.emitFile({ type: "asset", fileName, source: text });
      for (const [path, content] of Object.entries(beside)) {
        this.emitFile({ type: "asset", fileName: path, source: content });
      }
    },
  };
}
