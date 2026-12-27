import type { EditOutcome } from "@miragon/c4-dsl";
import type { ModelElement, Workspace } from "@miragon/c4-schema-model";
import { Forms, type TextField } from "../navigation/index.js";

/** The tags of an element or relationship as the inspector's field shows them. */
export class TagsField {
  readonly #tags: readonly string[];

  constructor(tags: readonly string[]) {
    this.#tags = tags;
  }

  /** The tags as the field shows them; `tagsOf` reads them back. */
  text(): string {
    return this.#tags.join(", ");
  }

  static tagsOf(text: string): string[] {
    return text
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag !== "");
  }

  /** The tags the workspace's element styles use that these tags don't hold yet, in style order. */
  styledSuggestions(styles: Workspace["styles"]): string[] {
    const carried = new Set(this.#tags);
    const suggested = new Set<string>();
    for (const { tag } of styles.elements) {
      if (!KIND_TAGS.has(tag) && !carried.has(tag)) suggested.add(tag);
    }
    return [...suggested];
  }
}

/** The tag the C4 colours draw an external software system with (Big Bank's "Existing System"). */
const EXTERNAL_TAG = "Existing System";

/** The tags Structurizr gives by kind; styling one of them never needs a tag of the element's own. */
const KIND_TAGS: ReadonlySet<string> = new Set([
  "Element",
  "Person",
  "Software System",
  "Container",
  "Component",
  "Group",
  "Relationship",
  "Deployment Node",
  "Infrastructure Node",
  "Software System Instance",
  "Container Instance",
]);

/** A field of the inspector, as its content describes it. */
export interface FieldSpec {
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly multiline?: boolean;
  readonly reason?: string | undefined;
  /** Read-only for the reason the note of this id gives, which several fields share. */
  readonly describedBy?: string;
  /** What follows the field and acts on it (the tags' choices). */
  readonly extras?: FieldExtras;
  commit(value: string): EditOutcome | undefined;
}

export interface FieldExtras {
  /** What the choices offer; they are drawn again only when it changes. */
  readonly signature: string;
  draw(control: FieldControl, forms: Forms): HTMLElement[];
}

/** A field as the inspector drew it, with the value it last committed. */
export interface FieldControl {
  spec: FieldSpec;
  readonly field: TextField;
  committed: string;
  readonly extras: HTMLElement | undefined;
  extrasSignature: string | undefined;
}

/** The choices of the Tags field, each one command through the inspector's commit. */
export class TagChoices {
  readonly #commit: (control: FieldControl) => boolean;

  constructor(commit: (control: FieldControl) => boolean) {
    this.#commit = commit;
  }

  /**
   * What the tags offer beside typing (SPEC 5.6): External for a software system where the styles
   * draw "Existing System", and the other tags the styles use; each choice is one command.
   */
  of(workspace: Workspace, element: ModelElement, reason: string | undefined): FieldExtras {
    const editable = reason === undefined;
    const external =
      editable &&
      element.kind === "softwareSystem" &&
      workspace.styles.elements.some(({ tag }) => tag === EXTERNAL_TAG);
    const checked = element.tags.includes(EXTERNAL_TAG);
    // A tag an archetype gives can't be taken off here.
    const inherited = checked && !element.ownTags.includes(EXTERNAL_TAG);
    const suggestions = editable
      ? new TagsField(element.tags)
          .styledSuggestions(workspace.styles)
          .filter((tag) => !external || tag !== EXTERNAL_TAG)
      : [];
    return {
      signature: JSON.stringify([external, checked, inherited, suggestions]),
      draw: (control, forms) => [
        ...(external ? [this.externalChoice(forms, control, checked, inherited)] : []),
        ...(suggestions.length > 0 ? [this.tagSuggestions(forms, control, suggestions)] : []),
      ],
    };
  }

  private commitTags(control: FieldControl, change: (tags: string[]) => string[]): boolean {
    const input = control.field.control;
    input.value = new TagsField(change(TagsField.tagsOf(input.value))).text();
    return this.#commit(control);
  }

  private externalChoice(
    forms: Forms,
    control: FieldControl,
    checked: boolean,
    inherited: boolean,
  ): HTMLElement {
    const box = forms.node("input");
    box.type = "checkbox";
    box.dataset.field = "external";
    box.dataset.focusKey = "external";
    box.checked = checked;
    box.disabled = inherited;
    const note = forms.node("span", "c4-field-note", `Sets the tag “${EXTERNAL_TAG}”.`);
    note.id = Forms.uniqueId("c4-inspector-external");
    box.setAttribute("aria-describedby", note.id);
    box.addEventListener("change", () => {
      const external = box.checked;
      const written = this.commitTags(control, (tags) => [
        ...tags.filter((tag) => tag !== EXTERNAL_TAG),
        ...(external ? [EXTERNAL_TAG] : []),
      ]);
      if (!written) box.checked = !external;
    });
    return forms.node(
      "div",
      "c4-field c4-inspector-external",
      forms.node("label", "c4-field-check", box, forms.node("span", "", "External")),
      note,
    );
  }

  private tagSuggestions(
    forms: Forms,
    control: FieldControl,
    suggestions: readonly string[],
  ): HTMLElement {
    const label = forms.node("span", "c4-field-note", "Tags with a style");
    label.id = Forms.uniqueId("c4-inspector-tag-suggestions");
    const group = forms.node("div", "c4-tag-suggestions");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", label.id);
    for (const tag of suggestions) {
      const add = forms.button(tag, "secondary", () =>
        this.commitTags(control, (tags) => [...tags.filter((own) => own !== tag), tag]),
      );
      add.classList.add("c4-tag-suggestion");
      add.setAttribute("aria-label", `Add the tag “${tag}”`);
      add.dataset.focusKey = `tag:${tag}`;
      group.append(add);
    }
    return forms.node("div", "c4-field", label, group);
  }
}
