import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  bundledPackages,
  copiedWorks,
  namedLegalFiles,
  NOTICES_FILE,
  SHIPPED_LICENCES,
} from "./notices.mjs";

/**
 * Whether the notices of a build are whole, read from the build itself. It fails for three
 * reasons: a built script or sheet names a licence file the build does not hold (C4's layout
 * engine names `dagre.esm.js.LEGAL.txt`), a package that is in the build or a work that is
 * copied into one of its sources has no section in the notices, or something in it is under a
 * licence the suite does not ship.
 *
 * Which packages and which copied works are in the build is evidence the caller brings, and
 * never the notices themselves: the source maps of a web build (`sourceMapSources`), or the
 * files of a build measured again.
 */

const BUILT_TEXT = /\.(?:[cm]?js|css)$/;
const SECTION = /^## (.+?)(?: (\d\S*))? \((.+)\)$/;
const FENCE = /^(`{3,})/;

/**
 * @typedef {import("./notices.mjs").BundledPackage} BundledPackage
 * @typedef {Pick<import("./notices.mjs").CopiedWork, "name" | "licence">} HeldWork
 * @typedef {{
 *   name: string,
 *   version: string | undefined,
 *   licence: string,
 *   quoted: boolean,
 *   members: string[],
 * }} NoticesSection one `## name version (licence)` of the notices: whether it quotes a text,
 *   and the names it lists (the workspaces of the suite)
 */

/** The sections of a notices file, headings inside a quoted text left out. */
class SectionReader {
  /** @type {NoticesSection[]} */
  sections = [];
  /** @type {string | undefined} */
  #fence;

  /** @param {string} notices */
  constructor(notices) {
    for (const line of notices.split("\n")) this.#read(line);
  }

  #read(/** @type {string} */ line) {
    const current = this.sections[this.sections.length - 1];
    const marks = FENCE.exec(line)?.[1];
    if (this.#fence !== undefined) {
      if (line === this.#fence) this.#fence = undefined;
    } else if (marks !== undefined) {
      this.#fence = marks;
      if (current !== undefined) current.quoted = true;
    } else {
      const heading = SECTION.exec(line);
      const member = /^- `([^`]+)`$/.exec(line)?.[1];
      if (heading !== null) {
        const [, name = "", version, licence = ""] = heading;
        this.sections.push({ name, version, licence, quoted: false, members: [] });
      } else if (member !== undefined && current !== undefined) {
        current.members.push(member);
      }
    }
  }
}

/** The notices of a build, held against what is in it. */
class NoticesCheck {
  #build;
  #sections;

  /** @param {Parameters<typeof noticesProblems>[0]} build */
  constructor(build) {
    this.#build = build;
    this.#sections = noticesSections(build.notices ?? "");
  }

  /** @returns {string[]} */
  problems() {
    const { notices, bundled, works = [] } = this.#build;
    const missing = this.#missingLegalFiles();
    if (notices === undefined || notices.trim() === "") {
      return [...missing, "the build holds no third-party notices"];
    }
    return [
      ...missing,
      ...(this.#sections.length === 0 ? ["the third-party notices have no section"] : []),
      ...this.#sections.flatMap((section) => this.#sectionProblems(section)),
      ...bundled.flatMap((entry) => this.#packageProblems(entry)),
      ...works.flatMap((work) => this.#workProblems(work)),
    ];
  }

  #missingLegalFiles() {
    const { texts, names } = this.#build;
    return Object.entries(texts).flatMap(([path, text]) => {
      const folder = path.slice(0, path.lastIndexOf("/") + 1);
      return namedLegalFiles(text)
        .filter((name) => !names.includes(`${folder}${name}`))
        .map(
          (name) =>
            `${path} names the licence file ${name}, and the build holds no ${folder}${name}`,
        );
    });
  }

  #sectionProblems(/** @type {NoticesSection} */ { name, version, licence, quoted }) {
    const label = version === undefined ? name : `${name} ${version}`;
    const problems = [];
    if (!licence.split(", ").every((one) => SHIPPED_LICENCES.includes(one))) {
      problems.push(
        `the notices list ${label} under ${licence}, which the suite does not ship ` +
          `(${SHIPPED_LICENCES.join(", ")})`,
      );
    }
    if (!quoted) problems.push(`the notices quote no licence text for ${label}`);
    return problems;
  }

  #packageProblems(/** @type {BundledPackage} */ { name, version, suite, declared, licence }) {
    if (suite) {
      return this.#sections.some(({ members }) => members.includes(name))
        ? []
        : [`${name}, a workspace of the suite, is in the build and the notices do not name it`];
    }
    const label = `${name} ${version}`;
    const problems = [];
    if (licence === undefined) {
      problems.push(
        `${label} is in the build under ${declared ?? "no licence its manifest names"}, ` +
          `which the suite does not ship (${SHIPPED_LICENCES.join(", ")})`,
      );
    }
    const section = this.#sectionOf(name, version);
    if (section === undefined) {
      problems.push(`${label} is in the build and the notices have no section for it`);
    } else if (licence !== undefined && section.licence !== licence) {
      problems.push(`${label} is under ${licence}, and the notices say ${section.licence}`);
    }
    return problems;
  }

  // A copied work has no version of its own: its section is `## name (licence)`.
  #workProblems(/** @type {HeldWork} */ { name, licence }) {
    const section = this.#sectionOf(name, undefined);
    if (section === undefined) {
      return [
        `${name} is copied into a source of the build and the notices have no section for it`,
      ];
    }
    return section.licence === licence
      ? []
      : [`${name} is under ${licence}, and the notices say ${section.licence}`];
  }

  /**
   * @param {string} name
   * @param {string | undefined} version
   */
  #sectionOf(name, version) {
    return this.#sections.find((entry) => entry.name === name && entry.version === version);
  }
}

/** The output folder of a build. */
class BuildFolder {
  #directory;

  /** @param {string} directory */
  constructor(directory) {
    this.#directory = directory;
    /** @type {readonly string[]} every file, as a path from the folder with forward slashes */
    this.names = this.#filesBelow(directory, "");
  }

  read(/** @type {string} */ name) {
    return readFileSync(join(this.#directory, name), "utf8");
  }

  /** @returns {Record<string, string>} the built scripts and sheets by their path */
  get texts() {
    return Object.fromEntries(
      this.names.filter((name) => BUILT_TEXT.test(name)).map((name) => [name, this.read(name)]),
    );
  }

  /** @returns {string[]} */
  get sourceMapSources() {
    /** @type {Set<string>} */
    const sources = new Set();
    for (const path of this.names.filter((name) => name.endsWith(".map"))) {
      const map = JSON.parse(this.read(path));
      const root = typeof map.sourceRoot === "string" ? map.sourceRoot : "";
      for (const source of Array.isArray(map.sources) ? map.sources : []) {
        if (typeof source === "string") {
          sources.add(resolve(dirname(join(this.#directory, path)), root, source));
        }
      }
    }
    return [...sources];
  }

  /**
   * @param {string} directory
   * @param {string} prefix
   * @returns {string[]}
   */
  #filesBelow(directory, prefix) {
    return readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .flatMap((entry) =>
        entry.isDirectory()
          ? this.#filesBelow(join(directory, entry.name), `${prefix}${entry.name}/`)
          : [`${prefix}${entry.name}`],
      );
  }
}

/**
 * @param {string} notices
 * @returns {NoticesSection[]} the sections of a notices file, headings inside a quoted text left out
 */
export function noticesSections(notices) {
  return new SectionReader(notices).sections;
}

/**
 * What is wrong with the notices of a build, as a function of its files.
 *
 * @param {{
 *   notices: string | undefined,
 *   texts: Readonly<Record<string, string>>,
 *   names: readonly string[],
 *   bundled: readonly BundledPackage[],
 *   works?: readonly HeldWork[] | undefined,
 * }} build the notices file's text, the built scripts and sheets by their path in the build,
 *   every file of the build by its path, and the packages that are in the build and the works
 *   that are copied into its sources, both by evidence other than the notices
 * @returns {string[]}
 */
export function noticesProblems(build) {
  return new NoticesCheck(build).problems();
}

/**
 * The files the source maps of a build name: evidence of what was bundled that no notices
 * generator wrote. Only for a build that still lies where it was built, since a map names its
 * sources by relative path. A source need not be on disk for its path to name its package: a
 * package that ships a map of its own (dagre) is named by sources it does not ship.
 *
 * @param {string} directory
 * @returns {string[]} absolute paths
 */
export function sourceMapSources(directory) {
  return new BuildFolder(directory).sourceMapSources;
}

/**
 * Checks the notices of a build on disk.
 *
 * A source map names scripts only. So a check that reads the maps holds no package that brings
 * only a sheet or a font, and no work that is copied into a sheet: those are held where the
 * build is made, and by a caller that measured the build again.
 *
 * @param {string} directory the build's output folder
 * @param {{
 *   fileName?: string | undefined,
 *   bundled?: readonly BundledPackage[] | undefined,
 *   works?: readonly HeldWork[] | undefined,
 * }} [options] the notices file's name at the root of the build, and the packages in the build
 *   and the works copied into its sources where the caller measured them; without them each is
 *   read from the build's source maps
 * @returns {{ problems: string[], held: number, works: number, sections: number }} what is
 *   wrong, how many bundled packages and how many copied works were held against the notices,
 *   and how many sections the notices have
 */
export function checkBuildNotices(directory, { fileName = NOTICES_FILE, bundled, works } = {}) {
  if (!existsSync(directory)) {
    return { problems: [`there is no build at ${directory}`], held: 0, works: 0, sections: 0 };
  }
  const build = new BuildFolder(directory);
  const { names, texts } = build;
  const notices = names.includes(fileName) ? build.read(fileName) : undefined;
  const sources = bundled === undefined || works === undefined ? build.sourceMapSources : [];
  const evidence = bundled ?? bundledPackages(sources).packages;
  const copied = works ?? copiedWorks(sources).works.map(({ work }) => work);
  const problems = noticesProblems({ notices, texts, names, bundled: evidence, works: copied });
  if (evidence.filter(({ suite }) => !suite).length === 0) {
    problems.push(
      "nothing says which packages are in this build: it has no source map that names a file " +
        "on disk, and its caller measured none",
    );
  }
  return {
    problems,
    held: evidence.length,
    works: copied.length,
    sections: notices === undefined ? 0 : noticesSections(notices).length,
  };
}
