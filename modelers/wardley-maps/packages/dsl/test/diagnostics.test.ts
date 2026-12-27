import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PARSE_DIAGNOSTIC_CODES,
  parseDSLWithDiagnostics,
  type ParseDiagnostic,
  type ParseDiagnosticCode,
} from "../src/index.js";
import { generateMapText } from "./support/generated-maps.js";
import { collectParserTestFixtures } from "./support/test-fixtures.js";

type Finding = readonly [line: number, code: ParseDiagnosticCode, message: string];
type Site = readonly [site: string, text: string, findings: readonly Finding[]];

const map = (...lines: string[]): string => ["title T", ...lines].join("\n");
const NOT_UNDERSTOOD = "Line not understood: kept as written";
const notUnderstood = (line: string): Site => [
  `a "${line.split(" ")[0]}" line it cannot read`,
  map(line),
  [[2, "line-unreadable", NOT_UNDERSTOOD]],
];

/** One map per place in the parser that reports a finding, with everything the map reports. */
const SITES: readonly Site[] = [
  [
    "an unknown keyword",
    map("compnent X [0.5, 0.5]"),
    [[2, "statement-unknown", 'Unknown statement "compnent"']],
  ],
  notUnderstood("anchor User"),
  notUnderstood("component Kettle"),
  notUnderstood("market Kettle"),
  notUnderstood("note Hello"),
  notUnderstood("pipeline [0.2, 0.6]"),
  notUnderstood("evolve Kettle"),
  notUnderstood("style fancy"),
  notUnderstood("size 100"),
  notUnderstood("annotation 99999999999999999999 [0.5, 0.5] Risk"),
  [
    "an annotation with an empty position",
    map("annotation 1 [[]] Risk"),
    [[2, "line-unreadable", NOT_UNDERSTOOD]],
  ],
  notUnderstood("line [0.1, 0.2]"),
  notUnderstood("pioneers [0.1, 0.2]"),
  notUnderstood("url Docs"),
  notUnderstood("accelerator Speed"),
  notUnderstood("submap Billing"),
  [
    "a link without a name",
    map("A ->"),
    [[2, "link-name-missing", "Link needs a name on both sides"]],
  ],
  [
    "a flow without a direction",
    map("A +'5' B"),
    [[2, "flow-direction-missing", `Flow +'5' has no direction: add ">", "<" or "<>"`]],
  ],
  [
    "an unreadable pipeline range",
    map("component Kettle [0.5, 0.5]", "pipeline Kettle [0.2.1, 0.5]"),
    [[3, "number-unreadable", 'Unreadable number in "[0.2.1, 0.5]": ignored']],
  ],
  [
    "an unreadable annotation position",
    map("annotation 1 [[0.5, 0.5], [0.4.1, 0.2]] Risk"),
    [[2, "number-unreadable", 'Unreadable number in "[0.4.1, 0.2]": ignored']],
  ],
  [
    "an unreadable drawing point",
    map("line [[0.1, 0.2], [0.3, 0.4], [0.5.5, 0.6]]"),
    [[2, "number-unreadable", 'Unreadable number in "[0.5.5, 0.6]": ignored']],
  ],
  [
    "an unreadable pipeline height",
    map("pipeline Options [0.2, 0.6] (y 0.4.1)"),
    [[2, "number-unreadable", 'Unreadable number in "(y 0.4.1)": ignored']],
  ],
  [
    "an unreadable label offset",
    map("component Kettle [0.5, 0.5] label [1.2.3, 4]"),
    [[2, "number-unreadable", 'Unreadable number in "label [1.2.3, 4]": ignored']],
  ],
  [
    "an unreadable evolve label offset",
    map("component Kettle [0.5, 0.5]", "evolve Kettle 0.8 label [1.2.3, 4]"),
    [[3, "number-unreadable", 'Unreadable number in "label [1.2.3, 4]": ignored']],
  ],
  [
    "a link to a name nothing declares",
    map("component A [0.5, 0.5]", "A -> Ghost"),
    [[3, "link-element-not-found", 'Link: "Ghost" not found']],
  ],
  [
    "a link from a name nothing declares",
    map("component B [0.5, 0.5]", "Ghost -> B"),
    [[3, "link-element-not-found", 'Link: "Ghost" not found']],
  ],
  [
    "a link read as its keyword's statement",
    "component Title Search [0.6, 0.4]\nTitle Search +> Ghost",
    [[2, "keyword-link-element-not-found", 'Link: "Ghost" not found; read as a "title" statement']],
  ],
  [
    "an evolve of a component nothing declares",
    map("evolve Ghost 0.8"),
    [[2, "evolve-component-not-found", 'evolve: component "Ghost" not found']],
  ],
  [
    "an evolve with a method in its name",
    map("component Kettle [0.5, 0.5]", "evolve Kettle (build) 0.8"),
    [
      [
        3,
        "evolve-component-not-found",
        'evolve: component "Kettle (build)" not found; for component "Kettle", write "(build)" after the target',
      ],
    ],
  ],
  [
    "a method on a component nothing declares",
    map("buy Ghost"),
    [[2, "method-component-not-found", 'buy: component "Ghost" not found']],
  ],
  [
    "a url reference without its definition",
    map("component Kettle [0.5, 0.5] url(Docs)"),
    [
      [
        2,
        "url-reference-not-found",
        'url(Docs) has no matching "url Docs [address]" line: ignored',
      ],
    ],
  ],
  [
    "a repeated name",
    map("component X [0.5, 0.5]", "component X [0.5, 0.6]"),
    [[3, "name-duplicate", 'Duplicate name "X": renamed to "X 2"; links bind to the first "X"']],
  ],
  [
    "a pipeline child that repeats a name",
    map("component Solar [0.5, 0.5]", "pipeline P {", "component Solar [0.4]", "}"),
    [
      [
        4,
        "name-duplicate",
        'Duplicate name "Solar": renamed to "Solar 2"; links bind to the first "Solar"',
      ],
    ],
  ],
  [
    "a name of only line breaks",
    map("component \\n [0.5, 0.5]"),
    [[2, "name-empty", 'Name "\\n" has only line breaks: renamed to "Component"']],
  ],
  [
    "a pipeline name of only line breaks",
    map("pipeline \\n [0.2, 0.6]"),
    [[2, "name-empty", 'Name "\\n" has only line breaks: renamed to "Pipeline"']],
  ],
  [
    "a name with a leading brace",
    map("component {Kettle [0.5, 0.5]"),
    [
      [
        2,
        "name-reserved-text-escaped",
        'Name "{Kettle" renamed to "｛Kettle", because a name cannot hold link operators ("->", "+>", "+<", "+\'"), comment markers or a leading "{"',
      ],
    ],
  ],
  [
    "a pipeline name with a leading brace",
    map("pipeline {Kettle [0.2, 0.6]"),
    [
      [
        2,
        "name-reserved-text-escaped",
        'Name "{Kettle" renamed to "｛Kettle", because a name cannot hold link operators ("->", "+>", "+<", "+\'"), comment markers or a leading "{"',
      ],
    ],
  ],
  [
    "a comment marker a flow value elsewhere protects",
    map("evolution a +'x->y//z'->c->d"),
    [
      [
        2,
        "comment-marker-escaped",
        `"y//z'" read as "y∕∕z'", because "//" or "/*" there would start a comment once saved`,
      ],
    ],
  ],
  [
    "text before the size",
    map("size foo [800, 600]"),
    [[2, "text-before-ignored", 'Ignored text before the coordinates: "foo"']],
  ],
  [
    "text before the annotations box",
    map("annotations foo [0.5, 0.5]"),
    [[2, "text-before-ignored", 'Ignored text before the coordinates: "foo"']],
  ],
  [
    "text before an annotation's position",
    map("annotation 1 foo [0.5, 0.5] Risk"),
    [[2, "text-before-ignored", 'Ignored text before the coordinates: "foo"']],
  ],
  [
    "text before a drawing's points",
    map("line foo [[0.1, 0.2], [0.3, 0.4]]"),
    [[2, "text-before-ignored", 'Ignored text before the coordinates: "foo"']],
  ],
  [
    "text before an attitude's corners",
    map("pioneers foo [0.1, 0.2, 0.3, 0.4]"),
    [[2, "text-before-ignored", 'Ignored text before the coordinates: "foo"']],
  ],
  [
    "text after a component",
    map("component Kettle [0.5, 0.5] cheap"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "cheap"']],
  ],
  [
    "text after an anchor",
    map("anchor User [0.9, 0.5] inertia"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "inertia"']],
  ],
  [
    "text after a note",
    map("note Foo [0.5, 0.5] label [5, 5]"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "label [5, 5]"']],
  ],
  [
    "text after the size",
    map("size [800, 600] big"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "big"']],
  ],
  [
    "text after the annotations box",
    map("annotations [0.5, 0.5] here"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "here"']],
  ],
  [
    "text after a drawing",
    map("line [[0.1, 0.2], [0.3, 0.4]] wobbly"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "wobbly"']],
  ],
  [
    "text after an attitude",
    map("pioneers [0.1, 0.2, 0.3, 0.4] bold"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "bold"']],
  ],
  [
    "text after an accelerator",
    map("accelerator Speed [0.5, 0.5] fast"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "fast"']],
  ],
  [
    "text after a submap",
    map("submap Billing [0.5, 0.5] inertia"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "inertia"']],
  ],
  [
    "text after a pipeline",
    map("pipeline Kettle [0.2, 0.6] wide"),
    [[2, "text-after-ignored", 'Ignored text after the coordinates: "wide"']],
  ],
  [
    "text after a pipeline child",
    map("pipeline Kettle {", "component Gas [0.4] url(Docs)", "}"),
    [[3, "text-after-ignored", 'Ignored text after the coordinates: "url(Docs)"']],
  ],
  [
    "text after an evolve target",
    map("component Kettle [0.5, 0.5]", "evolve Kettle 0.8 fast"),
    [[3, "text-after-ignored", 'Ignored text after the evolve target: "fast"']],
  ],
  [
    "a colour before a note's coordinates",
    map("note Foo (color red) [0.5, 0.5]"),
    [
      [
        2,
        "suffix-misplaced",
        '"(color red)" before the coordinates is read as part of the text: write it after them',
      ],
    ],
  ],
  [
    "a colour before a pipeline's range",
    map("pipeline Kettle (color red) [0.2, 0.6]"),
    [
      [
        2,
        "suffix-misplaced",
        '"(color red)" before the coordinates is read as part of the name: write it after them',
      ],
    ],
  ],
  [
    "a colour after an annotation's text",
    map("annotation 1 [0.5, 0.5] Risk (color red)"),
    [
      [
        2,
        "suffix-misplaced",
        '"(color red)" after the annotation text is read as part of the text: write it directly after the position',
      ],
    ],
  ],
  [
    "a position outside the map",
    map("component X [1.4, 0.5]"),
    [[2, "coordinate-clamped", "Coordinate 1.4 is outside [0,1] and was clamped"]],
  ],
  [
    "a pipeline range outside the map",
    map("pipeline K [-0.2, 0.6]"),
    [[2, "coordinate-clamped", "Coordinate -0.2 is outside [0,1] and was clamped"]],
  ],
  [
    "a pipeline height outside the map",
    map("pipeline K [0.2, 0.6] (y 1.5)"),
    [[2, "coordinate-clamped", "Coordinate 1.5 is outside [0,1] and was clamped"]],
  ],
  [
    "a pipeline child outside the map",
    map("pipeline K {", "component C [1.4]", "}"),
    [[3, "coordinate-clamped", "Coordinate 1.4 is outside [0,1] and was clamped"]],
  ],
  [
    "an evolve target outside the map",
    map("component K [0.5, 0.5]", "evolve K 1.5"),
    [[3, "coordinate-clamped", "Coordinate 1.5 is outside [0,1] and was clamped"]],
  ],
  [
    "an attitude corner outside the map",
    map("pioneers [0.1, 0.2, 0.3, 1.4]"),
    [[2, "coordinate-clamped", "Coordinate 1.4 is outside [0,1] and was clamped"]],
  ],
  [
    "a method without a name",
    map("buy"),
    [[2, "method-name-missing", "buy: needs a component name; not used"]],
  ],
  [
    "an annotation without a position",
    map("annotation 1 Risk"),
    [
      [
        2,
        "annotation-position-missing",
        "Annotation has no position: not drawn; add [visibility, maturity]",
      ],
    ],
  ],
  [
    "an annotations box without a position",
    map("annotations"),
    [
      [
        2,
        "annotations-box-position-missing",
        "Annotations box has no position: not used; add [visibility, maturity]",
      ],
    ],
  ],
  [
    "a pipeline without a range",
    map("pipeline Kettle"),
    [
      [
        2,
        "pipeline-range-missing",
        'Pipeline "Kettle" has no range: not drawn; add [start, end] or child components',
      ],
    ],
  ],
  [
    "an evolution line without four stages",
    map("evolution A->B->C"),
    [[2, "evolution-stages-unreadable", "Evolution needs exactly four stages, found 3: not used"]],
  ],
  [
    "an evolution line another one replaces",
    map("evolution A->B->C", "evolution A->B->C->D"),
    [
      [
        2,
        "evolution-stages-unreadable",
        'Evolution needs exactly four stages, found 3: removed; another "evolution" line sets it',
      ],
    ],
  ],
  [
    "a y-axis line without a label",
    map("y-axis"),
    [[2, "y-axis-label-missing", "y-axis has no label: not used"]],
  ],
  [
    "a y-axis line another one replaces",
    map("y-axis", "y-axis Value"),
    [[2, "y-axis-label-missing", 'y-axis has no label: removed; another "y-axis" line sets it']],
  ],
  [
    "a repeated title",
    map("title B"),
    [[2, "config-repeated", 'Repeated "title": replaces the one on line 1']],
  ],
  [
    "a repeated evolve",
    map("component K [0.5, 0.5]", "evolve K 0.8", "evolve K 0.9"),
    [[4, "evolve-repeated", 'Repeated evolve for "K": replaces the one on line 3']],
  ],
  [
    "a repeated url definition",
    map("url Docs [https://a.example]", "url Docs [https://b.example]"),
    [
      [
        3,
        "url-definition-repeated",
        'Repeated url definition "Docs": replaces the one on line 2, which is kept unused',
      ],
    ],
  ],
  [
    "a method that replaces another",
    map("build K [0.5, 0.5]", "buy K"),
    [[3, "method-replaced", 'buy: replaces the method "build" of "K"']],
  ],
  [
    "a y-axis line of two labels",
    map("y-axis A->B"),
    [[2, "y-axis-labels-unreadable", 'y-axis takes "Label" or "Label->Bottom->Top": read as "A"']],
  ],
  [
    "a reversed pipeline range",
    map("pipeline K [0.6, 0.2]"),
    [
      [
        2,
        "pipeline-range-empty",
        'Pipeline "K" range is empty or reversed: changed to [0.6, 0.65]',
      ],
    ],
  ],
  [
    "a size below the minimum",
    map("size [100, 50]"),
    [[2, "size-outside-limits", "Map size 100×50 is below the minimum 480×320: drawn at 480×320"]],
  ],
  [
    "a size in fractions of a pixel",
    map("size [1080.5, 680]"),
    [
      [
        2,
        "size-not-whole-pixels",
        "Map size 1080.5×680 is not in whole pixels: OWM only reads whole-pixel sizes",
      ],
    ],
  ],
  [
    "a brace after a component",
    map("component K [0.5, 0.5]", "{"),
    [[3, "block-open-ignored", 'Ignored "{": a block must directly follow a pipeline line']],
  ],
  [
    "two braces after a pipeline",
    map("pipeline K [0.2, 0.6] { {", "}"),
    [[2, "block-open-ignored", 'Ignored "{": a block must directly follow a pipeline line']],
  ],
  [
    "a closing brace without a block",
    map("}"),
    [[2, "block-close-ignored", 'Ignored "}": no pipeline block is open']],
  ],
  [
    "a block the file never closes",
    map("pipeline K {", "component C [0.4]"),
    [[2, "pipeline-block-unclosed", 'Pipeline block of "K" is never closed: add "}"']],
  ],
  [
    "a block the next pipeline leaves open",
    map("pipeline K {", "component C [0.4]", "pipeline L [0.2, 0.6]"),
    [[2, "pipeline-block-unclosed", 'Pipeline block of "K" is never closed: add "}"']],
  ],
  [
    "a component with two coordinates in a block",
    map("pipeline K [0.1, 0.9] {", "component Gas [0.6, 0.7]", "}"),
    [
      [
        3,
        "block-component-misplaced",
        'Component with [visibility, maturity] inside the block of pipeline "K" is not a child: use [maturity]',
      ],
    ],
  ],
  [
    "a block comment the file never closes",
    map("component A [0.5, 0.5] /* parked"),
    [
      [
        2,
        "block-comment-unclosed",
        'Block comment "/*" is never closed: the rest of the file is a comment',
      ],
    ],
  ],
  [
    'a "*/" kept after an unclosed "/*"',
    map("url Do*/cs [https://example.org/a]", "/* parked"),
    [
      [
        3,
        "block-comment-unclosed",
        'Block comment "/*" is never closed: the rest of the file is a comment',
      ],
      [
        2,
        "comment-close-ignored",
        'Ignored "*/": this line is kept after an unclosed "/*" and would end that comment',
      ],
    ],
  ],
];

/**
 * The words of each kind, as a consumer that sorted findings by their message would match them:
 * each message must match the pattern of its own code and of no other.
 */
const MESSAGE_PATTERNS: Record<ParseDiagnosticCode, RegExp> = {
  "statement-unknown": /^Unknown statement "[\s\S]*"$/,
  "line-unreadable": /^Line not understood: kept as written$/,
  "link-name-missing": /^Link needs a name on both sides$/,
  "flow-direction-missing": /^Flow \+'[^']*' has no direction: add ">", "<" or "<>"$/,
  "number-unreadable": /^Unreadable number in "[\s\S]*": ignored$/,
  "link-element-not-found": /^Link: "[\s\S]*" not found$/,
  "keyword-link-element-not-found": /^Link: "[\s\S]*" not found; read as a "[a-z-]+" statement$/,
  "evolve-component-not-found":
    /^evolve: component "[\s\S]*" not found(; for component "[\s\S]*", write "[\s\S]*" (after the target|on its component line))?$/,
  "method-component-not-found": /^(build|buy|outsource): component "[\s\S]*" not found$/,
  "url-reference-not-found":
    /^url\([\s\S]*\) has no matching "url [\s\S]* \[address\]" line: ignored$/,
  "name-duplicate":
    /^Duplicate name "[\s\S]*": renamed to "[\s\S]*"; links bind to the first "[\s\S]*"$/,
  "name-empty": /^Name "[\s\S]*" has only line breaks: renamed to "[\s\S]*"$/,
  "name-reserved-text-escaped":
    /^Name "[\s\S]*" renamed to "[\s\S]*", because a name cannot hold link operators \("->", "\+>", "\+<", "\+'"\), comment markers or a leading "\{"$/,
  "comment-marker-escaped":
    /^"[\s\S]*" read as "[\s\S]*", because "\/\/" or "\/\*" there would start a comment once saved$/,
  "text-before-ignored": /^Ignored text before the coordinates: "[\s\S]*"$/,
  "text-after-ignored": /^Ignored text after the (coordinates|evolve target): "[\s\S]*"$/,
  "suffix-misplaced":
    /^"[\s\S]*" (before the coordinates is read as part of the (text|name): write it after them|after the annotation text is read as part of the text: write it directly after the position)$/,
  "coordinate-clamped": /^Coordinate \S+ is outside \[0,1\] and was clamped$/,
  "method-name-missing": /^(build|buy|outsource): needs a component name; not used$/,
  "annotation-position-missing":
    /^Annotation has no position: not drawn; add \[visibility, maturity\]$/,
  "annotations-box-position-missing":
    /^Annotations box has no position: not used; add \[visibility, maturity\]$/,
  "pipeline-range-missing":
    /^Pipeline "[\s\S]*" has no range: not drawn; add \[start, end\] or child components$/,
  "evolution-stages-unreadable":
    /^Evolution needs exactly four stages, found \d+: (not used|removed; another "evolution" line sets it)$/,
  "y-axis-label-missing":
    /^y-axis has no label: (not used|removed; another "y-axis" line sets it)$/,
  "config-repeated": /^Repeated "[a-z-]+": replaces the one on line \d+$/,
  "evolve-repeated": /^Repeated evolve for "[\s\S]*": replaces the one on line \d+$/,
  "url-definition-repeated":
    /^Repeated url definition "[\s\S]*": replaces the one on line \d+, which is kept unused$/,
  "method-replaced":
    /^(build|buy|outsource): replaces the method "(build|buy|outsource)" of "[\s\S]*"$/,
  "y-axis-labels-unreadable": /^y-axis takes "Label" or "Label->Bottom->Top": read as "[\s\S]*"$/,
  "pipeline-range-empty":
    /^Pipeline "[\s\S]*" range is empty or reversed: changed to \[\S+, \S+\]$/,
  "size-outside-limits":
    /^Map size \S+×\S+ is (below the minimum|above the maximum|outside) [\s\S]*: drawn at \S+×\S+$/,
  "size-not-whole-pixels":
    /^Map size \S+×\S+ is not in whole pixels: OWM only reads whole-pixel sizes$/,
  "block-open-ignored": /^Ignored "\{": a block must directly follow a pipeline line$/,
  "block-close-ignored": /^Ignored "\}": no pipeline block is open$/,
  "pipeline-block-unclosed": /^Pipeline block of "[\s\S]*" is never closed: add "\}"$/,
  "block-component-misplaced":
    /^Component with \[visibility, maturity\] inside the block of pipeline "[\s\S]*" is not a child: use \[maturity\]$/,
  "block-comment-unclosed":
    /^Block comment "\/\*" is never closed: the rest of the file is a comment$/,
  "comment-close-ignored":
    /^Ignored "\*\/": this line is kept after an unclosed "\/\*" and would end that comment$/,
};

/**
 * The problems a code may end in: the vocabulary of the suite's grammar for finding codes,
 * `<subject>-<problem>` (CONTRIBUTING.md, "Finding codes"). A code with a problem that is not here
 * changes this list, and the grammar, on purpose.
 */
const PROBLEMS = [
  "unknown",
  "unreadable",
  "missing",
  "not-found",
  "duplicate",
  "repeated",
  "not-allowed",
  "misplaced",
  "ignored",
  "unclosed",
  "clamped",
  "replaced",
  "escaped",
  "reserved",
  "empty",
  "outside-limits",
  "not-whole-pixels",
] as const;

/** Keywords of the DSL that are written like a code; they are no code. */
const KEBAB_KEYWORDS: ReadonlySet<string> = new Set(["y-axis"]);

function sourceLineOf(text: string, line: number): string {
  return text.split("\n")[line - 1]!.trim();
}

function diagnosticsOf(texts: readonly string[]): ParseDiagnostic[] {
  return texts.flatMap((text) => parseDSLWithDiagnostics(text).diagnostics);
}

/** The codes the parser's sources write: kebab-case string literals outside the list itself. */
function codesInSources(): Set<string> {
  const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const sources =
    [
      "parser.ts",
      "reading-state.ts",
      "config-statements.ts",
      "pipeline-blocks.ts",
      "element-statements.ts",
      "pending-resolution.ts",
      "links.ts",
      "kept-lines.ts",
      "url-references.ts",
      "statement-parts.ts",
      "pipeline-statement.ts",
      "suffix-reader.ts",
    ]
      .map(read)
      .join("") + read("diagnostics.ts").replace(/= \[[^\]]*\] as const;/, "");
  const literals = [...sources.matchAll(/"([a-z]+(?:-[a-z]+)+)"/g)].map((match) => match[1]!);
  return new Set(literals.filter((literal) => !KEBAB_KEYWORDS.has(literal)));
}

describe("diagnostic codes", () => {
  it("lists each code once", () => {
    expect(new Set(PARSE_DIAGNOSTIC_CODES).size).toBe(PARSE_DIAGNOSTIC_CODES.length);
  });

  it("names the subject first and ends in a problem of the suite's vocabulary", () => {
    const outsideTheGrammar = PARSE_DIAGNOSTIC_CODES.filter(
      (code) =>
        !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(code) ||
        !PROBLEMS.some((problem) => code.endsWith(`-${problem}`)),
    );
    expect(outsideTheGrammar).toEqual([]);
  });

  it.each(SITES)("reports %s with its code", (_site, text, findings) => {
    expect(parseDSLWithDiagnostics(text).diagnostics).toEqual(
      findings.map(([line, code, message]) => ({
        line,
        message,
        text: sourceLineOf(text, line),
        code,
      })),
    );
  });

  it("produces every listed code at one of these places, and no other code", () => {
    const produced = new Set(SITES.flatMap(([, , findings]) => findings.map(([, code]) => code)));
    expect([...produced].sort()).toEqual([...PARSE_DIAGNOSTIC_CODES].sort());
  });

  it("writes no code in the parser that the list leaves out, and none the list has in vain", () => {
    expect([...codesInSources()].sort()).toEqual([...PARSE_DIAGNOSTIC_CODES].sort());
  });

  it("gives each kind of message one code, at every place and in every test map", () => {
    expect(Object.keys(MESSAGE_PATTERNS).sort()).toEqual([...PARSE_DIAGNOSTIC_CODES].sort());
    const texts = [
      ...SITES.map(([, text]) => text),
      ...collectParserTestFixtures(),
      ...Array.from({ length: 3000 }, (_, index) => generateMapText(index + 1)),
    ];
    const mismatches = diagnosticsOf(texts).flatMap(({ code, message }) => {
      const matching = PARSE_DIAGNOSTIC_CODES.filter((each) =>
        MESSAGE_PATTERNS[each].test(message),
      );
      return matching.length === 1 && matching[0] === code ? [] : [{ code, message, matching }];
    });
    expect(mismatches.slice(0, 5)).toEqual([]);
  });

  it("documents every code in the README, in the order of the list", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const documented = [...readme.matchAll(/^\| `([a-z-]+)` +\|/gm)].map((match) => match[1]);
    expect(documented).toEqual([...PARSE_DIAGNOSTIC_CODES]);
  });
});
