import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The third-party notices of a build of the board, written from the files that went into it. A
 * board's page bundles the seven renderers of the suite and whatever they bundle, so no list
 * kept by hand stays true: the caller hands in the files its bundler names (esbuild's metafile,
 * the modules of a Vite build) and gets the text, the licence files the bundle names as lying
 * next to it, and what is wrong.
 *
 * Three things a bundler does not see are said here: a package that an upstream build carries
 * inside its own file (`INLINED_BY_UPSTREAM`), a work that is copied into a source of the suite
 * (`COPIED_WORKS`, found by its mark in the bundled sources), and which licences the suite ships
 * (`SHIPPED_LICENCES`).
 */

/** The file a VSIX carries; a web app takes a `.txt`, which every static host shows as text. */
export const NOTICES_FILE = "THIRD_PARTY_NOTICES.md";

/**
 * The licences a build of the board may carry. Nothing in the suite names a list, so this is the
 * set its bundles hold today plus 0BSD; anything else stops the build until its owner decides.
 */
export const SHIPPED_LICENCES = [
  "0BSD",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "CC0-1.0",
  "ISC",
  "LicenseRef-bpmn.io",
  "MIT",
  "OFL-1.1",
];

/**
 * bpmn-js's licence: MIT's terms plus the rule that the bpmn.io watermark of a rendered diagram
 * stays fully visible. Its manifest names no SPDX id, so its text names it here.
 */
export const BPMN_IO_LICENCE = "LicenseRef-bpmn.io";

/**
 * Packages whose published build holds another package's code in its own file, where no bundler
 * names it: dagre's ESM build has graphlib inside.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
export const INLINED_BY_UPSTREAM = { "@dagrejs/dagre": ["@dagrejs/graphlib"] };

const LICENCES = fileURLToPath(new URL("./licences/", import.meta.url));

/**
 * Packages that name a licence in their manifest and ship no text of it. The text is their
 * repository's, kept here as it was read; one whose repository has none is quoted with the
 * licence's own text, as SPDX publishes it.
 *
 * @type {Readonly<Record<string, { file: string, from: string }>>}
 */
export const SUPPLIED_TEXTS = {
  "@bpmn-io/diagram-js-canvas-lock": {
    file: "mit.txt",
    from:
      "it names MIT, and its repository (https://github.com/bpmn-io/diagram-js-canvas-lock) holds " +
      "no licence file either, so the MIT License is quoted as SPDX publishes it",
  },
  "@bpmn-io/semver-compat": {
    file: "bpmn-io-semver-compat.txt",
    from: "quoted from the LICENSE of https://github.com/bpmn-io/semver-compat",
  },
  "@miragon/bpmn-modeler-i18n": {
    file: "bpmn-modeler-i18n.txt",
    from: "quoted from the LICENSE of https://github.com/Miragon/camunda-modeler-i18n-plugin",
  },
  "bpmn-auto-layout": {
    file: "bpmn-auto-layout.txt",
    from: "quoted from the LICENSE of https://github.com/bpmn-io/bpmn-auto-layout",
  },
  "bpmn-js-copy-as-image": {
    file: "bpmn-js-copy-as-image.txt",
    from: "quoted from the LICENSE of https://github.com/barmac/bpmn-js-copy-as-image",
  },
};
const BOARD_RENDERER = fileURLToPath(new URL("../../../packages/renderer/", import.meta.url));

/**
 * Works copied into sources of the suite. `mark` is how a source says that it carries one; the
 * licence text comes from an installed package of the same work, or from a copy kept here.
 *
 * @typedef {{
 *   name: string,
 *   licence: string,
 *   mark: RegExp,
 *   about: string,
 *   text: { installed: string, from: string } | { file: string },
 * }} CopiedWork
 * @type {readonly CopiedWork[]}
 */
export const COPIED_WORKS = [
  {
    name: "Lucide",
    licence: "ISC",
    mark: /Lucide Icons and Contributors|lucide-static \d|\blucide(?:-react)? \d+\.\d+\.\d+/,
    about:
      "Icon geometry of Lucide (https://lucide.dev), part of it derived from Feather (MIT), " +
      "copied into the sources of",
    text: { installed: "lucide-react", from: BOARD_RENDERER },
  },
  {
    name: "Material Icons",
    licence: "Apache-2.0",
    mark: /Material Icons/,
    about:
      "Paths of Google's Material Icons (https://github.com/google/material-design-icons), " +
      "Copyright Google LLC, copied into the sources of",
    text: { file: join(LICENCES, "apache-2.0.txt") },
  },
  {
    name: "Tailwind CSS preflight",
    licence: "MIT",
    mark: /tailwindcss v\d+\.\d+\.\d+ \(preflight\.css\)/,
    about:
      "preflight.css of Tailwind CSS (https://tailwindcss.com), copied in a scoped form into " +
      "the sources of",
    text: { file: join(LICENCES, "tailwindcss.txt") },
  },
];

/**
 * @typedef {{ file: string, text: string }} LicenceText
 * @typedef {{
 *   name: string,
 *   version: string,
 *   directory: string,
 *   suite: boolean,
 *   declared: string | undefined,
 *   licence: string | undefined,
 *   texts: LicenceText[],
 *   within?: string | undefined,
 *   supplied?: string | undefined,
 * }} BundledPackage a package with a file in the build: `suite` for a workspace of this
 *   repository, `declared` as its manifest says, `licence` the shipped one it is taken under
 * @typedef {{
 *   work: CopiedWork,
 *   carriers: string[],
 *   comments: string[],
 *   text: string | undefined,
 * }} CarriedWork
 * @typedef {{ name: string, source: string, owner: string }} LegalFile a licence file that
 *   lies beside a bundled file, such as `dagre.esm.js.LEGAL.txt`
 */

const NOTICE_FILE = /^(licen[cs]e|copying|notice|third[-_]party[-_]notices?)(?:[-._].*)?$/i;
const OWN_NOTICE_FILE = /^(notice|third[-_]party[-_]notices?)(?:[-._].*)?$/i;
const LEGAL_SIBLING = /\.(?:LEGAL|LICEN[CS]E)\.txt$/;
const NAMED_LEGAL_FILE = /(?<![\w@./+-])[\w@.+-]+\.(?:LEGAL|LICEN[CS]E)\.txt\b/g;
const SOURCE_TEXT = /\.(?:[cm]?[jt]sx?|css)$/;
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//g;
const LEGAL_COMMENT = /^\/\*!|@license\b|@preserve\b/;
const LINE_WIDTH = 96;

/** A text the notices quote, with Unix line ends and no blank line at either end. */
class QuotedText {
  #text;

  /** @param {string} raw */
  constructor(raw) {
    this.#text = raw.replace(/\r\n?/g, "\n").replace(/^\n+/, "").trimEnd();
  }

  toString() {
    return this.#text;
  }

  /** As a block with a fence longer than any the text holds, so the text cannot end it. */
  fenced() {
    const longest = Math.max(2, ...(this.#text.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(longest + 1);
    return `${fence}text\n${this.#text}\n${fence}`;
  }
}

/** The licence a manifest declares, as an SPDX expression that may offer alternatives. */
class LicenceExpression {
  /** @type {string[]} */
  #alternatives;

  /** @param {string | undefined} declared */
  constructor(declared) {
    this.#alternatives = (declared === undefined ? [] : [declared]).flatMap((expression) =>
      expression
        .trim()
        .replace(/^\((.*)\)$/, "$1")
        .split(/\s+OR\s+/i)
        .map((choice) => choice.trim()),
    );
  }

  /** @returns {string | undefined} the first alternative the suite ships */
  get taken() {
    return this.#alternatives.find((choice) => SHIPPED_LICENCES.includes(choice));
  }

  /** Whether a file such as `LICENSE-MPL` is the text of an alternative that is not taken. */
  leavesOut(/** @type {string} */ fileName) {
    const family = /^licen[cs]e[-._]([a-z0-9]+)/i.exec(fileName)?.[1]?.toUpperCase();
    return this.#alternatives
      .filter((choice) => choice !== this.taken)
      .some((choice) => choice.split("-")[0]?.toUpperCase() === family);
  }
}

/** The folder of a package, with its manifest and its licence files. */
class PackageFolder {
  /** @param {string} directory */
  constructor(directory) {
    this.directory = directory;
  }

  /**
   * @param {string} file an absolute path
   * @returns {{ directory: string, suite: boolean } | undefined}
   */
  static around(file) {
    const parts = file.split(sep);
    const at = parts.lastIndexOf("node_modules");
    if (at !== -1) {
      const length = at + (parts[at + 1]?.startsWith("@") ? 3 : 2);
      return length < parts.length
        ? { directory: parts.slice(0, length).join(sep), suite: false }
        : undefined;
    }
    for (let folder = dirname(file); folder !== dirname(folder); folder = dirname(folder)) {
      if (new PackageFolder(folder).name !== undefined) return { directory: folder, suite: true };
    }
    return undefined;
  }

  /**
   * @param {string} name
   * @param {string} from
   * @returns {PackageFolder | undefined} an installed package, as Node finds it from `from`
   */
  static installed(name, from) {
    for (let folder = from; ; folder = dirname(folder)) {
      const candidate = join(folder, "node_modules", name);
      if (existsSync(join(candidate, "package.json"))) return new PackageFolder(candidate);
      if (folder === dirname(folder)) return undefined;
    }
  }

  /** @returns {Record<string, unknown> | undefined} */
  get manifest() {
    const path = join(this.directory, "package.json");
    if (!existsSync(path)) return undefined;
    try {
      const manifest = JSON.parse(readFileSync(path, "utf8"));
      return typeof manifest === "object" && manifest !== null ? manifest : undefined;
    } catch {
      return undefined;
    }
  }

  /** @returns {string | undefined} */
  get name() {
    const name = this.manifest?.name;
    return typeof name === "string" ? name : undefined;
  }

  /** The plain files of the folder, in code point order whatever the machine's language. */
  get files() {
    return readdirSync(this.directory, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
  }

  /**
   * @param {string[]} names
   * @returns {LicenceText[]}
   */
  textsOf(names) {
    return names.map((file) => {
      const raw = readFileSync(join(this.directory, file), "utf8");
      return { file, text: new QuotedText(raw).toString() };
    });
  }

  /**
   * @param {string} [declared]
   * @returns {LicenceText[]} every licence, notice and copying file but those not taken
   */
  licenceTexts(declared) {
    const licence = new LicenceExpression(declared);
    return this.textsOf(
      this.files.filter((name) => NOTICE_FILE.test(name) && !licence.leavesOut(name)),
    );
  }

  /**
   * The licence of a workspace of the suite: the nearest LICENSE above it (the modeler's, the
   * repository's) first, then the notices it keeps in its own folder, as the shell does for Lucide.
   *
   * @returns {LicenceText[]} empty without a LICENSE
   */
  suiteTexts() {
    let folder = this.directory;
    for (; folder !== dirname(folder); folder = dirname(folder)) {
      const above = new PackageFolder(folder);
      const licence = above.files.find((name) => /^licen[cs]e(\.(md|txt))?$/i.test(name));
      if (licence !== undefined) {
        const own = this.files.filter((name) => OWN_NOTICE_FILE.test(name));
        return [...above.textsOf([licence]), ...this.textsOf(own)];
      }
    }
    return [];
  }
}

/** Reads what the notices say about one package from its folder. */
class PackageReader {
  #folder;
  #suite;

  /**
   * @param {PackageFolder} folder
   * @param {boolean} suite
   */
  constructor(folder, suite) {
    this.#folder = folder;
    this.#suite = suite;
  }

  /** @returns {BundledPackage | undefined} */
  read() {
    const { manifest, name } = this.#folder;
    if (manifest === undefined || name === undefined) return undefined;
    const { declared, ...texts } = this.#suite
      ? this.#suiteLicence(manifest)
      : this.#packageLicence(manifest, name);
    return {
      name,
      version: typeof manifest.version === "string" ? manifest.version : "",
      directory: this.#folder.directory,
      suite: this.#suite,
      declared,
      licence: new LicenceExpression(declared).taken,
      ...texts,
    };
  }

  // A private workspace may name no licence (the web apps do not): it is under the LICENSE above it.
  #suiteLicence(/** @type {Record<string, unknown>} */ manifest) {
    const texts = this.#folder.suiteTexts();
    return { declared: this.#declaredBy(manifest) ?? this.#licenceOf(texts[0]?.text), texts };
  }

  /**
   * @param {Record<string, unknown>} manifest
   * @param {string} name
   */
  #packageLicence(manifest, name) {
    const declared = this.#readByText(this.#declaredBy(manifest));
    const texts = this.#folder.licenceTexts(declared);
    const supply = texts.length === 0 ? SUPPLIED_TEXTS[name] : undefined;
    return supply === undefined
      ? { declared, texts }
      : {
          declared,
          texts: new PackageFolder(LICENCES).textsOf([supply.file]),
          supplied: supply.from,
        };
  }

  /**
   * @param {Record<string, unknown>} manifest
   * @returns {string | undefined} the licence expression, in either spelling npm knew
   */
  #declaredBy({ license, licenses }) {
    if (typeof license === "string") return license;
    if (!Array.isArray(licenses)) return this.#typeOf(license);
    const types = licenses.map((entry) => this.#typeOf(entry)).filter((type) => type !== undefined);
    return types.length > 0 ? types.join(" OR ") : undefined;
  }

  /**
   * @param {unknown} entry
   * @returns {string | undefined}
   */
  #typeOf(entry) {
    return typeof entry === "object" &&
      entry !== null &&
      "type" in entry &&
      typeof entry.type === "string"
      ? entry.type
      : undefined;
  }

  /**
   * A manifest that names its licence in words no SPDX expression has, read by the text the
   * package ships: `SEE LICENSE IN LICENSE` (bpmn-js), `CC0` (randomcolor).
   *
   * @param {string | undefined} declared
   */
  #readByText(declared) {
    if (declared === undefined || !/^(SEE LICEN[CS]E IN\b|CC0$)/i.test(declared)) return declared;
    return this.#licenceOf(this.#folder.licenceTexts()[0]?.text) ?? declared;
  }

  /**
   * @param {string | undefined} text
   * @returns {string | undefined} the licence a LICENSE file is, by how it opens
   */
  #licenceOf(text) {
    if (text === undefined) return undefined;
    if (/^(The )?MIT License\b/.test(text)) return "MIT";
    if (/^ISC License\b/.test(text)) return "ISC";
    if (/^CC0 1\.0 Universal\b/.test(text)) return "CC0-1.0";
    if (
      /^Copyright \(c\) 2014-present Camunda Services GmbH\b/.test(text) &&
      /the bpmn\.io project watermark\b/.test(text)
    ) {
      return BPMN_IO_LICENCE;
    }
    return /^\s*Apache License\s+Version 2\.0\b/.test(text) ? "Apache-2.0" : undefined;
  }
}

/** The packages of the files a bundle was made of, once per name and version. */
class PackageInventory {
  /** @type {Map<string, BundledPackage>} */
  #found = new Map();

  /** @param {readonly string[]} files */
  constructor(files) {
    /** @type {Set<string>} */
    const seen = new Set();
    for (const file of files) {
      const place = PackageFolder.around(file);
      if (place === undefined || seen.has(place.directory)) continue;
      seen.add(place.directory);
      this.#add(new PackageFolder(place.directory), place.suite);
    }
  }

  /** @returns {BundledPackage[]} by name, then version, in code point order */
  get packages() {
    return [...this.#found.values()].sort((a, b) =>
      a.name === b.name ? this.#compare(a.version, b.version) : this.#compare(a.name, b.name),
    );
  }

  /** @returns {string[]} what keeps these packages out of a build */
  get problems() {
    return this.packages.flatMap((bundled) => this.#problemsOf(bundled));
  }

  /**
   * @param {PackageFolder} folder
   * @param {boolean} suite
   */
  #add(folder, suite) {
    const bundled = new PackageReader(folder, suite).read();
    if (bundled === undefined) return;
    this.#keep(bundled);
    for (const name of INLINED_BY_UPSTREAM[bundled.name] ?? []) {
      const inlined = PackageFolder.installed(name, folder.directory);
      const inside = inlined && new PackageReader(inlined, false).read();
      if (inside !== undefined) this.#keep({ ...inside, within: bundled.name });
    }
  }

  #keep(/** @type {BundledPackage} */ bundled) {
    this.#found.set(`${bundled.name}@${bundled.version}`, bundled);
  }

  /**
   * @param {string} a
   * @param {string} b
   */
  #compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  #problemsOf(/** @type {BundledPackage} */ { name, version, suite, declared, licence, texts }) {
    const label = suite ? name : `${name} ${version}`;
    const problems = [];
    if (licence === undefined) {
      problems.push(
        declared === undefined
          ? `${label} names no licence in its manifest`
          : `${label} is under ${declared}, which the suite does not ship ` +
              `(${SHIPPED_LICENCES.join(", ")})`,
      );
    }
    if (texts.length === 0) problems.push(`${label} has no licence file to quote`);
    return problems;
  }
}

/** One known work and the bundled sources of the suite that carry it. */
class WorkSearch {
  /** @type {Set<string>} */
  #carriers = new Set();
  /** @type {Set<string>} */
  #comments = new Set();

  /** @param {CopiedWork} work */
  constructor(work) {
    this.work = work;
  }

  get isCarried() {
    return this.#carriers.size > 0;
  }

  /**
   * @param {string} source
   * @param {string} owner
   */
  look(source, owner) {
    if (this.work.mark.test(source)) this.#carriers.add(owner);
  }

  /** Whether the work answers this legal comment; the notices then quote it. */
  answers(/** @type {string} */ comment) {
    const answered = this.work.mark.test(comment);
    if (answered) this.#comments.add(new QuotedText(comment).toString());
    return answered;
  }

  /** @returns {CarriedWork} */
  result() {
    return {
      work: this.work,
      carriers: [...this.#carriers].sort(),
      comments: [...this.#comments].sort(),
      text: this.#text(),
    };
  }

  /** @returns {string | undefined} */
  #text() {
    const { text } = this.work;
    if ("file" in text) {
      return existsSync(text.file)
        ? new QuotedText(readFileSync(text.file, "utf8")).toString()
        : undefined;
    }
    const texts = PackageFolder.installed(text.installed, text.from)?.licenceTexts() ?? [];
    return texts.length > 0 ? texts.map((licence) => licence.text).join("\n\n") : undefined;
  }
}

/** The works copied into the bundled sources of the suite. */
class CopiedWorkInventory {
  /** @type {WorkSearch[]} */
  #searches;
  /** @type {string[]} */
  #unanswered = [];

  /**
   * @param {readonly string[]} files
   * @param {readonly CopiedWork[]} known
   */
  constructor(files, known) {
    this.#searches = known.map((work) => new WorkSearch(work));
    for (const file of [...new Set(files)].sort()) {
      const place = PackageFolder.around(file);
      if (place?.suite && SOURCE_TEXT.test(file) && existsSync(file)) {
        this.#read(file, String(new PackageFolder(place.directory).name));
      }
    }
  }

  /** @returns {{ works: CarriedWork[], problems: string[] }} */
  result() {
    const works = this.#searches
      .filter((search) => search.isCarried)
      .map((search) => search.result());
    return { works, problems: [...this.#unanswered, ...works.flatMap(this.#problemsOf)] };
  }

  /**
   * @param {string} file
   * @param {string} owner
   */
  #read(file, owner) {
    const source = readFileSync(file, "utf8");
    for (const search of this.#searches) search.look(source, owner);
    for (const comment of source.match(BLOCK_COMMENT) ?? []) {
      if (!LEGAL_COMMENT.test(comment)) continue;
      const answered = this.#searches.filter((search) => search.answers(comment));
      if (answered.length === 0) {
        const [first] = new QuotedText(comment).toString().split("\n");
        this.#unanswered.push(
          `${file} of ${owner} carries a legal comment that no notice answers: ${first}`,
        );
      }
    }
  }

  #problemsOf(/** @type {CarriedWork} */ { work, text }) {
    const problems = [];
    if (text === undefined) problems.push(`no licence text at hand for ${work.name}`);
    if (!SHIPPED_LICENCES.includes(work.licence)) {
      problems.push(`${work.name} is under ${work.licence}, which the suite does not ship`);
    }
    return problems;
  }
}

/** The licence files that lie beside the bundled files under their names. */
class LegalSiblings {
  /** @type {Map<string, LegalFile>} */
  #found = new Map();
  /** @type {Map<string, string[]>} */
  #byFolder = new Map();

  /** @param {readonly string[]} files */
  constructor(files) {
    for (const file of files) {
      const place = PackageFolder.around(file);
      if (place !== undefined && !place.suite) this.#look(file, place.directory);
    }
  }

  /** @returns {LegalFile[]} */
  get files() {
    return [...this.#found.keys()].sort().flatMap((name) => this.#found.get(name) ?? []);
  }

  /**
   * @param {string} file
   * @param {string} directory
   */
  #look(file, directory) {
    const owner = new PackageFolder(directory).name;
    if (owner === undefined) return;
    const folder = dirname(file);
    for (const name of this.#legalFilesIn(folder)) {
      if (name.startsWith(`${basename(file)}.`)) {
        this.#found.set(name, { name, source: join(folder, name), owner });
      }
    }
  }

  #legalFilesIn(/** @type {string} */ folder) {
    const known = this.#byFolder.get(folder);
    if (known !== undefined) return known;
    const names = existsSync(folder)
      ? new PackageFolder(folder).files.filter((name) => LEGAL_SIBLING.test(name))
      : [];
    this.#byFolder.set(folder, names);
    return names;
  }
}

/** The text of the notices. */
class NoticesText {
  #product;
  #packages;
  #works;
  #legal;

  /**
   * @param {{
   *   product: string,
   *   packages: BundledPackage[],
   *   works: CarriedWork[],
   *   legal: LegalFile[],
   * }} content
   */
  constructor({ product, packages, works, legal }) {
    this.#product = product;
    this.#packages = packages;
    this.#works = works;
    this.#legal = legal;
  }

  toString() {
    const thirdParty = this.#packages.filter(({ suite }) => !suite);
    const suite = this.#packages.filter((bundled) => bundled.suite);
    const works = this.#works.map(({ work }) => work.name).join(", ");
    return [
      "# Third-party notices",
      "",
      this.#wrapped(
        `${this.#product} bundles the software below. The build writes this file from the list ` +
          "of the files that went into it, so do not edit it by hand.",
      ),
      "",
      `- ${thirdParty.length} packages from npm: ${this.#tally(thirdParty)}`,
      ...(works === "" ? [] : [`- copied into sources of the suite: ${works}`]),
      `- ${suite.length} workspaces of the Miragon modeler suite`,
      "",
      ...this.#works.map((carried) => this.#workSection(carried)),
      ...thirdParty.map((bundled) => this.#packageSection(bundled)),
      ...this.#suiteSections(suite),
    ].join("\n");
  }

  #workSection(/** @type {CarriedWork} */ { work, carriers, comments, text }) {
    const lines = [
      `## ${work.name} (${work.licence})`,
      "",
      this.#wrapped(`${work.about} ${this.#listed(carriers)}.`),
    ];
    if (comments.length > 0) {
      const quoted = new QuotedText(comments.join("\n\n")).fenced();
      lines.push("", "The notices those sources carry:", "", quoted);
    }
    if (text !== undefined) lines.push("", new QuotedText(text).fenced());
    return `${lines.join("\n")}\n`;
  }

  #packageSection(/** @type {BundledPackage} */ bundled) {
    const { name, version, declared, licence, texts, within, supplied } = bundled;
    const lines = [`## ${name} ${version} (${this.#namedLicence(bundled)})`];
    if (licence !== undefined && declared !== undefined && declared !== licence) {
      lines.push("", `Offered under \`${declared}\`; bundled under ${licence}.`);
    }
    if (supplied !== undefined) lines.push("", `The package ships no licence text: ${supplied}.`);
    if (within !== undefined) lines.push("", `Inside the published build of \`${within}\`.`);
    for (const { file, text } of texts) {
      if (texts.length > 1) lines.push("", `\`${file}\`:`);
      lines.push("", new QuotedText(text).fenced());
    }
    for (const { name: file, source } of this.#legal.filter(({ owner }) => owner === name)) {
      const text = new QuotedText(readFileSync(source, "utf8")).fenced();
      lines.push("", `\`${file}\`, the licence file its published build names:`, "", text);
    }
    return `${lines.join("\n")}\n`;
  }

  /**
   * The workspaces of the suite, under the licence text they share and without a version, which
   * every release would move.
   *
   * @param {readonly BundledPackage[]} suite
   * @returns {string[]}
   */
  #suiteSections(suite) {
    /** @type {Map<string, BundledPackage[]>} */
    const byLicence = new Map();
    for (const bundled of suite) {
      const text = bundled.texts[0]?.text ?? "";
      byLicence.set(text, [...(byLicence.get(text) ?? []), bundled]);
    }
    return [...byLicence].map(([text, members]) => this.#suiteSection(text, members));
  }

  /**
   * @param {string} text
   * @param {BundledPackage[]} members
   */
  #suiteSection(text, members) {
    const licences = new Set(members.map((bundled) => this.#namedLicence(bundled)));
    const lines = [
      `## Miragon modeler suite (${[...licences].sort().join(", ")})`,
      "",
      "Built from these workspaces of the Miragon modeler suite",
      "(https://github.com/Miragon/modeler-suite), which are no third parties:",
      "",
      ...members.map(({ name }) => `- \`${name}\``),
    ];
    if (text !== "") lines.push("", new QuotedText(text).fenced());
    for (const { name, texts } of members) {
      for (const { file, text: own } of texts.slice(1)) {
        lines.push("", `\`${file}\` of \`${name}\`:`, "", new QuotedText(own).fenced());
      }
    }
    return `${lines.join("\n")}\n`;
  }

  /** The licence a heading names: the one taken, else what the manifest says. */
  #namedLicence(/** @type {BundledPackage} */ { licence, declared }) {
    return licence ?? declared?.replace(/^\((.*)\)$/, "$1") ?? "no licence named";
  }

  #tally(/** @type {readonly BundledPackage[]} */ packages) {
    const licences = packages.map((bundled) => this.#namedLicence(bundled));
    return [...new Set(licences)]
      .sort()
      .map((licence) => `${licence} (${licences.filter((other) => other === licence).length})`)
      .join(", ");
  }

  #wrapped(/** @type {string} */ paragraph) {
    /** @type {string[]} */
    const lines = [];
    for (const word of paragraph.split(" ")) {
      const last = lines[lines.length - 1];
      if (last !== undefined && last.length + 1 + word.length <= LINE_WIDTH) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else {
        lines.push(word);
      }
    }
    return lines.join("\n");
  }

  #listed(/** @type {readonly string[]} */ names) {
    const quoted = names.map((name) => `\`${name}\``);
    return quoted.length < 2
      ? quoted.join("")
      : `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}`;
  }
}

/**
 * The folder of the package a bundled file belongs to: the last `node_modules/<name>` on its
 * path, or for a workspace of the suite the nearest folder whose manifest has a name. A package
 * may hold folders with a manifest of their own (`preact/hooks`, `htm/preact`): they are no
 * packages.
 *
 * @param {string} file an absolute path
 * @returns {{ directory: string, suite: boolean } | undefined}
 */
export function packageDirectory(file) {
  return PackageFolder.around(file);
}

/**
 * The licence a package is taken under: the first alternative of its expression that the suite
 * ships. `(MPL-2.0 OR Apache-2.0)` is taken under Apache-2.0, a GPL package under nothing.
 *
 * @param {string | undefined} declared
 * @returns {string | undefined}
 */
export function licenceTaken(declared) {
  return new LicenceExpression(declared).taken;
}

/**
 * Every package with a file in the build, once per name and version, in code point order: the
 * npm packages and, marked `suite`, the workspaces of this repository.
 *
 * @param {readonly string[]} files absolute paths of the files a bundle was made of
 * @returns {{ packages: BundledPackage[], problems: string[] }}
 */
export function bundledPackages(files) {
  const { packages, problems } = new PackageInventory(files);
  return { packages, problems };
}

/**
 * The licence files that lie beside a bundled file under its own name (`<file>.LEGAL.txt`,
 * `<file>.LICENSE.txt`): a bundle that keeps the file's legal comment names them.
 *
 * @param {readonly string[]} files
 * @returns {LegalFile[]}
 */
export function legalFilesBeside(files) {
  return new LegalSiblings(files).files;
}

/**
 * @param {string} text a built script or sheet
 * @returns {string[]} the licence files it names as lying next to it
 */
export function namedLegalFiles(text) {
  return [...new Set(text.match(NAMED_LEGAL_FILE) ?? [])].sort();
}

/**
 * The works copied into the bundled sources of the suite, found by their marks, with the legal
 * comments those sources carry. A legal comment that no work answers is a problem: somebody
 * copied something in and the notices do not know it.
 *
 * @param {readonly string[]} files
 * @param {readonly CopiedWork[]} [known]
 * @returns {{ works: CarriedWork[], problems: string[] }}
 */
export function copiedWorks(files, known = COPIED_WORKS) {
  return new CopiedWorkInventory(files, known).result();
}

/**
 * The notices of a build.
 *
 * @param {{
 *   product: string,
 *   files: readonly string[],
 *   outputs?: Readonly<Record<string, string>> | undefined,
 * }} build `product` as a sentence's subject ("The Modeler Board extension"), the absolute paths
 *   of the files the bundles were made of, and the built scripts and sheets by their path in the
 *   build, in which a licence file may be named
 * @returns {{
 *   text: string,
 *   beside: Record<string, string>,
 *   packages: BundledPackage[],
 *   works: CarriedWork[],
 *   problems: string[],
 * }} the notices, the licence files to write by their path in the build, and what is wrong
 */
export function composeNotices({ product, files, outputs = {} }) {
  const { packages, problems: packageIssues } = bundledPackages(files);
  const { works, problems: workIssues } = copiedWorks(files);
  const legal = legalFilesBeside(files);
  const problems = [...packageIssues, ...workIssues];

  /** @type {Record<string, string>} */
  const beside = {};
  for (const [output, text] of Object.entries(outputs)) {
    for (const name of namedLegalFiles(text)) {
      const file = legal.find((candidate) => candidate.name === name);
      const folder = dirname(output);
      if (file === undefined) {
        problems.push(`${output} names ${name}, and no bundled file has such a file beside it`);
      } else {
        beside[folder === "." ? name : `${folder}/${name}`] = readFileSync(file.source, "utf8");
      }
    }
  }

  const text = new NoticesText({ product, packages, works, legal }).toString();
  return { text, beside, packages, works, problems };
}
