import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import egonBuyingACinemaTicket from "../fixtures/egon-core/buying-a-cinema-ticket.egn?raw";
import egonFilingAnInvoice from "../fixtures/egon-core/filing-an-invoice.egn?raw";
import egn400 from "../fixtures/legacy/egn_export_version_4_0_0.egn?raw";
import dst150 from "../fixtures/legacy/dst_export_version_1_5_0.egn?raw";
import dst220 from "../fixtures/legacy/dst_export_version_2_2_0.egn?raw";

/** The canonical texts the kit holds the wrapper to: the suite's example first, then egon-core's. */
export const CANONICAL_TEXTS = Object.freeze([
  EXAMPLE_DOCUMENT,
  egonBuyingACinemaTicket,
  egonFilingAnInvoice,
]);

/** Stories as egon.io wrote them: they import, and their export is canonical. */
export const LEGACY_TEXTS = Object.freeze([egn400, dst150, dst220]);

/** In the example: the actor the label editor and the move work on, and an activity it starts. */
export const MOVIEGOER = "shape_moviegoer";
export const FIRST_ACTIVITY = "connection_asks";

/** Texts egon-core's import rejects (its kit harness's, without the blank text the wrapper takes). */
export const INVALID_TEXTS = Object.freeze([
  "{",
  "null",
  "42",
  '"a domain story"',
  '<?xml version="1.0"?><definitions/>',
  '{"iconSet":{"name":"","actors":{},"workObjects":{}}}',
  '{"domainStory":{"businessObjects":[{"id":"shape_1"}],"title":"","description":"","version":"4.0.0"}}',
  '{"domainStory":{"businessObjects":[{"id":"shape_1","type":"domainStory:actorPerson","x":0,"y":0},{"id":"shape_1","type":"domainStory:actorPerson","x":9,"y":9}],"title":"","description":"","version":"4.0.0"}}',
]);

const ICON_SET = { name: "", actors: {}, workObjects: {} };
const ACTOR = { id: "shape_a", type: "domainStory:actorPerson", x: 0, y: 0 };
const OTHER_ACTOR = { ...ACTOR, id: "shape_b", x: 200 };
const ACTIVITY = {
  id: "connection_a_b",
  type: "domainStory:activity",
  source: "shape_a",
  target: "shape_b",
  waypoints: [
    { x: 38, y: 38 },
    { x: 238, y: 38 },
  ],
};

function storyOf(businessObjects: unknown[], fields: Record<string, unknown> = {}): string {
  return JSON.stringify({ iconSet: ICON_SET, domainStory: { businessObjects, ...fields } });
}

/** Anna says a sentence to Ben for each of `numbers`, one below the other. */
export function storyNumbered(numbers: readonly number[]): string {
  const activities = numbers.map((number, index) => ({
    ...ACTIVITY,
    id: `connection_${index}`,
    name: `says ${number} to`,
    number,
    waypoints: ACTIVITY.waypoints.map(({ x, y }) => ({ x, y: y + index * 5 })),
  }));
  return storyOf([{ ...ACTOR, name: "Anna" }, { ...OTHER_ACTOR, name: "Ben" }, ...activities]);
}

/** A list `levels` deep around a number. */
function listsDeep(levels: number): unknown {
  let value: unknown = 1;
  for (let level = 0; level < levels; level += 1) value = [value];
  return value;
}

/**
 * An actor whose field lies `levels` deep, counted as egon-core counts them: the document 1,
 * `domainStory` 2, `businessObjects` 3, the element 4, the field 5.
 */
function actorReaching(levels: number): Record<string, unknown> {
  return { ...ACTOR, extra: listsDeep(levels - 4) };
}

/** Groups `g1` to `g<depth>`, each in the one before; `g1` names `outermostParent`, if given. */
function groupChain(depth: number, outermostParent?: string): Record<string, unknown>[] {
  return Array.from({ length: depth }, (_, index) => ({
    id: `g${index + 1}`,
    type: "domainStory:group",
    x: 0,
    y: 0,
    ...(index > 0
      ? { parent: `g${index}` }
      : outermostParent === undefined
        ? {}
        : { parent: outermostParent }),
  }));
}

/** Two groups in each other, which egon-core puts at the root, and a chain of groups in `c1`. */
function chainOnACycle(depth: number): Record<string, unknown>[] {
  return [
    { id: "c1", type: "domainStory:group", x: 0, y: 0, parent: "c2" },
    { id: "c2", type: "domainStory:group", x: 0, y: 0, parent: "c1" },
    ...groupChain(depth, "c1"),
  ];
}

const DUPLICATE_KEY_DEEP = `{"iconSet":{"name":"","actors":{},"workObjects":{}},"domainStory":{"businessObjects":[],"x-deep":${"[".repeat(1100)}${"]".repeat(1100)},"x-deep":1}}`;

/** A story whose later duplicate key shadows a value nested deeper than a tree parser descends. */
function shadowingTooDeepForATree(element: unknown): string {
  return `{"iconSet":{"name":"","actors":{},"workObjects":{}},"domainStory":{"businessObjects":[${JSON.stringify(element)}],"x-deep":${"[".repeat(20_000)}${"]".repeat(20_000)},"x-deep":1}}`;
}

/**
 * Texts egon-core's import refuses, every reason of `StoryDocumentRefusal` among them and the
 * places each reason can name: `documentProblems` must report the refusal, with a code its reason
 * maps to.
 */
export const REFUSED_TEXTS = Object.freeze([
  '{"domainStory":"garbage"}',
  '{"dst":"garbage"}',
  '{"dst":5}',
  '{"dst":"{\\"businessObjects\\":[]}"}',
  JSON.stringify({ domain: "{}", dst: "[]" }),
  JSON.stringify({ domain: "{", dst: [] }),
  '{"iconSet":5,"domainStory":{"businessObjects":[]}}',
  JSON.stringify({ iconSet: { ...ICON_SET, name: 5 }, domainStory: { businessObjects: [] } }),
  JSON.stringify({
    iconSet: { ...ICON_SET, actors: { Person: 5 } },
    domainStory: { businessObjects: [] },
  }),
  '{"domainStory":{"businessObjects":[],"title":5}}',
  '{"domainStory":{"businessObjects":[],"title":[]}}',
  '{"domainStory":{"businessObjects":[],"description":{}}}',
  '{"domainStory":{"businessObjects":[],"version":null}}',
  '{"domainStory":{"businessObjects":[],"scope":[]}}',
  '{"domainStory":{"businessObjects":[],"scope":{"granularity":5}}}',
  '{"domainStory":{"businessObjects":[{"id":"a","type":"domainStory:banana","x":0,"y":0}]}}',
  '{"domainStory":{"businessObjects":[{"id":"","type":"domainStory:actorPerson","x":0,"y":0}]}}',
  '{"domainStory":{"businessObjects":[{"id":"__implicitroot","type":"domainStory:actorPerson","x":0,"y":0}]}}',
  '{"domainStory":{"businessObjects":[{"id":"a","type":"","x":0,"y":0}]}}',
  storyOf([{ ...ACTOR, name: 5 }]),
  storyOf([{ ...ACTOR, pickedColor: null }]),
  storyOf([{ ...ACTOR, children: [1] }]),
  storyOf([{ ...ACTOR, width: 0 }]),
  storyOf([{ id: "shape_1", type: "domainStory:actorPerson" }]),
  storyOf([42]),
  '{"domainStory":{"title":"x"}}',
  "{}",
  "null",
  JSON.stringify("{}"),
  JSON.stringify("42"),
  JSON.stringify({ dst: JSON.stringify({ title: "x" }) }),
  JSON.stringify(storyOf([{ ...ACTOR, id: 42 }])),
  storyOf([{ ...ACTOR, id: null }]),
  storyOf([{ ...ACTOR, type: 7 }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, source: 7 }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, target: "" }]),
  storyOf([{ ...ACTOR, number: "1" }]),
  storyOf([{ ...ACTOR, multipleNumberAllowed: "yes" }]),
  storyOf([{ ...ACTOR, width: null }]),
  storyOf([{ id: "shape_n", type: "domainStory:textAnnotation", x: 0, y: 0, number: 0 }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, waypoints: undefined }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, waypoints: [{ x: 0, y: 0 }] }]),
  storyOf([
    ACTOR,
    OTHER_ACTOR,
    {
      ...ACTIVITY,
      waypoints: [
        { x: 0, y: 0 },
        { x: "1", y: 0 },
      ],
    },
  ]),
  storyOf([
    ACTOR,
    OTHER_ACTOR,
    {
      ...ACTIVITY,
      waypoints: [
        { x: 0, y: 0, original: { x: 0 } },
        { x: 1, y: 0 },
      ],
    },
  ]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, type: "domainStory:connection", source: "" }]),
  JSON.stringify([ACTOR, { ...ACTOR, x: 9 }]),
  JSON.stringify([ACTOR, { version: 5 }]),
  JSON.stringify({ dst: [ACTOR, { ...ACTOR, x: 9 }] }),
  JSON.stringify({ dst: [ACTOR, { info: 5 }] }),
  JSON.stringify({ dst: JSON.stringify([ACTOR, { ...ACTOR, x: 9 }]) }),
  // egon-core#459, fixed in 0.7.0 (#476): its own check refuses a place past a 32-bit float.
  storyOf([{ ...ACTOR, x: 3.5e38 }]),
  storyOf([{ ...ACTOR, y: -1e39 }]),
  storyOf([{ id: "shape_g", type: "domainStory:group", x: 1e308, y: 0 }]),
  storyOf([{ ...ACTOR, id: "constructor" }]),
  storyOf([{ ...ACTOR, id: "__proto__" }]),
  storyOf([actorReaching(1001)]),
  `${"[".repeat(20_000)}${"]".repeat(20_000)}`,
  shadowingTooDeepForATree({ ...ACTOR, name: 5 }),
  JSON.stringify({ dst: JSON.stringify([{ ...ACTOR, extra: listsDeep(998) }]) }),
  // egon-core#457, fixed in 0.7.0 (#475): a legacy story at the old bound, whose EGN 4.0.0 export
  // puts the value deeper than the next import reads.
  JSON.stringify({ dst: [{ ...ACTOR, extra: listsDeep(997) }] }),
  JSON.stringify({ dst: JSON.stringify([{ ...ACTOR, extra: listsDeep(997) }]) }),
  JSON.stringify([{ ...ACTOR, extra: listsDeep(997) }]),
  JSON.stringify({ domain: JSON.stringify({ ...ICON_SET, extra: listsDeep(999) }), dst: [] }),
  storyOf(groupChain(1001)),
  storyOf(groupChain(1001).reverse()),
  storyOf(groupChain(1001, "shape_deleted")),
  storyOf([ACTOR, ...groupChain(1001, ACTOR.id)]),
  storyOf(chainOnACycle(1000)),
]);

/**
 * Texts at the edges of what egon-core's import takes: `documentProblems` finds no error. A legacy
 * story with a value at the depth bound is among them since 0.7.0 counts it as deep as its EGN
 * 4.0.0 export puts it (egon-core#457, #475), which the next import takes as well.
 */
export const TAKEN_EDGE_TEXTS = Object.freeze([
  storyOf([ACTOR, OTHER_ACTOR, ACTIVITY]),
  JSON.stringify(storyOf([ACTOR, OTHER_ACTOR, ACTIVITY])),
  JSON.stringify(JSON.stringify([ACTOR])),
  storyOf([ACTOR, { ...ACTIVITY, target: "shape_gone", waypoints: undefined }]),
  storyOf([{ id: "shape_n", type: "domainStory:textAnnotation", x: 0, y: 0, number: 40 }]),
  storyOf([], { scope: { granularity: "sea-level", pointInTime: "to-be", domainPurity: "pure" } }),
  storyOf([], { version: "9.0.0" }),
  storyOf([], { title: null, description: null, scope: null }),
  storyOf([], { scope: { granularity: "sky-level", pointInTime: null, other: 1 } }),
  JSON.stringify({ dst: [{ info: null }] }),
  JSON.stringify({ domainStory: JSON.stringify([ACTOR]) }),
  JSON.stringify({ domain: JSON.stringify(ICON_SET), dst: JSON.stringify([ACTOR]) }),
  JSON.stringify({ dst: [{ info: 5 }, { info: "later" }, ACTOR] }),
  JSON.stringify([ACTOR, { info: "a story" }, { version: "1.0.0" }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, number: 0 }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, number: 10_000 }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, number: 1.5 }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, number: null }]),
  storyOf([ACTOR, OTHER_ACTOR, { ...ACTIVITY, parent: "shape_gone" }]),
  storyOf([
    ACTOR,
    OTHER_ACTOR,
    ACTIVITY,
    { ...ACTIVITY, id: "c2", source: ACTIVITY.id, waypoints: 5 },
  ]),
  JSON.stringify({ iconSet: null, domainStory: { businessObjects: [] } }),
  storyOf([{ ...ACTOR, x: 3e38, y: -3e38 }]),
  storyOf([{ ...ACTOR, x: 3.4028234663852886e38, y: -3.4028234663852886e38 }]),
  storyOf([actorReaching(1000)]),
  JSON.stringify({ dst: [{ ...ACTOR, extra: listsDeep(996) }] }),
  JSON.stringify({ dst: JSON.stringify([{ ...ACTOR, extra: listsDeep(996) }]) }),
  JSON.stringify([{ ...ACTOR, extra: listsDeep(996) }]),
  storyOf([], { version: "four" }),
  JSON.stringify({ domain: JSON.stringify({ ...ICON_SET, extra: listsDeep(998) }), dst: [] }),
  DUPLICATE_KEY_DEEP,
  shadowingTooDeepForATree(ACTOR),
  '{"__proto__":{"x":1},"iconSet":{"name":"","actors":{},"workObjects":{}},"domainStory":{"businessObjects":[]}}',
  storyOf(groupChain(1000)),
  storyOf(groupChain(1000).reverse()),
  storyOf(groupChain(1000, "shape_deleted")),
  storyOf([ACTOR, ...groupChain(1000, ACTOR.id)]),
  storyOf(chainOnACycle(999)),
  storyOf([
    { id: "shape_head", type: "domainStory:group", x: 0, y: 0, parent: "shape_deleted" },
    { id: "shape_acct", type: "domainStory:group", x: 0, y: 0, parent: "shape_head" },
  ]),
  storyOf([{ id: "g", type: "domainStory:group", x: 0, y: 0, parent: "g" }]),
]);

/** The shapes egon.io wrote a story in, each of them also written as JSON text. */
const SHAPES_OF_A_STORY: readonly ((elements: readonly unknown[]) => string)[] = [
  (elements) => storyOf([...elements]),
  (elements) => JSON.stringify(storyOf([...elements])),
  (elements) => JSON.stringify({ domain: ICON_SET, dst: [...elements, { info: "" }] }),
  (elements) => JSON.stringify({ dst: JSON.stringify([...elements, { version: "1.0.0" }]) }),
  (elements) => JSON.stringify({ domainStory: elements }),
  (elements) => JSON.stringify([...elements, { version: "0.5.0" }]),
  (elements) => JSON.stringify(JSON.stringify(elements)),
];

const GROUP = { id: "shape_g", type: "domainStory:group", x: 0, y: 0 };
const NOTE = { id: "shape_n", type: "domainStory:textAnnotation", text: "Note", x: 0, y: 300 };
const LINK = { ...ACTIVITY, id: "link", type: "domainStory:connection", source: "shape_n" };

/**
 * The elements of stories the import takes but does not keep whole: `documentProblems` must report
 * what the export lacks, in every shape egon.io wrote.
 */
const LOSSY_ELEMENTS: readonly (readonly Record<string, unknown>[])[] = [
  [ACTOR, OTHER_ACTOR, ACTIVITY],
  [ACTOR, { ...ACTIVITY, target: "shape_gone" }],
  [ACTOR, { ...ACTIVITY, source: "gone_1", target: "gone_2", waypoints: 5 }],
  [ACTOR, NOTE, LINK, { ...LINK, id: "lost_link", source: "shape_a" }],
  // Each activity starts at the one before: dropping one makes no other invalid that was not.
  [
    ACTOR,
    OTHER_ACTOR,
    { ...ACTIVITY, number: 1 },
    { ...ACTIVITY, id: "c2", source: ACTIVITY.id },
    { ...ACTIVITY, id: "c3", source: "c2" },
    { ...ACTIVITY, id: "c4", source: "c5" },
    { ...ACTIVITY, id: "c5", source: "c4" },
    { ...ACTIVITY, id: "c6", target: "c6" },
  ],
  [
    ACTOR,
    OTHER_ACTOR,
    { ...ACTIVITY, number: 2 },
    { ...ACTIVITY, id: "c2", number: 1.5 },
    { ...ACTIVITY, id: "c3", number: 10_000 },
    { ...ACTIVITY, id: "c4", number: -1, target: "shape_gone" },
    { ...ACTIVITY, id: "c5", number: 2 },
  ],
  [
    { ...ACTOR, parent: "shape_gone" },
    { ...OTHER_ACTOR, parent: "shape_a" },
    { ...ACTIVITY, parent: "shape_gone" },
    { ...NOTE, parent: "shape_g" },
    { ...GROUP, parent: "" },
  ],
  [
    { ...GROUP, id: "g1", parent: "g2" },
    { ...GROUP, id: "g2", parent: "g3" },
    { ...GROUP, id: "g3", parent: "g2" },
    { ...GROUP, id: "g4", parent: "g4" },
    { ...ACTOR, parent: "g3" },
  ],
];

export interface LossyStory {
  readonly elements: readonly Record<string, unknown>[];
  readonly text: string;
}

export const LOSSY_STORIES: readonly LossyStory[] = Object.freeze(
  LOSSY_ELEMENTS.flatMap((elements) =>
    SHAPES_OF_A_STORY.map((shape) => ({ elements, text: shape(elements) })),
  ),
);

/** Texts with one or more values the import reads past; each holds the word LOST once. */
export const TEXTS_WITH_UNREAD_VALUES = Object.freeze([
  JSON.stringify({ dst: [ACTOR, { id: "x", name: "LOST" }, { info: "kept" }] }),
  JSON.stringify([ACTOR, "LOST", { id: "x", name: "LOST" }]),
  JSON.stringify({ dst: [ACTOR, { info: "kept", author: "LOST" }] }),
  JSON.stringify([ACTOR, { version: "1.0.0", info: "LOST" }]),
  JSON.stringify([ACTOR, { info: "LOST" }, { info: "kept" }]),
  JSON.stringify({ dst: [{ ...ACTOR, info: "kept" }, { info: "LOST" }, { info: "kept" }] }),
  JSON.stringify({ iconSet: ICON_SET, domain: "LOST", domainStory: [ACTOR], dst: ["LOST"] }),
  JSON.stringify({ domain: ICON_SET, config: "LOST", dst: JSON.stringify([ACTOR]) }),
  JSON.stringify({ "x-kept": "kept", domainStory: { businessObjects: [], "x-kept": "kept" } }),
]);

export function minified(text: string): string {
  return JSON.stringify(JSON.parse(text));
}

type Json = Record<string, unknown>;

function elementsOf(document: Json): Json[] {
  return (document["domainStory"] as Json)["businessObjects"] as Json[];
}

/** The example with a field this editor does not know on every level a story has. */
export function withForeignFields(text: string): string {
  const document = JSON.parse(text) as Json;
  document["x-vendor-envelope"] = "kept";
  (document["iconSet"] as Json)["x-vendor-icons"] = "kept";
  (document["domainStory"] as Json)["x-vendor-story"] = "kept";
  ((document["domainStory"] as Json)["scope"] as Json)["x-vendor-scope"] = "kept";
  elementsOf(document).find((element) => element["id"] === MOVIEGOER)!["x-vendor-element"] = "kept";
  const activity = elementsOf(document).find((element) => element["id"] === FIRST_ACTIVITY)!;
  (activity["waypoints"] as Json[])[0]!["x-vendor-waypoint"] = "kept";
  return JSON.stringify(document);
}

export const FOREIGN_MUST_SURVIVE = Object.freeze([
  '"x-vendor-envelope": "kept"',
  '"x-vendor-icons": "kept"',
  '"x-vendor-story": "kept"',
  '"x-vendor-scope": "kept"',
  '"x-vendor-element": "kept"',
  '"x-vendor-waypoint": "kept"',
]);

/** An activity to an element the story does not have: the import drops it with a warning. */
export function withDanglingActivity(text: string): string {
  const document = JSON.parse(text) as Json;
  elementsOf(document).push({
    id: "connection_9999",
    type: "domainStory:activity",
    name: "points nowhere",
    number: 3,
    source: MOVIEGOER,
    target: "shape_0000",
    waypoints: [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ],
  });
  return JSON.stringify(document);
}
