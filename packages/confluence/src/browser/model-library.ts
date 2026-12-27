import type { ConfluenceNotation } from "../core/index.js";
import type { CustomContentModels, ModelSummary } from "../confluence/index.js";
import { updatedLabel } from "./updated-label.js";

/** One notation of the library: its models in Confluence and the icon the app shows for it. */
export interface LibraryNotation {
  readonly notation: ConfluenceNotation;
  readonly models: CustomContentModels;
  readonly iconUrl: string;
}

export interface ModelLibraryOptions {
  /** Where the library renders its toolbar, its notation tabs and its table. */
  root: HTMLElement;
  notations: readonly LibraryNotation[];
  spaceId: string;
  /** What choosing a model or creating one does: open it. */
  onOpen(model: ModelSummary): void | Promise<void>;
}

interface Entry {
  readonly model: ModelSummary;
  readonly kind: LibraryNotation;
}

const ALL = "all";

/**
 * Every notation's models in a space, as Confluence lists its own content: a search, a tab per
 * notation with its count, a "Create" menu and a table, newest first.
 */
export class ModelLibrary {
  readonly #options: ModelLibraryOptions;
  readonly #tabs = Object.assign(document.createElement("div"), { className: "tabs" });
  readonly #table = document.createElement("div");
  readonly #status = Object.assign(document.createElement("p"), { className: "status" });
  readonly #form = Object.assign(document.createElement("form"), { className: "new-model" });
  readonly #menu = Object.assign(document.createElement("div"), {
    className: "menu",
    hidden: true,
  });
  #entries: Entry[] = [];
  #filter = ALL;
  #query = "";

  constructor(options: ModelLibraryOptions) {
    this.#options = options;
    this.#tabs.setAttribute("role", "tablist");
    this.#status.setAttribute("role", "status");
    this.#form.hidden = true;
    options.root.replaceChildren(
      this.#toolbar(),
      this.#menu,
      this.#form,
      this.#tabs,
      this.#status,
      this.#table,
    );
    document.addEventListener("click", (event) => {
      if (!this.#menu.contains(event.target as Node)) this.#menu.hidden = true;
    });
  }

  /** Loads every notation's models; a notation that fails to load is named in the status line. */
  async render(): Promise<void> {
    const { notations, spaceId } = this.#options;
    const lists = await Promise.allSettled(notations.map((kind) => kind.models.list(spaceId)));
    const failed: string[] = [];
    this.#entries = lists.flatMap((list, index) => {
      const kind = notations[index]!;
      if (list.status === "rejected") {
        failed.push(kind.notation.collectionName);
        return [];
      }
      return list.value.map((model) => ({ model, kind }));
    });
    this.#entries.sort(
      (left, right) =>
        (right.model.updatedAt?.getTime() ?? 0) - (left.model.updatedAt?.getTime() ?? 0),
    );
    this.#status.textContent = failed.length > 0 ? `Couldn't load ${failed.join(", ")}.` : "";
    this.#show();
  }

  #toolbar(): HTMLElement {
    const toolbar = Object.assign(document.createElement("div"), { className: "toolbar" });
    const search = Object.assign(document.createElement("input"), {
      type: "search",
      placeholder: "Search models",
    });
    search.setAttribute("aria-label", "Search models");
    search.addEventListener("input", () => {
      this.#query = search.value.trim().toLowerCase();
      this.#show();
    });
    const create = Object.assign(document.createElement("button"), {
      type: "button",
      className: "primary",
      textContent: "Create ▾",
    });
    create.setAttribute("aria-haspopup", "menu");
    create.addEventListener("click", (event) => {
      event.stopPropagation();
      this.#menu.hidden = !this.#menu.hidden;
    });
    this.#menu.setAttribute("role", "menu");
    this.#menu.append(...this.#options.notations.map((kind) => this.#menuItem(kind)));
    toolbar.append(
      search,
      Object.assign(document.createElement("span"), { className: "spacer" }),
      create,
    );
    return toolbar;
  }

  #menuItem(kind: LibraryNotation): HTMLButtonElement {
    const item = Object.assign(document.createElement("button"), { type: "button" });
    item.setAttribute("role", "menuitem");
    item.append(ModelLibrary.#icon(kind), kind.notation.name);
    item.addEventListener("click", () => {
      this.#menu.hidden = true;
      this.#askTitle(kind);
    });
    return item;
  }

  #askTitle(kind: LibraryNotation): void {
    const title = Object.assign(document.createElement("input"), {
      placeholder: "Title",
      required: true,
    });
    title.id = "new-model-title";
    const label = Object.assign(document.createElement("label"), { htmlFor: title.id });
    label.append(ModelLibrary.#icon(kind), `New ${kind.notation.name}`);
    const create = Object.assign(document.createElement("button"), {
      type: "submit",
      className: "primary",
      textContent: "Create",
    });
    const cancel = Object.assign(document.createElement("button"), {
      type: "button",
      textContent: "Cancel",
    });
    cancel.addEventListener("click", () => (this.#form.hidden = true));
    this.#form.replaceChildren(label, title, create, cancel);
    this.#form.onsubmit = (event) => {
      event.preventDefault();
      void this.#create(kind, title.value.trim());
    };
    this.#form.hidden = false;
    title.focus();
  }

  async #create(kind: LibraryNotation, title: string): Promise<void> {
    if (!title) return;
    this.#status.textContent = "Creating…";
    try {
      const { spaceId, onOpen } = this.#options;
      await onOpen(await kind.models.create(spaceId, title, kind.notation.newModelText(title)));
    } catch (error) {
      this.#status.textContent = `Couldn't create it. ${String(error)}`;
    }
  }

  #show(): void {
    this.#showTabs();
    const shown = this.#entries.filter(
      ({ model, kind }) =>
        (this.#filter === ALL || kind.notation.moduleKey === this.#filter) &&
        model.title.toLowerCase().includes(this.#query),
    );
    if (shown.length === 0) {
      this.#table.replaceChildren(
        Object.assign(document.createElement("p"), {
          className: "empty",
          textContent:
            this.#entries.length === 0
              ? "Nothing in this space yet. Create the first model with Create."
              : "No model matches.",
        }),
      );
      return;
    }
    const table = document.createElement("table");
    const head = table.createTHead().insertRow();
    for (const column of ["Title", "Notation", "Last updated", "Version"]) {
      head.append(Object.assign(document.createElement("th"), { textContent: column }));
    }
    const body = table.createTBody();
    for (const entry of shown) body.append(this.#row(entry));
    this.#table.replaceChildren(table);
  }

  #showTabs(): void {
    const tab = (key: string, label: string, count: number, kind?: LibraryNotation) => {
      const button = Object.assign(document.createElement("button"), { type: "button" });
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(this.#filter === key));
      if (kind) button.append(ModelLibrary.#icon(kind));
      button.append(
        label,
        Object.assign(document.createElement("span"), {
          className: "count",
          textContent: String(count),
        }),
      );
      button.addEventListener("click", () => {
        this.#filter = key;
        this.#show();
      });
      return button;
    };
    this.#tabs.replaceChildren(
      tab(ALL, "All", this.#entries.length),
      ...this.#options.notations.map((kind) =>
        tab(
          kind.notation.moduleKey,
          kind.notation.collectionName,
          this.#entries.filter((entry) => entry.kind === kind).length,
          kind,
        ),
      ),
    );
  }

  #row({ model, kind }: Entry): HTMLTableRowElement {
    const row = document.createElement("tr");
    const open = Object.assign(document.createElement("button"), {
      type: "button",
      className: "link",
    });
    open.append(ModelLibrary.#icon(kind), model.title);
    open.addEventListener("click", () => void this.#options.onOpen(model));
    const lozenge = Object.assign(document.createElement("span"), {
      className: "lozenge",
      textContent: kind.notation.name,
    });
    const cells: (string | Node)[] = [
      open,
      lozenge,
      updatedLabel(model.updatedAt),
      String(model.version.number),
    ];
    for (const content of cells) row.insertCell().append(content);
    return row;
  }

  static #icon(kind: LibraryNotation): HTMLImageElement {
    return Object.assign(document.createElement("img"), {
      className: "icon",
      src: kind.iconUrl,
      alt: "",
    });
  }
}
