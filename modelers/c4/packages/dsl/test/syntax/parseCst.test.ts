import { describe, expect, it } from "vitest";
import { CstView, kindsOf, parseSound } from "./support/cst.js";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parseCst, printCst } from "../../src/syntax/index.js";
import { cstProblems } from "./support/invariants.js";
import { execFileSync } from "node:child_process";

describe("blocks (R-DSL §2.6)", () => {
  it("opens a block only with `{` as the last token of the logical line", () => {
    const cst = parseSound(
      'workspace {\n    model {\n        a = person "A" {\n        }\n    }\n}\n',
    );
    expect(
      new CstView(cst)
        .statements()
        .map((statement) => [statement.tokens[0]?.value, statement.block?.children.length]),
    ).toEqual([
      ["workspace", 1],
      ["model", 1],
      ["person", 0],
    ]);
  });

  it("puts each block statement's range from its first line's indentation to its `}`", () => {
    const text = "workspace {\n    model {\n    }  \n}";
    const [workspace, model] = new CstView(parseSound(text)).statements();
    expect(workspace?.range).toEqual({ start: 0, end: text.length });
    expect(text.slice(model?.range.start, model?.range.end)).toBe("    model {\n    }  ");
    expect(model?.block?.close).toMatchObject({ indent: "    ", trailing: "  " });
    expect(model?.block?.open).toEqual({ start: 22, end: 23 });
  });

  it.each([
    ['softwareSystem "A"{', ["softwareSystem", "A"]],
    ['softwareSystem "A" "{"', ["softwareSystem", "A"]],
    ["{", []],
  ])("opens a block on %j", (head, values) => {
    const [statement] = new CstView(parseSound(`${head}\n}\n`)).statements();
    expect(statement?.block).toBeDefined();
    expect(statement?.tokens.map((token) => token.value)).toEqual(values);
  });

  it("reads a brace alone on its line as a block without tokens (a dynamic view's parallel sequence)", () => {
    const cst = parseSound("dynamic * {\n    a -> b\n    {\n        b -> c\n    }\n}\n");
    const parallel = new CstView(cst).statements()[2];
    expect(parallel?.tokens).toEqual([]);
    expect(parallel?.block?.children).toHaveLength(1);
  });

  it("closes on a line whose first token is `}`, whatever follows, after an assignment too", () => {
    expect(new CstView(parseSound("a {\n} b c {\n")).statements()[0]?.block?.close.trailing).toBe(
      " b c {",
    );
    expect(new CstView(parseSound('a {\n"}"\n')).statements()[0]?.block).toBeDefined();
    expect(new CstView(parseSound("a {\nx = } y\n")).codes()).toEqual([]);
  });

  it("doesn't close on `}x`", () => {
    const cst = parseSound("a {\n}x\n");
    expect(new CstView(cst).codes()).toEqual(["unclosed-block!"]);
  });

  it("treats `model` without `{` as a one-liner, so the next `}` closes the outer block", () => {
    const cst = parseSound("workspace {\n    model\n    a = person A\n}\n}\n");
    expect(kindsOf(new CstView(cst).statements()[0]?.block?.children ?? [])).toEqual([
      "statement:model",
      "statement:person",
    ]);
    expect(new CstView(cst).codes()).toEqual(["unexpected-close!"]);
  });

  it("rejects a `}` that closes no block and keeps it as a statement", () => {
    const cst = parseSound("person A\n    }\n");
    expect(kindsOf(cst.nodes)).toEqual(["statement:person", "statement:}"]);
    expect(cst.syntaxDiagnostics[0]).toMatchObject({
      code: "unexpected-close",
      severity: "error",
      rejects: true,
      line: 2,
      column: 5,
      endLine: 2,
      endColumn: 6,
      range: { start: 13, end: 14 },
      anchor: "}",
    });
  });

  it("rejects every block left open at the end and still covers every line", () => {
    const text = 'workspace {\n    model {\n        a = person "A"\n';
    const cst = parseSound(text);
    expect(new CstView(cst).codes()).toEqual(["unclosed-block!", "unclosed-block!"]);
    expect(cst.syntaxDiagnostics.map((diagnostic) => diagnostic.anchor)).toEqual([
      "workspace {",
      "model {",
    ]);
    const [workspace, model] = new CstView(cst).statements();
    expect(workspace?.block?.close.range).toEqual({ start: text.length - 1, end: text.length - 1 });
    expect(model?.range.end).toBe(text.length - 1);
  });

  it("rejects an unclosed block whose head is its last line", () => {
    const cst = parseSound("workspace {");
    expect(new CstView(cst).codes()).toEqual(["unclosed-block!"]);
    expect(new CstView(cst).statements()[0]?.range).toEqual({ start: 0, end: 11 });
  });

  it("keeps blank and comment lines inside the block that holds them", () => {
    const cst = parseSound("a {\n\n    // c\n    /* d */\n}\n");
    expect(kindsOf(new CstView(cst).statements()[0]?.block?.children ?? [])).toEqual([
      "blank",
      "lineComment",
      "blockComment",
    ]);
  });
});

describe("inline scripts (R-DSL §8.5)", () => {
  it("keeps an inline script verbatim up to the first line that, trimmed, is `}`", () => {
    const text =
      'workspace {\n    !script groovy {\n        if (x) { y() }\n        // dropped by Structurizr\n\n        z = "}"\n    }\n}\n';
    const cst = parseSound(text);
    const [script] = new CstView(cst).statements()[0]?.block?.children ?? [];
    expect(script).toMatchObject({ kind: "raw", directive: "!script" });
    expect(text.slice(script?.range.start, script?.range.end)).toBe(
      text.slice(12, text.lastIndexOf("    }") + 5),
    );
    expect(new CstView(cst).codes()).toEqual([]);
  });

  it("ends the script at an indented `}` of the script's own code, as Structurizr does", () => {
    const cst = parseSound("!script javascript {\n    if (x) {\n    }\n}\n");
    expect(kindsOf(cst.nodes)).toEqual(["raw", "statement:}"]);
    expect(new CstView(cst).codes()).toEqual(["unexpected-close!"]);
  });

  it.each(["!script KOTLIN {", "!SCRIPT ruby {", "s = !script groovy {"])(
    "reads %j as an inline script",
    (head) => {
      expect(kindsOf(parseSound(`${head}\n    x\n}\n`).nodes)).toEqual(["raw"]);
    },
  );

  it.each(["!script test.groovy {", "!script groovy", "!script python {"])(
    "reads %j as a statement",
    (head) => {
      const cst = parseSound(`${head}\n    name value\n}\n`);
      expect(kindsOf(cst.nodes)[0]).toBe("statement:!script");
    },
  );

  it("reads a `!plugin` block as statements, a `!script` inside it as a parameter", () => {
    const cst = parseSound("!plugin com.example.Plugin {\n    !script groovy {\n    }\n}\n");
    expect(new CstView(cst).nodes().map((node) => node.kind)).toEqual(["statement", "statement"]);
  });

  it("reads an inline script whose opening line carries a trailing comment, noting the comment", () => {
    const cst = parseSound("!script groovy { // seeds the model\n    if (x) {\n}\n");
    expect(kindsOf(cst.nodes)).toEqual(["raw"]);
    expect(new CstView(cst).codes()).toEqual(["structurizr-rejects"]);
  });

  it("rejects an inline script that never closes", () => {
    const cst = parseSound("workspace {\n    !script groovy {\n        x\n");
    expect(new CstView(cst).codes()).toEqual(["unclosed-block!", "unclosed-block!"]);
    expect(kindsOf(new CstView(cst).statements()[0]?.block?.children ?? [])).toEqual(["raw"]);
  });
});

describe("comments (R-DSL §2.3 and the quirks of §17)", () => {
  it.each([
    ["// a comment", "lineComment"],
    ["    # a comment", "lineComment"],
    ["#comment", "lineComment"],
    ["/* one line */", "blockComment"],
    ["  /**/", "blockComment"],
    ["/*/", "blockComment"],
  ])("reads %j as a %s", (text, kind) => {
    expect(kindsOf(parseSound(text).nodes)).toEqual([kind]);
  });

  it("reads `#` inside a line as text", () => {
    const [statement] = new CstView(parseSound("background #ffffff")).statements();
    expect(statement?.tokens.map((token) => token.value)).toEqual(["background", "#ffffff"]);
  });

  it("reads a block comment over several lines as one node", () => {
    const text = "workspace {\n    /*\n      a = person A\n      }\n    */\n}\n";
    const cst = parseSound(text);
    const children = new CstView(cst).statements()[0]?.block?.children ?? [];
    expect(kindsOf(children)).toEqual(["blockComment"]);
    expect(text.slice(children[0]?.range.start, children[0]?.range.end)).toBe(
      "    /*\n      a = person A\n      }\n    */",
    );
  });

  it("opens a comment that never closes on `/* a */ b = …`", () => {
    const cst = parseSound('/* a */ b = softwareSystem "B"\nworkspace {\n}\n');
    expect(kindsOf(cst.nodes)).toEqual(["blockComment"]);
    expect(new CstView(cst).codes()).toEqual(["unterminated-comment!"]);
  });

  it("doesn't close on `end */ b = …`", () => {
    const cst = parseSound("/*\nend */ b = x\n*/\nperson A\n");
    expect(kindsOf(cst.nodes)).toEqual(["blockComment", "statement:person"]);
  });

  it("doesn't close on a whole-line comment that ends in `*/`", () => {
    const cst = parseSound("/*\n// end */\n*/\nperson A\n");
    expect(kindsOf(cst.nodes)).toEqual(["blockComment", "statement:person"]);
  });

  it("nests a block comment opened inside another one", () => {
    const cst = parseSound("/*\n/* inner\n*/\nstill a comment\n*/\nperson A\n");
    expect(kindsOf(cst.nodes)).toEqual(["blockComment", "statement:person"]);
    expect(cst.nodes[0]?.range).toEqual({ start: 0, end: 33 });
  });

  it("doesn't nest a one-line block comment inside another one", () => {
    const cst = parseSound("/*\n/* inner */\n*/\nperson A\n");
    expect(kindsOf(cst.nodes)).toEqual(["blockComment", "statement:person"]);
  });

  it("opens a block comment after an assignment, as the reference does", () => {
    const cst = parseSound("x = /* note\nperson A\n*/\n");
    expect(kindsOf(cst.nodes)).toEqual(["blockComment"]);
  });

  it("notes an identifier Structurizr checks inside a block comment", () => {
    const cst = parseSound("/*\nfoo.bar = x\n*/\n");
    expect(new CstView(cst).codes()).toEqual(["structurizr-rejects"]);
    expect(cst.syntaxDiagnostics[0]?.message).toContain("“foo.bar”");
    expect(new CstView(parseSound("/*\nfoo_bar-1 = x\n*/\n")).codes()).toEqual([]);
  });

  it.each([
    ['x = softwareSystem "A" // the shop', ["softwareSystem", "A"], "// the shop"],
    ['x = softwareSystem "A" /* c */', ["softwareSystem", "A"], "/* c */"],
    ['softwareSystem "A" /* open', ["softwareSystem", "A"], "/* open"],
  ])(
    "reads the trailing comment of %j apart, as Structurizr rejects it",
    (text, values, comment) => {
      const cst = parseSound(text);
      const [statement] = new CstView(cst).statements();
      expect(statement?.tokens.map((token) => token.value)).toEqual(values);
      const range = statement?.trailingComment;
      expect(range && text.slice(range.start, range.end)).toBe(comment);
      expect(new CstView(cst).codes()).toEqual(["structurizr-rejects"]);
      expect(cst.syntaxDiagnostics[0]?.rejects).toBe(false);
    },
  );

  it("opens the block of a statement whose `{` a trailing comment follows", () => {
    const cst = parseSound('s = softwareSystem "A" { // the shop\n    c = container "C"\n}\n');
    const [statement] = new CstView(cst).statements();
    expect(statement?.block?.children).toHaveLength(1);
    expect(statement?.trailingComment).toBeDefined();
    expect(new CstView(cst).codes()).toEqual(["structurizr-rejects"]);
  });

  it("runs a trailing comment to the end of the line, a `{` after it included", () => {
    const text = 's = softwareSystem "A" {\n    tags "t" // c {\n}\n';
    const cst = parseSound(text);
    const [system, tags] = new CstView(cst).statements();
    expect(system?.block?.children).toHaveLength(1);
    expect(tags?.block).toBeUndefined();
    const range = tags?.trailingComment;
    expect(range && text.slice(range.start, range.end)).toBe("// c {");
    expect(new CstView(cst).codes()).toEqual(["structurizr-rejects"]);
  });

  it("reads a quoted `//` as a value", () => {
    const [statement] = new CstView(parseSound('url "//example.com"')).statements();
    expect(statement?.trailingComment).toBeUndefined();
    expect(statement?.tokens[1]?.value).toBe("//example.com");
  });

  it("keeps the text after a closing brace, comment or not", () => {
    const cst = parseSound("workspace {\n}   // done\n");
    expect(new CstView(cst).statements()[0]?.block?.close).toEqual({
      range: { start: 12, end: 23 },
      indent: "",
      trailing: "   // done",
    });
    expect(new CstView(cst).codes()).toEqual([]);
  });
});

const FIXTURES = join(import.meta.dirname, "..", "fixtures", "structurizr");

/** The one fixture Structurizr tests in another encoding; every other one is UTF-8. */
const LATIN_1 = new Set(["iso-8859.dsl"]);

function dslFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return dslFiles(path);
    }
    return entry.name.endsWith(".dsl") ? [path] : [];
  });
}

const FILES = dslFiles(FIXTURES)
  .map((path) => relative(FIXTURES, path))
  .sort();

function read(file: string): { bytes: Buffer; text: string; encoding: BufferEncoding } {
  const bytes = readFileSync(join(FIXTURES, file));
  const encoding: BufferEncoding = LATIN_1.has(file) ? "latin1" : "utf8";
  return { bytes, text: bytes.toString(encoding), encoding };
}

describe("the vendored Structurizr fixtures", () => {
  it("are all 107 .dsl files of structurizr-dsl/src/test/resources/dsl at e3a736a9", () => {
    expect(FILES).toHaveLength(107);
    expect(FILES).toContain("big-bank-plc.dsl");
    expect(FILES).toContain("big-bank-plc/model/internet-banking-system/details.dsl");
  });

  it.each(FILES)("%s prints back byte for byte", (file) => {
    const { bytes, text, encoding } = read(file);
    expect(Buffer.from(printCst(parseCst(text)), encoding).equals(bytes)).toBe(true);
  });

  it.each(FILES)("%s parses into a sound tree", (file) => {
    const { text } = read(file);
    expect(cstProblems(text, parseCst(text))).toEqual([]);
  });

  it.each(FILES)("%s prints back from a copy of its tree, too", (file) => {
    const { text } = read(file);
    expect(printCst(structuredClone(parseCst(text))) === text).toBe(true);
  });

  it("reads the BOM fixture's byte order mark as such", () => {
    const cst = parseCst(read("workspace-with-bom.dsl").text);
    expect(cst.bom).toBe(true);
    expect(cst.nodes[0]?.kind).toBe("statement");
  });

  it("flags a syntax error only in multi-line-with-error.dsl, whose trailing comment Structurizr refuses", () => {
    const withErrors = FILES.filter((file) =>
      parseCst(read(file).text).syntaxDiagnostics.some(
        (diagnostic) => diagnostic.severity === "error",
      ),
    );
    expect(withErrors).toEqual(["multi-line-with-error.dsl"]);
  });
});

const MUTATIONS = 10_000;
const BATCHES = 10;

function dslTexts(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        return dslTexts(path);
      }
      return entry.name.endsWith(".dsl") ? [readFileSync(path, "utf8")] : [];
    });
}

const TEXTS = dslTexts(FIXTURES);

/** mulberry32: a seeded generator, so a failing mutation reproduces from its seed. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const INSERTS = [
  "{",
  "}",
  '"',
  "\\",
  '"""',
  "\u0000",
  "\n",
  "\r\n",
  "\r",
  "/*",
  "*/",
  "//",
  " {",
  "\uFEFF",
  " ",
  "\\\n",
];

type Mutation = (text: string, random: () => number) => string;

function at(text: string, random: () => number): number {
  return Math.floor(random() * (text.length + 1));
}

function linesOf(text: string): string[] {
  return text.split("\n");
}

const MUTATORS: readonly Mutation[] = [
  (text, random) => text.slice(0, at(text, random)),
  (text, random) => {
    const start = at(text, random);
    const copy = text.slice(start, start + Math.floor(random() * 200));
    const where = at(text, random);
    return text.slice(0, where) + copy + text.slice(where);
  },
  (text, random) => {
    const where = at(text, random);
    return text.slice(0, where) + text.slice(where + 1);
  },
  (text, random) => {
    const lines = linesOf(text);
    const first = Math.floor(random() * lines.length);
    const second = Math.floor(random() * lines.length);
    [lines[first], lines[second]] = [lines[second] ?? "", lines[first] ?? ""];
    return lines.join("\n");
  },
  (text, random) => {
    const where = at(text, random);
    const insert = INSERTS[Math.floor(random() * INSERTS.length)] ?? "{";
    return text.slice(0, where) + insert + text.slice(where);
  },
  (text, random) => {
    const lines = linesOf(text);
    const where = Math.floor(random() * lines.length);
    lines[where] = `${lines[where] ?? ""}${INSERTS[Math.floor(random() * INSERTS.length)] ?? "\\"}`;
    return lines.join("\n");
  },
];

function mutate(seed: number): string {
  const random = generator(seed);
  let text = TEXTS[Math.floor(random() * TEXTS.length)] ?? "";
  const count = 1 + Math.floor(random() * 4);
  for (let step = 0; step < count; step += 1) {
    const mutator = MUTATORS[Math.floor(random() * MUTATORS.length)] ?? MUTATORS[0];
    text = mutator ? mutator(text, random) : text;
  }
  return text;
}

function check(seed: number): { failure: string | undefined; diagnosed: boolean } {
  const text = mutate(seed);
  try {
    const cst = parseCst(text);
    const problems = cstProblems(text, cst);
    return {
      failure: problems.length > 0 ? `seed ${seed}: ${problems.slice(0, 3).join("; ")}` : undefined,
      diagnosed: cst.syntaxDiagnostics.length > 0,
    };
  } catch (error) {
    return { failure: `seed ${seed}: throws ${String(error)}`, diagnosed: false };
  }
}

describe(`${MUTATIONS} seeded mutations of the fixtures`, () => {
  const perBatch = MUTATIONS / BATCHES;
  it.each(Array.from({ length: BATCHES }, (_, batch) => batch))(
    "batch %i: parses without throwing, prints back byte for byte, covers every line once",
    (batch) => {
      const failures: string[] = [];
      let diagnosed = 0;
      for (let seed = batch * perBatch + 1; seed <= (batch + 1) * perBatch; seed += 1) {
        const outcome = check(seed);
        if (outcome.failure) {
          failures.push(outcome.failure);
        }
        diagnosed += outcome.diagnosed ? 1 : 0;
      }
      expect(failures.slice(0, 5)).toEqual([]);
      // Most mutations break the structure; if they stopped doing so, the fuzz would test little.
      expect(diagnosed).toBeGreaterThan(perBatch / 4);
    },
    20_000,
  );
});

const ORDINARY = readFileSync(
  new URL("../fixtures/structurizr/big-bank-plc.dsl", import.meta.url),
  "utf8",
);

/**
 * How many times as long as an ordinary text of the same length a hostile one may take. Measured
 * against the same parser on the same machine, the guard holds on a CI runner several times slower
 * than the laptop it was measured on: there the slowest cases (10 000 unclosed blocks, closing
 * braces or nested blocks) take 10 to 14 times as long, up to 23 on slower cores.
 */
const MAX_SLOWDOWN = 60;

/** The vendored Big Bank plc example, repeated and cut to `length` characters. */
function ordinaryText(length: number): string {
  return ORDINARY.repeat(Math.ceil(length / ORDINARY.length)).slice(0, length);
}

function roundTrip(text: string): number {
  const started = performance.now();
  const printed = printCst(parseCst(text));
  const elapsed = performance.now() - started;
  expect(printed === text).toBe(true);
  return elapsed;
}

/**
 * The fastest of five round trips of `text` and of an ordinary text as long, in turns, so a
 * garbage collection, a cold JIT or a busy machine doesn't decide the verdict.
 */
function fastestRoundTrips(text: string): { readonly hostile: number; readonly ordinary: number } {
  const ordinary = ordinaryText(text.length);
  let fastest = { hostile: Number.POSITIVE_INFINITY, ordinary: Number.POSITIVE_INFINITY };
  for (let run = 0; run < 5; run += 1) {
    fastest = {
      hostile: Math.min(fastest.hostile, roundTrip(text)),
      ordinary: Math.min(fastest.ordinary, roundTrip(ordinary)),
    };
  }
  return fastest;
}

describe("linear time on hostile input (ReDoS guards)", () => {
  it.each([
    ["100 000 spaces", " ".repeat(100_000)],
    ["a statement with 100 000 spaces inside", `person${" ".repeat(100_000)}"A"`],
    ["10 000 quotes in a row", '"'.repeat(10_000)],
    ["10 000 escaped quotes", `person "${'\\"'.repeat(10_000)}`],
    ["10 000 quoted tokens", '"x" '.repeat(10_000)],
    ["10 000 text block markers on one line", '"""'.repeat(10_000)],
    ["a text block over 10 000 lines", `description """\n${"    line\n".repeat(10_000)}    """\n`],
    ["10 000 unclosed text block lines", `description """\n${'"\n'.repeat(10_000)}`],
    ["20 000 continued lines", "a \\\n".repeat(20_000)],
    ["10 000 nested blocks", `${"a {\n".repeat(10_000)}${"}\n".repeat(10_000)}`],
    ["10 000 unclosed blocks", "a {\n".repeat(10_000)],
    ["10 000 nested block comments", `${"/*\n".repeat(10_000)}${"*/\n".repeat(10_000)}`],
    ["10 000 substitutions", "${A".repeat(10_000)],
    ["10 000 closing braces", "}\n".repeat(10_000)],
  ])(
    `reads %s in at most ${MAX_SLOWDOWN} times the time of an ordinary text as long`,
    (_name, text) => {
      const { hostile, ordinary } = fastestRoundTrips(text);
      expect(
        hostile / ordinary,
        `${hostile.toFixed(1)} ms against ${ordinary.toFixed(1)} ms for an ordinary text`,
      ).toBeLessThan(MAX_SLOWDOWN);
    },
    60_000,
  );
});

/*
 * The fixtures pin bytes: CRLF, a lone CR and a byte order mark are what some tests are about.
 * With `core.autocrlf=input` git would turn CRLF into LF on commit, so `.gitattributes` marks every
 * `.dsl` file under a package's tests `-text`, and the vendored Structurizr fixtures vendored.
 */
const MODELER = resolve(import.meta.dirname, "..", "..", "..", "..");
const VENDORED = "packages/dsl/test/fixtures/structurizr/";

function testFixtures(): string[] {
  const packages = join(MODELER, "packages");
  return readdirSync(packages).flatMap((name) => {
    const tests = join(packages, name, "test");
    let files: string[];
    try {
      files = readdirSync(tests, { recursive: true, encoding: "utf8" });
    } catch {
      return [];
    }
    return files
      .filter((file) => file.endsWith(".dsl"))
      .map((file) => relative(MODELER, join(tests, file)).split("\\").join("/"));
  });
}

function holdsBytesGitWouldChange(file: string): boolean {
  const bytes = readFileSync(join(MODELER, file));
  return bytes.includes(0x0d) || (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf);
}

/** `git check-attr` per file and attribute, as git applies `.gitattributes` itself. */
function attributes(files: readonly string[], names: readonly string[]): Map<string, string> {
  const output = execFileSync("git", ["check-attr", ...names, "--", ...files], {
    cwd: MODELER,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  const found = new Map<string, string>();
  for (const line of output.split("\n")) {
    const match = /^(.*): ([^:]+): (.*)$/.exec(line);
    if (match) found.set(`${match[1]} ${match[2]}`, match[3] ?? "");
  }
  return found;
}

describe("the test fixtures' bytes", () => {
  const fixtures = testFixtures();

  it("include the CRLF and byte order mark fixtures this rule is for", () => {
    const special = fixtures.filter(holdsBytesGitWouldChange);
    expect(special).toEqual(
      expect.arrayContaining([
        "packages/dsl/test/edit/golden/create-tabs-crlf.after.dsl",
        "packages/dsl/test/fixtures/structurizr/workspace-with-bom.dsl",
        "packages/renderer/test/browser/fixtures/bookshop.loose.dsl",
      ]),
    );
  });

  it("are never normalised by git: every .dsl file under a package's tests is -text", () => {
    const found = attributes(fixtures, ["text"]);
    expect(fixtures.filter((file) => found.get(`${file} text`) !== "unset")).toEqual([]);
  });

  it("mark the vendored Structurizr fixtures, and only those, as vendored", () => {
    const found = attributes(fixtures, ["linguist-vendored"]);
    const vendored = fixtures.filter((file) => found.get(`${file} linguist-vendored`) === "set");
    expect(vendored).toEqual(fixtures.filter((file) => file.startsWith(VENDORED)));
    expect(vendored.length).toBeGreaterThan(100);
  });
});
