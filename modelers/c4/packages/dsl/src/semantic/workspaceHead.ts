import type { Statement } from "../types.js";
import type { WorkspaceInfo } from "./sites.js";

/** What the `workspace` statements give: their count, the name, the description and what it extends. */
export class WorkspaceHead {
  #info: WorkspaceInfo = {
    statement: undefined,
    extendsSource: undefined,
    name: "",
    description: "",
    nameToken: undefined,
    descriptionToken: undefined,
    nameStatements: [],
    descriptionStatements: [],
  };
  #count = 0;

  get info(): WorkspaceInfo {
    return this.#info;
  }

  /** How many `workspace` statements the file holds; one is all it may. */
  get count(): number {
    return this.#count;
  }

  countStatement(): void {
    this.#count += 1;
  }

  /** The `workspace` statement of the file; its head names, describes or extends it. */
  open(statement: Statement): void {
    this.#info = { ...this.#info, statement };
  }

  /** `workspace extends <file|url>`: another workspace this one builds on. */
  extend(source: string | undefined): void {
    this.#info = { ...this.#info, extendsSource: source };
  }

  /** `workspace [name] [description]`: the name and description the head gives, by token. */
  readHead(tokens: readonly string[]): void {
    this.#info = {
      ...this.#info,
      name: tokens[1] ?? "",
      description: tokens[2] ?? "",
      nameToken: tokens.length > 1 ? 1 : undefined,
      descriptionToken: tokens.length > 2 ? 2 : undefined,
    };
  }

  /** A `name` statement in the workspace block; `name` is undefined when it is malformed. */
  name(statement: Statement, name: string | undefined): void {
    const { nameStatements } = this.#info;
    this.#info = {
      ...this.#info,
      ...(name === undefined ? {} : { name }),
      nameStatements: [...nameStatements, statement],
    };
  }

  /** A `description` statement in the workspace block; undefined when it is malformed. */
  describe(statement: Statement, description: string | undefined): void {
    const { descriptionStatements } = this.#info;
    this.#info = {
      ...this.#info,
      ...(description === undefined ? {} : { description }),
      descriptionStatements: [...descriptionStatements, statement],
    };
  }
}
