import type { AggregateTableEntry, AggregateTableLine, AggregateTableRow } from "./rows.js";
import { randomIdSuffix } from "@miragon/modeler-diagram-js";

// The table of the "Aggregates…" dialog (guide §8): a row group per aggregate whose header cell
// spans its lines, so each line reads as the board does. Every name is a button selecting its
// stickies.

export const AGGREGATES_TABLE_LABEL = "Commands and events by aggregate";

const COLUMN_TITLES = ["Commands", "Aggregate", "Events"] as const;
const HINT = "Choose a name to select its stickies on the board.";
const EMPTY = "The board has no named aggregates.";

export interface AggregateTableOptions {
  /** A click on a name, also Enter or Space on it (`detail` 0). */
  onSelect(entry: AggregateTableEntry, event: MouseEvent): void;
}

/** Which name a button shows, so a redraw can give the focus back to the same name. */
const entryKeys = new WeakMap<Element, string>();

interface RowGroupContext {
  /** The aggregate's label and how many rows with that label came before, such as unnamed ones. */
  readonly rowKey: string;
  readonly commandsHeaderId: string;
  readonly eventsHeaderId: string;
  readonly aggregateHeaderId: string;
}

/** The elements of the aggregates table: cells, name buttons and a row group per aggregate. */
class AggregateTable {
  readonly #ownerDocument: Document;
  readonly #options: AggregateTableOptions;
  /** How often each key was given: two wordless names of one aggregate share a key. */
  readonly #keysGiven = new Map<string, number>();

  constructor(ownerDocument: Document, options: AggregateTableOptions) {
    this.#ownerDocument = ownerDocument;
    this.#options = options;
  }

  element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    ...children: Array<Node | string>
  ): HTMLElementTagNameMap[K] {
    const created = this.#ownerDocument.createElement(tag);
    created.className = className;
    created.append(...children);
    return created;
  }

  #entryButton(
    context: RowGroupContext,
    entry: AggregateTableEntry,
    line: AggregateTableLine | undefined,
  ): HTMLButtonElement {
    const button = this.element("button", "event-storming-aggregates-entry", entry.label);
    button.type = "button";
    button.dataset["entryKind"] = entry.kind;
    // An event stands on the line of every command that leads to it, so its line is part of its
    // key.
    const lineKey = entry.kind === "event" ? (line?.command?.label ?? "") : "";
    const key = [context.rowKey, entry.kind, lineKey, entry.label].join("\u0000");
    const given = this.#keysGiven.get(key) ?? 0;
    this.#keysGiven.set(key, given + 1);
    entryKeys.set(button, `${key}\u0000${given}`);
    button.addEventListener("click", (event) => this.#options.onSelect(entry, event));
    return button;
  }

  // The aggregate's header stands between commands and events, and HTML gives a row group header
  // only to the cells from its own column on, so each data cell names its headers.
  #dataCell(
    context: RowGroupContext,
    className: string,
    columnHeaderId: string,
  ): HTMLTableCellElement {
    const cell = this.element("td", `event-storming-aggregates-cell ${className}`);
    cell.headers = `${columnHeaderId} ${context.aggregateHeaderId}`;
    return cell;
  }

  rowGroup(table: HTMLTableElement, row: AggregateTableRow, context: RowGroupContext): void {
    const group = table.createTBody();
    group.className = "event-storming-aggregates-group";
    row.lines.forEach((line, index) => {
      const tableRow = group.insertRow();
      const commandCell = this.#dataCell(
        context,
        "event-storming-aggregates-commands",
        context.commandsHeaderId,
      );
      if (line.command) commandCell.append(this.#entryButton(context, line.command, line));
      tableRow.append(commandCell);
      if (index === 0) {
        const aggregateCell = this.element(
          "th",
          "event-storming-aggregates-cell event-storming-aggregates-aggregate",
          this.#entryButton(context, row.aggregate, undefined),
        );
        aggregateCell.id = context.aggregateHeaderId;
        aggregateCell.scope = "rowgroup";
        aggregateCell.rowSpan = row.lines.length;
        tableRow.append(aggregateCell);
      }
      const eventsCell = this.#dataCell(
        context,
        "event-storming-aggregates-events",
        context.eventsHeaderId,
      );
      if (line.events.length > 0) {
        eventsCell.append(
          this.element(
            "ul",
            "event-storming-aggregates-list",
            ...line.events.map((event) =>
              this.element(
                "li",
                "event-storming-aggregates-item",
                this.#entryButton(context, event, line),
              ),
            ),
          ),
        );
      }
      tableRow.append(eventsCell);
    });
  }
}

/**
 * Fills `body` with the rows. Called again on an open dialog, it gives the focus back to the name
 * that had it, else the first name, else the sentence that the board has no named aggregate, so the
 * focus stays in the dialog.
 */
export function renderAggregateTable(
  body: HTMLElement,
  rows: readonly AggregateTableRow[],
  options: AggregateTableOptions,
): void {
  const ownerDocument = body.ownerDocument;
  const builder = new AggregateTable(ownerDocument, options);
  const active = ownerDocument.activeElement;
  const hadFocus = active !== null && active !== body && body.contains(active);
  const focusedKey = active ? entryKeys.get(active) : undefined;

  if (rows.length === 0) {
    const empty = builder.element("p", "event-storming-aggregates-empty", EMPTY);
    body.replaceChildren(empty);
    if (hadFocus) {
      empty.tabIndex = -1;
      empty.focus({ preventScroll: true });
    }
    return;
  }

  // Unique in the document, also beside the tables of another board on the page.
  const idPrefix = `event-storming-aggregates-${randomIdSuffix()}`;
  const table = builder.element("table", "event-storming-aggregates-table");
  table.setAttribute("aria-label", AGGREGATES_TABLE_LABEL);
  table.createCaption().replaceChildren(HINT);
  table.caption!.className = "event-storming-aggregates-hint";
  const head = table.createTHead().insertRow();
  const [commandsHeaderId, , eventsHeaderId] = COLUMN_TITLES.map((title, column) => {
    const heading = builder.element("th", "event-storming-aggregates-heading", title);
    heading.id = `${idPrefix}-column-${column}`;
    heading.scope = "col";
    head.append(heading);
    return heading.id;
  });
  const rowsBefore = new Map<string, number>();
  rows.forEach((row, rowIndex) => {
    const occurrence = rowsBefore.get(row.aggregate.label) ?? 0;
    rowsBefore.set(row.aggregate.label, occurrence + 1);
    builder.rowGroup(table, row, {
      rowKey: `${row.aggregate.label}\u0000${occurrence}`,
      commandsHeaderId: commandsHeaderId!,
      eventsHeaderId: eventsHeaderId!,
      aggregateHeaderId: `${idPrefix}-row-${rowIndex}`,
    });
  });
  body.replaceChildren(table);

  if (!hadFocus) return;
  const buttons = [...body.querySelectorAll<HTMLButtonElement>(".event-storming-aggregates-entry")];
  (buttons.find((button) => entryKeys.get(button) === focusedKey) ?? buttons[0])?.focus();
}
