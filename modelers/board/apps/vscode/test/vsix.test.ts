import { deflateRawSync } from "node:zlib";
import { describe, expect, test } from "vitest";

/**
 * The reader of a packed VSIX that `scripts/check-notices.mjs` stands on: its entries, and what
 * the extension's VSIX must and must not hold.
 */

const NOTICES = "THIRD_PARTY_NOTICES.md";

interface Vsix {
  zipEntries(archive: Buffer): { names: string[]; read(name: string): Buffer };
  vsixProblems(names: readonly string[], manifest: { icon?: string | undefined }): string[];
}

/** The script is untyped JavaScript, loaded by Node and not compiled by Vite. */
async function helpers(): Promise<Vsix> {
  return (await import(
    /* @vite-ignore */ new URL("../scripts/vsix.mjs", import.meta.url).href
  )) as Vsix;
}

/** A zip archive as vsce writes a VSIX: deflated entries, a central directory, no zip64. */
function zip(files: Record<string, { text: string; deflate: boolean }>): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [name, { text, deflate }] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const data = deflate ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(Buffer.byteLength(name), 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(deflate ? 8 : 0, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(Buffer.byteLength(name), 28);
    entry.writeUInt32LE(offset, 42);
    parts.push(local, Buffer.from(name), data);
    directory.push(entry, Buffer.from(name));
    offset += 30 + Buffer.byteLength(name) + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(Buffer.concat(directory).length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...directory, end]);
}

describe("a packed VSIX, as the notices check reads it", () => {
  const PAPERS = [
    "extension.vsixmanifest",
    "extension/package.json",
    "extension/readme.md",
    "extension/changelog.md",
    "extension/LICENSE.txt",
    "extension/icon.png",
    "extension/dist/extension.cjs",
    `extension/dist/${NOTICES}`,
  ];

  test("is read entry by entry, packed or stored", async () => {
    const { zipEntries } = await helpers();
    const text = "# Third-party notices\n".repeat(40);
    const archive = zipEntries(
      zip({
        "extension/package.json": { text: '{"name":"board-modeler"}', deflate: false },
        [`extension/dist/${NOTICES}`]: { text, deflate: true },
      }),
    );
    expect(archive.names).toEqual(["extension/package.json", `extension/dist/${NOTICES}`]);
    expect(archive.read("extension/package.json").toString()).toBe('{"name":"board-modeler"}');
    expect(archive.read(`extension/dist/${NOTICES}`).toString()).toBe(text);
    expect(() => archive.read("extension/src/extension.ts")).toThrow(/holds no/);
    expect(() => zipEntries(Buffer.from("no archive at all, only some text"))).toThrow(
      /not a zip archive/,
    );
  });

  test("has its papers and the icon the manifest names", async () => {
    const { vsixProblems } = await helpers();
    expect(vsixProblems(PAPERS, { icon: "icon.png" })).toEqual([]);
    expect(
      vsixProblems(
        PAPERS.filter((name) => !/changelog|icon|LICENSE/.test(name)),
        { icon: "icon.png" },
      ),
    ).toEqual(["it holds no changelog.md", "it holds no LICENSE.txt", "it holds no icon.png"]);
    expect(
      vsixProblems(
        PAPERS.filter((name) => name !== "extension/icon.png"),
        {},
      ),
    ).toEqual([]);
  });

  test("holds no source, test, tooling, dependency or source map", async () => {
    const { vsixProblems } = await helpers();
    const extra = [
      "extension/src/extension.ts",
      "extension/test/papers.sync.test.ts",
      "extension/scripts/check-notices.mjs",
      "extension/node_modules/esbuild/package.json",
      "extension/dist/webview.js.map",
    ];
    expect(vsixProblems([...PAPERS, ...extra], { icon: "icon.png" })).toEqual(
      extra.map(
        (name) =>
          `it holds ${name.slice("extension/".length)}, which .vscodeignore should leave out`,
      ),
    );
  });
});
