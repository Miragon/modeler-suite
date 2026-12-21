import type {
  DiagnosticCode,
  ElementId,
  FieldName,
  IdentifierMode,
  ImpliedStrategy,
  MetadataSymbols,
} from "@miragon/c4-schema-model";
import type { RawBlock, Statement, TextRange, Token } from "../types.js";
import type { ArchetypeBase, ArchetypeRecord, Context } from "./context.js";
import type {
  DeploymentRecord,
  ElementRecord,
  GroupRecord,
  OpaqueSite,
  ReferenceSite,
  RelationshipRecord,
  StyleRecord,
  Target,
  ViewRecord,
} from "./records.js";
import { Reporter } from "./report.js";
import type {
  StatementRole,
  Values,
  TerminologyWords,
  PendingTerm,
  NoRelationshipSite,
  DynamicStepSite,
  DiagnosticSite,
} from "./sites.js";
import { Constants } from "./values.js";
import { WorkspaceHead } from "./workspaceHead.js";

type BulkRelationshipField = "description" | "technology" | "tags" | "url";

/** The mutable state of one build: records, register, diagnostics and the statement index. */
export class Build {
  readonly report: Reporter;
  readonly constants = new Constants();
  readonly workspaceHead = new WorkspaceHead();
  readonly #statements: Statement[] = [];
  readonly #statementIndex: Map<Statement, number> = new Map();
  readonly #parents: Map<Statement, Statement | undefined> = new Map();
  readonly #roles: Map<Statement, StatementRole> = new Map();
  readonly #contexts: Map<Statement, Context> = new Map();
  #mode: IdentifierMode = "flat";
  readonly #modeChanges: { readonly offset: number; readonly mode: IdentifierMode }[] = [];
  #strategy: ImpliedStrategy = "unless-any";
  readonly #register: Map<string, Target> = new Map();
  readonly #archetypes: Map<ArchetypeBase, Map<string, ArchetypeRecord>> = new Map();
  readonly #elements: ElementRecord[] = [];
  readonly #names: Set<string> = new Set();
  readonly #relationships: RelationshipRecord[] = [];
  readonly #groups: GroupRecord[] = [];
  readonly #deployments: DeploymentRecord[] = [];
  readonly #views: ViewRecord[] = [];
  readonly #viewKeys: Set<string> = new Set();
  readonly #styles: StyleRecord[] = [];
  readonly #themes: string[] = [];
  readonly #terms: Map<string, string> = new Map();
  #metadataSymbols: MetadataSymbols | undefined = undefined;
  readonly #outside: Values[] = [];
  #modelStatement: Statement | undefined = undefined;
  #viewsStatement: Statement | undefined = undefined;
  #stylesStatement: Statement | undefined = undefined;
  readonly #modelProperties: Map<string, string> = new Map();
  #openWorld: boolean = false;
  readonly #opaque: OpaqueSite[] = [];
  readonly #references: ReferenceSite[] = [];
  readonly #dynamicSteps: DynamicStepSite[] = [];
  readonly #noRelationships: NoRelationshipSite[] = [];
  readonly #uncheckedSteps: { readonly view: ViewRecord; readonly statement: Statement }[] = [];
  readonly #pendingTerms: PendingTerm[] = [];
  readonly #instances: Map<ElementRecord, string[]> = new Map();
  readonly #bulkElementFields: Set<FieldName> = new Set();
  readonly #bulkRelationshipFields: Set<BulkRelationshipField> = new Set();
  readonly #deploymentEnvironments: Statement[] = [];
  private anonymous = 0;
  private notEditableViewReported = false;

  constructor(readonly text: string) {
    this.report = new Reporter(text);
    for (const base of [
      "group",
      "element",
      "person",
      "softwareSystem",
      "container",
      "component",
      "deploymentNode",
      "infrastructureNode",
      "relationship",
    ] as const) {
      this.#archetypes.set(base, new Map());
    }
  }

  get statements(): readonly Statement[] {
    return this.#statements;
  }

  get statementIndex(): ReadonlyMap<Statement, number> {
    return this.#statementIndex;
  }

  get parents(): ReadonlyMap<Statement, Statement | undefined> {
    return this.#parents;
  }

  get roles(): ReadonlyMap<Statement, StatementRole> {
    return this.#roles;
  }

  get contexts(): ReadonlyMap<Statement, Context> {
    return this.#contexts;
  }

  get mode(): IdentifierMode {
    return this.#mode;
  }

  get modeChanges(): readonly { readonly offset: number; readonly mode: IdentifierMode }[] {
    return this.#modeChanges;
  }

  get strategy(): ImpliedStrategy {
    return this.#strategy;
  }

  get register(): ReadonlyMap<string, Target> {
    return this.#register;
  }

  get archetypes(): ReadonlyMap<ArchetypeBase, ReadonlyMap<string, ArchetypeRecord>> {
    return this.#archetypes;
  }

  get elements(): readonly ElementRecord[] {
    return this.#elements;
  }

  get relationships(): readonly RelationshipRecord[] {
    return this.#relationships;
  }

  get groups(): readonly GroupRecord[] {
    return this.#groups;
  }

  get deployments(): readonly DeploymentRecord[] {
    return this.#deployments;
  }

  get views(): readonly ViewRecord[] {
    return this.#views;
  }

  get viewKeys(): ReadonlySet<string> {
    return this.#viewKeys;
  }

  get styles(): readonly StyleRecord[] {
    return this.#styles;
  }

  get themes(): readonly string[] {
    return this.#themes;
  }

  /** Top-level statements other than `workspace` and the directives (SPEC 3.8 rule 2). */
  get outside(): readonly Values[] {
    return this.#outside;
  }

  get modelStatement(): Statement | undefined {
    return this.#modelStatement;
  }

  get viewsStatement(): Statement | undefined {
    return this.#viewsStatement;
  }

  get stylesStatement(): Statement | undefined {
    return this.#stylesStatement;
  }

  get modelProperties(): ReadonlyMap<string, string> {
    return this.#modelProperties;
  }

  get openWorld(): boolean {
    return this.#openWorld;
  }

  get opaque(): readonly OpaqueSite[] {
    return this.#opaque;
  }

  get references(): readonly ReferenceSite[] {
    return this.#references;
  }

  get dynamicSteps(): readonly DynamicStepSite[] {
    return this.#dynamicSteps;
  }

  get noRelationships(): readonly NoRelationshipSite[] {
    return this.#noRelationships;
  }

  /** Animation steps the builder couldn't follow (an expression it doesn't evaluate there). */
  get uncheckedSteps(): readonly { readonly view: ViewRecord; readonly statement: Statement }[] {
    return this.#uncheckedSteps;
  }

  get pendingTerms(): readonly PendingTerm[] {
    return this.#pendingTerms;
  }

  get instances(): ReadonlyMap<ElementRecord, readonly string[]> {
    return this.#instances;
  }

  get bulkElementFields(): ReadonlySet<FieldName> {
    return this.#bulkElementFields;
  }

  get bulkRelationshipFields(): ReadonlySet<BulkRelationshipField> {
    return this.#bulkRelationshipFields;
  }

  get deploymentEnvironments(): readonly Statement[] {
    return this.#deploymentEnvironments;
  }

  /** Claims the kind, parent and name of an element; false when an element above has them. */
  claimName(scope: string): boolean {
    if (this.#names.has(scope)) return false;
    this.#names.add(scope);
    return true;
  }

  /** `!identifiers`: the mode from this statement on. */
  switchMode(mode: IdentifierMode, offset: number): void {
    this.#mode = mode;
    this.#modeChanges.push({ offset, mode });
  }

  useImpliedStrategy(strategy: ImpliedStrategy): void {
    this.#strategy = strategy;
  }

  /** Something the modeler does not read (a script, an include) may define what nothing here does. */
  openTheWorld(): void {
    this.#openWorld = true;
  }

  addArchetype(base: ArchetypeBase, name: string, archetype: ArchetypeRecord): void {
    this.#archetypes.get(base)?.set(name, archetype);
  }

  addElement(record: ElementRecord): void {
    this.#elements.push(record);
  }

  addRelationship(record: RelationshipRecord): void {
    this.#relationships.push(record);
  }

  addGroup(record: GroupRecord): void {
    this.#groups.push(record);
  }

  addDeployment(record: DeploymentRecord): void {
    this.#deployments.push(record);
  }

  addDeploymentEnvironment(statement: Statement): void {
    this.#deploymentEnvironments.push(statement);
  }

  addInstance(target: ElementRecord, identifier: string): void {
    this.#instances.set(target, [...(this.#instances.get(target) ?? []), identifier]);
  }

  addView(record: ViewRecord): void {
    this.#views.push(record);
    this.#viewKeys.add(record.key);
  }

  addStyle(record: StyleRecord): void {
    this.#styles.push(record);
  }

  addTheme(theme: string): void {
    this.#themes.push(theme);
  }

  get terminology(): TerminologyWords {
    return {
      ...Object.fromEntries(this.#terms),
      ...(this.#metadataSymbols === undefined ? {} : { metadataSymbols: this.#metadataSymbols }),
    };
  }

  /** A term of the `terminology` block (`person "Actor"`), by its keyword in lower case. */
  nameTerm(term: string, word: string): void {
    this.#terms.set(term, word);
  }

  /** The `metadataSymbols` of the `terminology` block. */
  useMetadataSymbols(symbols: MetadataSymbols): void {
    this.#metadataSymbols = symbols;
  }

  addOutside(values: Values): void {
    this.#outside.push(values);
  }

  openModel(statement: Statement): void {
    this.#modelStatement = statement;
  }

  openViews(statement: Statement): void {
    this.#viewsStatement = statement;
  }

  /** The first `styles` block: where a new style goes. */
  openStyles(statement: Statement): void {
    this.#stylesStatement ??= statement;
  }

  setModelProperty(name: string, value: string): void {
    this.#modelProperties.set(name, value);
  }

  addReference(site: ReferenceSite): void {
    this.#references.push(site);
  }

  addDynamicStep(site: DynamicStepSite): void {
    this.#dynamicSteps.push(site);
  }

  addNoRelationship(site: NoRelationshipSite): void {
    this.#noRelationships.push(site);
  }

  skipStepCheck(view: ViewRecord, statement: Statement): void {
    this.#uncheckedSteps.push({ view, statement });
  }

  deferTerm(term: PendingTerm): void {
    this.#pendingTerms.push(term);
  }

  markBulkElementField(field: FieldName): void {
    this.#bulkElementFields.add(field);
  }

  markBulkRelationshipField(field: BulkRelationshipField): void {
    this.#bulkRelationshipFields.add(field);
  }

  record(statement: Statement, parent: Statement | undefined, context: Context): void {
    this.#statementIndex.set(statement, this.statements.length);
    this.#statements.push(statement);
    this.#parents.set(statement, parent);
    this.#contexts.set(statement, context);
  }

  role(statement: Statement, role: StatementRole): void {
    this.#roles.set(statement, role);
  }

  indexOf(statement: Statement): number {
    return this.statementIndex.get(statement) ?? -1;
  }

  values(statement: Statement, context: Context): Values {
    const read = (token: Token) => {
      const { value, unknown } = this.constants.tokenValue(token);
      for (const name of unknown) {
        this.report.note({
          code: "unknown-constant",
          severity: "warning",
          message: `No !const or !var before this line defines ${name}, so it stays as written. Define the constant above, or remove the reference.`,
          range: token.range,
          anchor: () => `${context.anchor()}${this.report.statementText(statement.head)}`,
        });
      }
      return value;
    };
    const tokens = statement.tokens.map(read);
    const keyword = tokens[0] ?? "";
    return {
      statement,
      tokens,
      assignee: statement.assignee === undefined ? undefined : read(statement.assignee),
      keyword,
      lower: keyword.toLowerCase(),
      substituted: statement.tokens.map((token) => token.substitutes),
    };
  }

  /** The identity of a statement for a diagnostic: its block's prefix and its first line. */
  anchor(statement: Statement, context: Context): () => string {
    return () => `${context.anchor()}${this.report.statementText(statement.head)}`;
  }

  tokenRange(statement: Statement, token: number | undefined): TextRange {
    if (token === undefined) return statement.head;
    return statement.tokens[token]?.range ?? statement.head;
  }

  incompatible(
    values: Values,
    context: Context,
    message: string,
    { code = "invalid-statement", token }: DiagnosticSite = {},
  ): void {
    this.report.incompatible({
      code,
      message,
      range: this.tokenRange(values.statement, token),
      anchor: this.anchor(values.statement, context),
    });
  }

  /** Unresolved references are compatibility errors in a closed world, warnings in an open one (SPEC 3.8). */
  unresolved(values: Values, context: Context, token: number | undefined, message: string): void {
    const range = this.tokenRange(values.statement, token);
    const anchor = this.anchor(values.statement, context);
    if (this.openWorld) {
      this.report.note({
        code: "unresolved-reference",
        severity: "warning",
        message,
        range,
        anchor,
      });
    } else {
      this.report.incompatible({ code: "unresolved-reference", message, range, anchor });
    }
  }

  reject(
    values: Values,
    context: Context,
    message: string,
    { code, token }: DiagnosticSite & { readonly code: DiagnosticCode },
  ) {
    this.report.reject(
      code,
      message,
      this.tokenRange(values.statement, token),
      this.anchor(values.statement, context),
    );
  }

  /** Registers an identifier; false, with the reject of SPEC 3.8 rule 3, when it is taken. */
  registerKey(key: string, target: Target, values: Values, context: Context): boolean {
    const lower = key.toLowerCase();
    if (this.register.has(lower)) {
      this.report.reject(
        "duplicate-identifier",
        `The identifier “${key}” is already in use (identifiers ignore case). Give this one another identifier.`,
        values.statement.assignee?.range ?? values.statement.head,
        this.anchor(values.statement, context),
      );
      return false;
    }
    this.#register.set(lower, target);
    return true;
  }

  /** Stands in for Structurizr's UUID of an anonymous item: no text can name it. */
  anonymousKey(): string {
    this.anonymous += 1;
    return `\u0000${this.anonymous}`;
  }

  /**
   * `DslContext.getElement`: in hierarchical mode, first under the keys of the element in scope
   * and its ancestors (or the environment), then the identifier as a top-level key.
   */
  lookup(
    identifier: string,
    context: Context,
    accept: (target: Target) => boolean = () => true,
  ): { readonly target: Target; readonly relativeTo: ElementRecord | undefined } | undefined {
    const lower = identifier.toLowerCase();
    const at = (key: string) => {
      const found = this.register.get(key);
      return found && !Build.#namesRelationship(found) && accept(found) ? found : undefined;
    };
    if (this.mode === "hierarchical") {
      for (let scope: ElementRecord | undefined = context.element; scope; scope = scope.parent) {
        const found = at(`${scope.registerKey}.${lower}`);
        if (found) return { target: found, relativeTo: scope };
      }
      for (
        let scope: DeploymentRecord | undefined = context.deployment;
        scope;
        scope = scope.parent
      ) {
        const found = at(`${scope.registerKey}.${lower}`);
        if (found) return { target: found, relativeTo: undefined };
      }
      const inEnvironment =
        context.deployment === undefined && context.environmentKey !== undefined
          ? at(`${context.environmentKey}.${lower}`)
          : undefined;
      if (inEnvironment) return { target: inEnvironment, relativeTo: undefined };
    }
    const found = at(lower);
    return found ? { target: found, relativeTo: undefined } : undefined;
  }

  /** A relationship written in a deployment context: identified, but not in the static model. */
  deploymentRelationshipNamed(identifier: string): boolean {
    const found = this.register.get(identifier.toLowerCase());
    return found?.type === "deployment" && found.kind === "deploymentRelationship";
  }

  relationshipNamed(identifier: string): RelationshipRecord | undefined {
    const found = this.register.get(identifier.toLowerCase());
    return found?.type === "relationship" ? found : undefined;
  }

  addOpaque(node: Statement | RawBlock): void {
    this.#opaque.push({ node, text: this.text.slice(node.range.start, node.range.end) });
  }

  /** One info for the whole workspace: the canvas opens only the four static view types. */
  reportNotEditableView(values: Values, context: Context): void {
    if (this.notEditableViewReported) return;
    this.notEditableViewReported = true;
    this.report.note({
      code: "view-type-not-editable",
      severity: "info",
      message:
        "Dynamic, deployment, filtered, custom and image views stay as written and are listed under Views, but only landscape, context, container and component views open on the canvas. Edit the others in the text.",
      range: values.statement.head,
      anchor: this.anchor(values.statement, context),
    });
  }

  elementId(record: ElementRecord | undefined): () => ElementId | undefined {
    return () => record?.id;
  }

  static #namesRelationship(target: Target): boolean {
    return (
      target.type === "relationship" ||
      (target.type === "deployment" && target.kind === "deploymentRelationship")
    );
  }
}
