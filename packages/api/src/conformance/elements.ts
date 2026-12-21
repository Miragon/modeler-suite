import type { CollaborativeModeler, ElementBounds, ElementsSurface } from "../index.js";
import type { CaseOutcome, ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, JsonSnapshot, UNKNOWN_ELEMENT_ID } from "./support.js";

type BoundedElements = ElementsSurface & { bounds(id: string): ElementBounds | undefined };

/**
 * The elements cases on one harness, with their readers of bounds, content boxes and names.
 */
class ElementsCheck {
  readonly #harness: ConformanceHarness;
  readonly #kit: HarnessUnderTest;

  constructor(harness: ConformanceHarness) {
    this.#harness = harness;
    this.#kit = HarnessUnderTest.of(harness);
  }

  static hasBounds(elements: ElementsSurface): elements is BoundedElements {
    return typeof elements.bounds === "function";
  }

  static isFiniteBox(box: ElementBounds | undefined): box is ElementBounds {
    return (
      box !== undefined &&
      [box.x, box.y, box.width, box.height].every(
        (value) => typeof value === "number" && Number.isFinite(value),
      ) &&
      box.width >= 0 &&
      box.height >= 0
    );
  }

  static describeBox(box: ElementBounds | undefined): string {
    return box === undefined
      ? "undefined"
      : `{ x: ${box.x}, y: ${box.y}, width: ${box.width}, height: ${box.height} }`;
  }

  static hasContentBounds(modeler: CollaborativeModeler): modeler is ContentBounded {
    return typeof modeler.contentBounds === "function";
  }

  /**
   * how far a content edge may fall short of an element's edge: a box measured on the live SVG
   * (`getBBox`) comes back in float32, which rounds 123.4 to 123.4000015…, and that rounding grows
   * with the coordinate. A thousandth of a unit, or 2^-20 of the edge where that is more, stays far
   * below a pixel and far below what a stale or unsized box misses by
   */
  static #edgeTolerance(edge: number): number {
    return Math.max(1e-3, Math.abs(edge) * 2 ** -20);
  }

  static #covers(outer: ElementBounds, inner: ElementBounds): boolean {
    const right = outer.x + outer.width;
    const bottom = outer.y + outer.height;
    return (
      inner.x >= outer.x - ElementsCheck.#edgeTolerance(outer.x) &&
      inner.y >= outer.y - ElementsCheck.#edgeTolerance(outer.y) &&
      inner.x + inner.width <= right + ElementsCheck.#edgeTolerance(right) &&
      inner.y + inner.height <= bottom + ElementsCheck.#edgeTolerance(bottom)
    );
  }

  static contentBoxOf(modeler: ContentBounded, when: string): ElementBounds | undefined {
    let box: ElementBounds | undefined;
    try {
      box = modeler.contentBounds();
    } catch (error) {
      Violation.raise(`contentBounds() threw ${when}: ${String(error)}`);
    }
    if (box === undefined) return undefined;
    if (!ElementsCheck.isFiniteBox(box)) {
      Violation.raise(
        `contentBounds() ${when} is ${ElementsCheck.describeBox(box)} — the content box must be finite with a non-negative size, or undefined when there is nothing to fit`,
      );
    }
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }

  /**
   * the content box around everything the elements surface lists: defined as soon as one element is
   * listed, and around each element's own box. An element box that is itself broken is the bounds
   * case's failure, not this one's
   */
  static expectContentAroundElements(
    modeler: ContentBounded,
    when: string,
  ): ElementBounds | undefined {
    const box = ElementsCheck.contentBoxOf(modeler, when);
    const listed = modeler.elements?.list() ?? [];
    if (box === undefined) {
      if (listed.length > 0) {
        Violation.raise(
          `contentBounds() ${when} is undefined while elements.list() reports ${listed.length} element(s) — undefined means there is nothing to fit`,
        );
      }
      return undefined;
    }
    if (modeler.elements && ElementsCheck.hasBounds(modeler.elements)) {
      for (const { id } of listed) {
        const element = modeler.elements.bounds(id);
        if (!ElementsCheck.isFiniteBox(element)) continue;
        if (!ElementsCheck.#covers(box, element)) {
          Violation.raise(
            `contentBounds() ${when} is ${ElementsCheck.describeBox(box)}, which does not cover elements.bounds('${id}') = ${ElementsCheck.describeBox(element)} — the content box holds every element (and reads the live canvas)`,
          );
        }
      }
    }
    return box;
  }

  static boxesOf(elements: BoundedElements, when: string): Map<string, ElementBounds> {
    const boxes = new Map<string, ElementBounds>();
    for (const { id } of elements.list()) {
      const box = elements.bounds(id);
      if (!ElementsCheck.isFiniteBox(box)) {
        Violation.raise(
          `elements.bounds('${id}') ${when} is ${ElementsCheck.describeBox(box)} — every listed id must give a finite box with a non-negative size`,
        );
      }
      boxes.set(id, { x: box.x, y: box.y, width: box.width, height: box.height });
    }
    return boxes;
  }

  static lettersAndDigits(value: string): string {
    return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  }

  static namesById(modeler: CollaborativeModeler): Map<string, string | undefined> | undefined {
    return modeler.elements
      ? new Map(modeler.elements.list().map((element) => [element.id, element.name]))
      : undefined;
  }

  async idsStayStable(): Promise<CaseOutcome | void> {
    const modeler = await this.#harness.create();
    try {
      const text = this.#kit.firstText();
      await modeler.importText(text);
      const elements = modeler.elements;
      if (!elements)
        return {
          skipped: "the modeler exposes no elements surface (optional) — nothing to verify",
        };
      const ids = elements.list().map((element) => element.id);
      if (new Set(ids).size !== ids.length) Violation.raise("element ids are not unique");
      await modeler.importText(text);
      const again = elements.list().map((element) => element.id);
      if (!new JsonSnapshot([...ids].sort()).sameAs([...again].sort()))
        Violation.raise("element ids are not stable across re-imports of the same text");
      if (elements.reveal(UNKNOWN_ELEMENT_ID) !== false)
        Violation.raise("reveal(unknown id) must return false");
      const firstId = ids[0];
      if (firstId !== undefined) {
        const deliveries: string[][] = [];
        const off = elements.onSelection((selected) => deliveries.push([...selected]));
        const { calls } = await this.#kit.changeEvents(modeler, () => {
          if (elements.reveal(firstId) !== true)
            Violation.raise("reveal(known id) must return true");
        });
        if (calls > 0)
          Violation.raise(
            "reveal fired onContentChanged — revealing is view behavior, not an edit",
          );
        if (!deliveries.some((delivery) => delivery.includes(firstId))) {
          Violation.raise(
            `reveal('${firstId}') delivered no selection containing the id — is it a selectable element (not a root or a label)?`,
          );
        }
        for (const delivery of deliveries) {
          for (const id of delivery) {
            if (!again.includes(id)) {
              Violation.raise(
                `onSelection reported an id that is not an element: '${id}' (label ids must resolve to their target)`,
              );
            }
          }
        }
        if (!elements.selection().includes(firstId))
          Violation.raise("selection() does not contain the revealed id");
        const seen = deliveries.length;
        off();
        // a DIFFERENT selection after the unsubscribe — re-revealing the same id would be
        // deduplicated by many engines and prove nothing
        const otherId = ids[1];
        if (otherId !== undefined) elements.reveal(otherId);
        else await this.#harness.mutate(modeler);
        await this.#kit.settle();
        if (deliveries.length !== seen) Violation.raise("onSelection delivered after unsubscribe");
      }
      // an edit to ANOTHER element must not renumber existing ids: every id still exists AND
      // (where the notation has names) still names the same element — a positional scheme keeps
      // the id strings while shifting what they point at
      const namesBefore = new Map(elements.list().map((element) => [element.id, element.name]));
      await this.#harness.mutate(modeler);
      await this.#kit.settle();
      const afterEdit = new Map(elements.list().map((element) => [element.id, element.name]));
      if (afterEdit.size <= namesBefore.size) {
        Violation.raise(
          "the harness mutate must ADD an element (the elements case verifies ids under an unrelated edit)",
        );
      }
      for (const [id, name] of namesBefore) {
        if (!afterEdit.has(id)) {
          Violation.raise(
            `element id '${id}' vanished after an unrelated edit — ids must survive edits to other elements`,
          );
        }
        if (name !== undefined && afterEdit.get(id) !== name) {
          Violation.raise(
            `element id '${id}' names a different element after an unrelated edit ('${name}' → '${String(afterEdit.get(id))}')`,
          );
        }
      }
    } finally {
      modeler.destroy();
    }
  }

  async idsSurviveExportAndImport(): Promise<CaseOutcome | void> {
    const modeler = await this.#harness.create();
    const subject = ModelerUnderTest.of(modeler);
    const others: CollaborativeModeler[] = [];
    try {
      await modeler.importText(this.#kit.firstText());
      const elements = modeler.elements;
      if (!elements)
        return {
          skipped: "the modeler exposes no elements surface (optional) — nothing to verify",
        };
      // the element the session just created is the one an in-memory id scheme gives away: its id
      // was never read back from a text
      await this.#harness.mutate(modeler);
      await this.#kit.settle();
      const session = new Map(elements.list().map((element) => [element.id, element.name]));
      const exported = subject.exportOrFail("after a user mutation");
      const expectSessionIds = (target: CollaborativeModeler, where: string): void => {
        const after = ElementsCheck.namesById(target);
        if (!after) Violation.raise(`${where} exposes no elements surface — the editor does`);
        for (const [id, name] of session) {
          if (!after.has(id)) {
            Violation.raise(
              `element id '${id}' is gone after export → import ${where} — the id a session reports must be the element's id in the document (write it back)`,
            );
          }
          // an empty name and an absent one are the same across the serializer: the contract
          // fixes ids, not how a parser reports an element without a label
          if (name !== undefined && (after.get(id) ?? "") !== name) {
            Violation.raise(
              `element id '${id}' names a different element after export → import ${where} ('${name}' → '${String(after.get(id))}')`,
            );
          }
        }
      };
      await subject.importOrFail(exported, "importText rejected the modeler's own export");
      expectSessionIds(modeler, "into the same instance");
      const fresh = await this.#harness.create();
      others.push(fresh);
      await ModelerUnderTest.of(fresh).importOrFail(
        exported,
        "a fresh instance rejected the modeler's own export",
      );
      expectSessionIds(fresh, "into a fresh instance");
      if (this.#harness.createReadonly) {
        const viewer = await this.#harness.createReadonly();
        others.push(viewer);
        await ModelerUnderTest.of(viewer).importOrFail(
          exported,
          "the viewer rejected the editor's export",
        );
        if (viewer.elements) expectSessionIds(viewer, "into the viewer");
      }
    } finally {
      modeler.destroy();
      for (const other of others) other.destroy();
    }
  }

  async peersAllocateDistinctIds(): Promise<CaseOutcome | void> {
    const text = this.#kit.firstText();
    const peers: CollaborativeModeler[] = [];
    try {
      const created: Array<Map<string, string | undefined>> = [];
      for (let count = 0; count < 2; count += 1) {
        const peer = await this.#harness.create();
        peers.push(peer);
        await peer.importText(text);
        if (!peer.elements)
          return {
            skipped: "the modeler exposes no elements surface (optional) — nothing to verify",
          };
        const before = new Set(peer.elements.list().map((element) => element.id));
        await this.#harness.mutate(peer);
        await this.#kit.settle();
        const added = new Map(
          peer.elements
            .list()
            .filter((element) => !before.has(element.id))
            .map((element) => [element.id, element.name]),
        );
        if (added.size === 0) {
          Violation.raise(
            "the harness mutate must ADD an element (the elements cases compare the ids two instances allocate)",
          );
        }
        created.push(added);
      }
      const [
        onFirst = new Map<string, string | undefined>(),
        onSecond = new Map<string, string | undefined>(),
      ] = created;
      const shared = [...onFirst.keys()].filter((id) => onSecond.has(id));
      // an id derived from the content (OWM's component_<slug>) collides when both peers create
      // the same named element — by design, and the merge reconciles identical content anyway;
      // only an id allocated regardless of the content is the recommendation's concern. An id
      // that spells out its element's name counts as derived from it
      const derivedFromContent = (id: string): boolean => {
        const name = onFirst.get(id) ?? "";
        if (name === "" || name !== (onSecond.get(id) ?? "")) return false;
        const spelled = ElementsCheck.lettersAndDigits(name);
        return spelled !== "" && ElementsCheck.lettersAndDigits(id).includes(spelled);
      };
      const allocated = shared.filter((id) => !derivedFromContent(id));
      const quoted = (ids: string[]): string => ids.map((id) => `'${id}'`).join(", ");
      if (allocated.length > 0) {
        return {
          advisories: [
            `two instances that imported the same document and each created one element, not of the same name, allocated the same id (${quoted(allocated)}) — RECOMMENDED: allocate ids for new elements that do not collide across peers (random or peer-scoped, not a per-instance counter); once both edits merge, two elements share one id`,
          ],
        };
      }
      if (shared.length > 0) {
        return {
          skipped: `both instances created an element of the same name and allocated the same id, one derived from that name (${quoted(shared)}) — such ids collide for identical content by design, so the check is inconclusive: let mutate's elements differ in content (a counter the harness shares across instances)`,
        };
      }
    } finally {
      for (const peer of peers) peer.destroy();
    }
  }

  async boundsReadTheLiveCanvas(): Promise<CaseOutcome | void> {
    const text = this.#kit.firstText();
    const modeler = await this.#harness.create();
    let viewer: CollaborativeModeler | undefined;
    try {
      await modeler.importText(text);
      const elements = modeler.elements;
      if (!elements)
        return {
          skipped: "the modeler exposes no elements surface (optional) — nothing to verify",
        };
      if (!ElementsCheck.hasBounds(elements))
        return {
          skipped: "the modeler exposes no elements.bounds (optional) — nothing to verify",
        };
      ElementsCheck.boxesOf(elements, "after an import");
      if (elements.bounds(UNKNOWN_ELEMENT_ID) !== undefined)
        Violation.raise("elements.bounds(unknown id) must return undefined");
      // what a box cached at the last import gives away: an element the session created has none,
      // a moved one keeps its old position
      const imported = new Set(elements.list().map((element) => element.id));
      await this.#harness.mutate(modeler);
      await this.#kit.settle();
      for (const { id } of elements.list().filter((element) => !imported.has(element.id))) {
        const box = elements.bounds(id);
        if (!ElementsCheck.isFiniteBox(box)) {
          Violation.raise(
            `elements.bounds('${id}') of an element created in the session is ${ElementsCheck.describeBox(box)} — bounds must read the live canvas, not the last import`,
          );
        }
      }
      const unverified: string[] = [];
      if (this.#harness.moveElement) {
        const before = ElementsCheck.boxesOf(elements, "before a move");
        const movedId = await this.#harness.moveElement(modeler);
        await this.#kit.settle();
        const was = before.get(movedId);
        if (was === undefined)
          Violation.raise(
            `moveElement returned '${movedId}', an id elements.list() did not report before the move`,
          );
        const box = ElementsCheck.boxesOf(elements, "after a move").get(movedId);
        if (box === undefined)
          Violation.raise(`'${movedId}' is gone from elements.list() after moveElement moved it`);
        if (box.x === was.x && box.y === was.y) {
          Violation.raise(
            `elements.bounds('${movedId}') did not follow a move made through the modeler's own commands (still ${ElementsCheck.describeBox(was)}) — bounds must read the live canvas, not the last import (or moveElement did not move the element)`,
          );
        }
      } else {
        unverified.push("moveElement is undefined — that a box follows a move was not verified");
      }
      if (this.#harness.viewState !== undefined) {
        const atRest = ElementsCheck.boxesOf(elements, "before a view change");
        modeler.setViewState(this.#harness.viewState);
        for (const [id, box] of ElementsCheck.boxesOf(elements, "after setViewState")) {
          if (!new JsonSnapshot(box).sameAs(atRest.get(id))) {
            Violation.raise(
              `elements.bounds('${id}') changed with the view (${ElementsCheck.describeBox(atRest.get(id))} → ${ElementsCheck.describeBox(box)}) — boxes are in diagram coordinates, which zoom and scroll leave alone`,
            );
          }
        }
      } else {
        unverified.push(
          "viewState is undefined — that boxes are independent of the view was not verified",
        );
      }
      if (this.#harness.createReadonly) {
        viewer = await this.#harness.createReadonly();
        await ModelerUnderTest.of(viewer).importOrFail(
          text,
          "the viewer rejected canonicalTexts[0]",
        );
        if (viewer.elements && ElementsCheck.hasBounds(viewer.elements)) {
          ElementsCheck.boxesOf(viewer.elements, "on the viewer after an import");
          if (viewer.elements.bounds(UNKNOWN_ELEMENT_ID) !== undefined)
            Violation.raise("the viewer's elements.bounds(unknown id) must return undefined");
        }
      }
      if (unverified.length > 0) return { skipped: unverified.join("; ") };
    } finally {
      modeler.destroy();
      viewer?.destroy();
    }
  }

  async contentBoundsCoverEveryElement(): Promise<CaseOutcome | void> {
    const modeler = await this.#harness.create();
    let viewer: CollaborativeModeler | undefined;
    try {
      if (!ElementsCheck.hasContentBounds(modeler))
        return {
          skipped: "the modeler exposes no contentBounds (optional, 1.3) — nothing to verify",
        };
      ElementsCheck.contentBoxOf(modeler, "before the first import");
      for (const [index, text] of this.#harness.canonicalTexts.entries()) {
        await ModelerUnderTest.of(modeler).importOrFail(
          text,
          `importText(canonicalTexts[${index}]) rejected`,
        );
        ElementsCheck.expectContentAroundElements(
          modeler,
          `after importing canonicalTexts[${index}]`,
        );
      }
      // a box cached at the last import gives itself away here: the element the session created
      // lies outside it, or it has none
      await this.#kit.importFirstText(modeler);
      await this.#harness.mutate(modeler);
      await this.#kit.settle();
      const atRest = ElementsCheck.expectContentAroundElements(
        modeler,
        "after a user mutation added an element",
      );
      const unverified: string[] = [];
      if (this.#harness.viewState !== undefined) {
        modeler.setViewState(this.#harness.viewState);
        const viewed = ElementsCheck.contentBoxOf(modeler, "after setViewState");
        if (!new JsonSnapshot(viewed).sameAs(atRest)) {
          Violation.raise(
            `contentBounds() changed with the view (${ElementsCheck.describeBox(atRest)} → ${ElementsCheck.describeBox(viewed)}) — the content box is in diagram coordinates, which zoom and scroll leave alone`,
          );
        }
      } else {
        unverified.push(
          "viewState is undefined — that the content box is independent of the view was not verified",
        );
      }
      if (!modeler.elements || !ElementsCheck.hasBounds(modeler.elements)) {
        unverified.push(
          "the modeler exposes no elements.bounds — that the content box covers every element was not verified",
        );
      }
      if (this.#harness.createReadonly) {
        viewer = await this.#harness.createReadonly();
        if (ElementsCheck.hasContentBounds(viewer)) {
          ElementsCheck.contentBoxOf(viewer, "on the viewer before the first import");
          await this.#kit.importFirstText(viewer, "the viewer rejected canonicalTexts[0]");
          ElementsCheck.expectContentAroundElements(viewer, "on the viewer after an import");
        }
      }
      if (unverified.length > 0) return { skipped: unverified.join("; ") };
    } finally {
      modeler.destroy();
      viewer?.destroy();
    }
  }
}

type ContentBounded = CollaborativeModeler & { contentBounds(): ElementBounds | undefined };

export const elementsCases: readonly ConformanceCase[] = [
  {
    name: "elements (when present): stable ids across re-imports and unrelated edits, reveal and selection semantics",
    run: (harness) => new ElementsCheck(harness).idsStayStable(),
  },
  {
    name: "elements (when present): ids and names survive export → import, in this and in a fresh instance",
    run: (harness) => new ElementsCheck(harness).idsSurviveExportAndImport(),
  },
  {
    name: "elements (when present, recommended): ids created on two peers at the same time do not collide",
    run: (harness) => new ElementsCheck(harness).peersAllocateDistinctIds(),
  },
  {
    name: "elements.bounds (when present): a finite box in diagram coordinates for every listed id, undefined for an unknown one, live after a new element and a move",
    run: (harness) => new ElementsCheck(harness).boundsReadTheLiveCanvas(),
  },
  {
    name: "contentBounds (when present): a finite box in diagram coordinates around every listed element, live after a new element, unchanged by zoom and scroll",
    run: (harness) => new ElementsCheck(harness).contentBoundsCoverEveryElement(),
  },
];
