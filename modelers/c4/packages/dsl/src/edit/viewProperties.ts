import type { ViewKey } from "@miragon/c4-schema-model";
import type { ViewSite } from "../semantic/index.js";
import type { Statement, TextEdit } from "../types.js";
import type { Draft } from "./draft.js";
import { Placement } from "./place.js";
import { EditRefused } from "./refusal.js";
import { DslValue } from "./write.js";

export const MODELER_PREFIX = "c4modeler.";

export class ViewProperties {
  constructor(private readonly draft: Draft) {}

  /**
   * Sets (a value) or removes (`null`) properties of a view (SPEC 3.5 rule 8): in its last
   * `properties` block, `c4modeler.*` keys in ascending order, the same key in an earlier block
   * removed, a block that held only our keys and is emptied removed.
   */
  set(key: ViewKey, changes: ReadonlyMap<string, string | null>): void {
    if (changes.size === 0) return;
    const site = this.draft.sources.viewSite(key);
    if (site === undefined) EditRefused.refuse("verification-failed", "The view isn't written.");
    this.draft.touch(key);
    const blocks = site.propertiesBlocks;
    const last = blocks.at(-1);
    const gone: Statement[] = [];
    const edits: TextEdit[] = [];
    const inserts = new Map<string, string>();
    for (const earlier of blocks.slice(0, -1)) {
      for (const entry of earlier.entries) if (changes.has(entry.key)) gone.push(entry.statement);
    }
    const seen = new Set<string>();
    const lastEntries = last?.entries ?? [];
    for (let index = lastEntries.length - 1; index >= 0; index -= 1) {
      const entry = lastEntries[index];
      if (entry === undefined || !changes.has(entry.key)) continue;
      const value = changes.get(entry.key);
      if (seen.has(entry.key) || value === null || value === undefined) {
        gone.push(entry.statement);
      } else if (entry.value !== value) {
        const token = entry.statement.tokens[1];
        if (token === undefined) gone.push(entry.statement);
        else edits.push(Placement.replaceToken(token, new DslValue(value).quoted()));
      }
      seen.add(entry.key);
    }
    for (const [name, value] of changes) {
      if (value !== null && !seen.has(name)) inserts.set(name, value);
    }
    const emptied = blocks.filter((candidate) => {
      if (candidate === last && inserts.size > 0) return false;
      const remaining = Placement.statementChildren(candidate.statement).filter(
        (child) => !gone.includes(child),
      );
      return remaining.length === 0 && ViewProperties.#onlyModelerKeys(candidate);
    });
    this.draft.apply([
      ...edits,
      ...Placement.removals(this.draft.text, [
        ...gone.filter(
          (statement) =>
            !emptied.some((candidate) => Placement.contains(candidate.statement, statement)),
        ),
        ...emptied.map((candidate) => candidate.statement),
      ]),
    ]);
    if (inserts.size > 0) this.#insert(key, inserts);
  }

  /** New entries in the view's last `properties` block, ours in ascending order, else a new block. */
  #insert(key: ViewKey, inserts: ReadonlyMap<string, string>): void {
    const site = this.draft.sources.viewSite(key) as ViewSite;
    const sorted = [...inserts].sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    );
    const target = site.propertiesBlocks.at(-1);
    if (target === undefined) {
      const properties = Placement.block(
        "properties",
        sorted.map(([name, value]) => Placement.oneLine(DslValue.propertyLine(name, value))),
      );
      const edit = new Placement(this.draft).addChildren(site.statement, [properties], "last");
      if (edit === undefined)
        EditRefused.refuse("not-allowed", "This view's line can't be opened.");
      this.draft.apply([edit]);
      return;
    }
    const ours = target.entries.filter((entry) => entry.key.startsWith(MODELER_PREFIX));
    const groups = new Map<Statement | "end", [string, string][]>();
    for (const pair of sorted) {
      const next = ours.find((entry) => entry.key > pair[0]);
      const anchor = next?.statement ?? "end";
      groups.set(anchor, [...(groups.get(anchor) ?? []), pair]);
    }
    const insertEdits: TextEdit[] = [];
    for (const [anchor, pairs] of groups) {
      const lines = pairs.map(([name, value]) =>
        Placement.oneLine(DslValue.propertyLine(name, value)),
      );
      if (anchor !== "end") {
        insertEdits.push(new Placement(this.draft).insertBefore(anchor, lines));
        continue;
      }
      const after = ours.at(-1)?.statement;
      insertEdits.push(
        after === undefined
          ? new Placement(this.draft).insertLastChild(target.statement, lines)
          : new Placement(this.draft).insertAfter(after, lines),
      );
    }
    this.draft.apply(insertEdits);
  }

  /** Nothing but `c4modeler.*` entries and blank lines: a comment or another key keeps the block. */
  static #onlyModelerKeys(block: ViewSite["propertiesBlocks"][number]): boolean {
    const children = (block.statement.block?.children ?? []).filter(
      (child) => child.kind !== "blank",
    );
    return (
      children.length === block.entries.length &&
      block.entries.every((entry) => entry.key.startsWith(MODELER_PREFIX))
    );
  }
}
