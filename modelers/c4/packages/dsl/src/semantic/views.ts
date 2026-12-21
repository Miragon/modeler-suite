/*
 * The `views` block (R-DSL §11): view heads with their keys and scopes, `include` / `exclude`
 * terms, `autoLayout`, titles, descriptions, `default`, animations, dynamic steps and image
 * sources. A keyless view gets the key Structurizr's `generateViewKey` gives it (SPEC 4.2).
 */
import {
  generateViewKey,
  type AutoLayout,
  type ElementKind,
  type ViewType,
} from "@miragon/c4-schema-model";
import type { Context } from "./context.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { ElementRecord, ViewRecord } from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";
import { STATIC_TYPES, ViewContentStatements } from "./viewContent.js";

interface Head {
  readonly type: ViewType;
  readonly grammar: string;
  /** Token index of the scope, the key, the description and the custom view's title. */
  readonly scope?: number;
  readonly key: number;
  readonly description?: number;
  readonly title?: number;
  readonly maximum: number;
  readonly scopeKinds?: readonly ElementKind[];
  readonly wildcard?: boolean;
}

const HEADS: Readonly<Record<string, Head>> = {
  systemlandscape: {
    type: "systemLandscape",
    grammar: "systemLandscape [key] [description] {",
    key: 1,
    description: 2,
    maximum: 3,
  },
  systemcontext: {
    type: "systemContext",
    grammar: "systemContext <software system identifier> [key] [description] {",
    scope: 1,
    key: 2,
    description: 3,
    maximum: 4,
    scopeKinds: ["softwareSystem"],
  },
  container: {
    type: "container",
    grammar: "container <software system identifier> [key] [description] {",
    scope: 1,
    key: 2,
    description: 3,
    maximum: 4,
    scopeKinds: ["softwareSystem"],
  },
  component: {
    type: "component",
    grammar: "component <container identifier> [key] [description] {",
    scope: 1,
    key: 2,
    description: 3,
    maximum: 4,
    scopeKinds: ["container"],
  },
  dynamic: {
    type: "dynamic",
    grammar: "dynamic <*|software system identifier|container identifier> [key] [description] {",
    scope: 1,
    key: 2,
    description: 3,
    maximum: 4,
    scopeKinds: ["softwareSystem", "container"],
    wildcard: true,
  },
  deployment: {
    type: "deployment",
    grammar: "deployment <*|software system identifier> <environment> [key] [description] {",
    scope: 1,
    key: 3,
    description: 4,
    maximum: 5,
    scopeKinds: ["softwareSystem"],
    wildcard: true,
  },
  custom: {
    type: "custom",
    grammar: "custom [key] [title] [description] {",
    key: 1,
    title: 2,
    description: 3,
    maximum: 4,
  },
  image: {
    type: "image",
    grammar: "image <*|element identifier> [key] {",
    scope: 1,
    key: 2,
    maximum: 3,
    wildcard: true,
  },
  filtered: {
    type: "filtered",
    grammar: "filtered <baseKey> <include|exclude> <tags> [key] [description]",
    key: 4,
    description: 5,
    maximum: 6,
  },
};

const VIEW_KEY = /^[a-zA-Z0-9_-]+$/;

export class ViewStatements {
  constructor(private readonly build: Build) {}

  /** A view statement in `views`. */
  createView(values: Values, context: Context): Outcome {
    const head = HEADS[values.lower];
    if (head === undefined) return undefined;
    const statement = values.statement;
    this.build.role(statement, "view");
    new StatementShape(this.build).checkArity(values, context, {
      grammar: head.grammar,
      minimum: head.type === "filtered" ? 4 : head.scope === undefined ? 1 : 2,
      maximum: head.maximum,
    });
    const scope = this.#resolveScope(values, context, head);
    const keyed = this.#viewKey(values, context, head);
    const environment =
      head.type === "deployment" ? this.#checkEnvironment(values, context) : undefined;
    const baseKey = head.type === "filtered" ? this.#filteredBase(values, context) : undefined;
    const record: ViewRecord = {
      type: "view",
      order: this.build.views.length,
      viewType: head.type,
      statement,
      key: keyed.key,
      keyGenerated: keyed.generated,
      keyToken: keyed.token,
      scopeToken: head.scope,
      scopeText: head.scope === undefined ? undefined : values.tokens[head.scope],
      scope: scope.element,
      scopeValid: scope.valid,
      baseKey,
      environment,
      positionalDescriptionToken: ViewStatements.#tokenIfPresent(values, head.description),
      positionalTitleToken: ViewStatements.#tokenIfPresent(values, head.title),
      title: head.title === undefined ? undefined : values.tokens[head.title],
      description: head.description === undefined ? undefined : values.tokens[head.description],
      titleStatements: [],
      descriptionStatements: [],
      defaultStatements: [],
      autoLayoutStatements: [],
      autoLayout: undefined,
      contents: [],
      animations: [],
      animationSteps: [],
      propertiesBlocks: [],
      properties: new Map(),
      unsupported: false,
    };
    this.build.addView(record);
    if (!STATIC_TYPES.has(head.type)) this.build.reportNotEditableView(values, context);
    const opened: Context = { kind: "view", view: record, anchor: () => `${record.key} ` };
    if (head.type === "filtered" && statement.block === undefined) return "leaf";
    return head.type === "filtered"
      ? opened
      : new StatementShape(this.build).requireBlock(values, context, opened);
  }

  /** The statements of a view's block. */
  viewStatement(values: Values, context: Context): Outcome {
    const view = context.view;
    if (view === undefined) return undefined;
    const common = this.#commonViewStatement(values, context, view);
    if (common !== undefined) return common;
    switch (view.viewType) {
      case "dynamic":
        return new ViewContentStatements(this.build).dynamicStatement(values, context, view);
      case "image":
        return new ViewContentStatements(this.build).imageStatement(values, context);
      case "filtered":
        return undefined;
      default:
        return new ViewContentStatements(this.build).contentStatement(values, context, view);
    }
  }

  /** A line of an `animation { }` block: one step. */
  animationStep(values: Values, context: Context): Outcome {
    this.build.role(values.statement, "animationStep");
    new ViewContentStatements(this.build).animationTerms(values, context, 0);
    return "leaf";
  }

  /** `url` and `properties` of a dynamic step's (refused) block. */
  stepStatement(values: Values, _context: Context): Outcome {
    if (values.lower === "url") {
      this.build.role(values.statement, "url");
      return "leaf";
    }
    return undefined;
  }

  static isViewKeyword(lower: string): boolean {
    return Object.hasOwn(HEADS, lower);
  }

  static #tokenIfPresent(values: Values, token: number | undefined): number | undefined {
    return token !== undefined && token < values.tokens.length ? token : undefined;
  }

  #resolveScope(
    values: Values,
    context: Context,
    head: Head,
  ): { readonly element: ElementRecord | undefined; readonly valid: boolean } {
    if (head.scope === undefined || head.type === "filtered")
      return { element: undefined, valid: true };
    const written = values.tokens[head.scope];
    if (written === undefined) return { element: undefined, valid: false };
    if (head.wildcard && written === "*") return { element: undefined, valid: true };
    const found = this.build.lookup(written, context);
    const element = found?.target.type === "element" ? found.target : undefined;
    if (element) {
      this.build.addReference({
        statement: values.statement,
        token: head.scope,
        kind: "view-scope",
        written,
        exact: true,
        relativeTo: found?.relativeTo,
        target: element,
      });
    }
    if (head.type === "image") return { element, valid: found !== undefined };
    const valid = element !== undefined && (head.scopeKinds ?? []).includes(element.kind);
    if (!valid) {
      const wanted = (head.scopeKinds ?? [])
        .map((kind) => (kind === "softwareSystem" ? "software system" : kind))
        .join(" or ");
      const message =
        found === undefined
          ? `Nothing above the views is identified by “${written}”, so this view has no ${wanted} to show and stays read-only. Check the identifier.`
          : `“${written}” isn't a ${wanted}, so Structurizr refuses this view and it stays read-only. Name a ${wanted}.`;
      const range = this.build.tokenRange(values.statement, head.scope);
      const anchor = this.build.anchor(values.statement, context);
      if (this.build.openWorld)
        this.build.report.note({
          code: "view-scope-invalid",
          severity: "warning",
          message,
          range,
          anchor,
        });
      else this.build.report.incompatible({ code: "view-scope-invalid", message, range, anchor });
    }
    return { element, valid };
  }

  #viewKey(
    values: Values,
    context: Context,
    head: Head,
  ): { readonly key: string; readonly generated: boolean; readonly token: number | undefined } {
    const written = values.tokens[head.key];
    if (written === undefined) {
      return {
        key: generateViewKey(head.type, this.build.viewKeys),
        generated: true,
        token: undefined,
      };
    }
    if (!VIEW_KEY.test(written)) {
      this.build.incompatible(
        values,
        context,
        "Structurizr allows only letters, digits, “_” and “-” in a view key. Change the key.",
        { code: "invalid-statement", token: head.key },
      );
    }
    if (this.build.viewKeys.has(written)) {
      this.build.reject(
        values,
        context,
        `Another view above already has the key “${written}”. Give this view its own key.`,
        { code: "duplicate-view-key", token: head.key },
      );
    }
    if (written === "")
      return {
        key: generateViewKey(head.type, this.build.viewKeys),
        generated: true,
        token: head.key,
      };
    return { key: written, generated: false, token: head.key };
  }

  /** The environment's name, which a deployment view may name by the environment's identifier. */
  #checkEnvironment(values: Values, context: Context): string | undefined {
    const written = values.tokens[2];
    if (written === undefined) return undefined;
    const found = this.build.lookup(written, context)?.target;
    const name =
      found?.type === "deployment" && found.kind === "deploymentEnvironment" ? found.name : written;
    const exists = this.build.deployments.some(
      (record) => record.kind === "deploymentNode" && record.environment === name,
    );
    if (!exists && !this.build.openWorld) {
      this.build.incompatible(
        values,
        context,
        `No deployment node is in an environment “${written}”, so Structurizr refuses this view. Check the environment's identifier or name.`,
        { code: "unresolved-reference", token: 2 },
      );
    }
    return name;
  }

  #filteredBase(values: Values, context: Context): string | undefined {
    const baseKey = values.tokens[1];
    if (baseKey === undefined) return undefined;
    const mode = values.tokens[2]?.toLowerCase();
    if (mode !== undefined && mode !== "include" && mode !== "exclude") {
      this.build.incompatible(
        values,
        context,
        "Structurizr expects include or exclude as the filter mode. Write one of them after the base view's key.",
        { code: "invalid-statement", token: 2 },
      );
    }
    const base = this.build.views.find((view) => view.key === baseKey);
    this.build.addReference({
      statement: values.statement,
      token: 1,
      kind: "view-base",
      written: baseKey,
      exact: true,
      relativeTo: undefined,
      target: undefined,
      viewKey: baseKey,
    });
    if (base === undefined) {
      this.build.unresolved(
        values,
        context,
        1,
        `No view above has the key “${baseKey}”. Check the key of the view to filter.`,
      );
    } else if (!STATIC_TYPES.has(base.viewType) && base.viewType !== "deployment") {
      this.build.incompatible(
        values,
        context,
        `Structurizr filters only landscape, context, container, component and deployment views, not “${baseKey}”.`,
        { code: "invalid-statement", token: 1 },
      );
    } else if (base.autoLayout !== undefined) {
      this.build.incompatible(
        values,
        context,
        `“${baseKey}” lays itself out automatically, which Structurizr doesn't allow for the base of a filtered view. Remove its autoLayout.`,
        { code: "invalid-statement", token: 1 },
      );
    }
    return baseKey;
  }

  #commonViewStatement(values: Values, context: Context, view: ViewRecord): Outcome {
    const statement = values.statement;
    switch (values.lower) {
      case "autolayout":
        if (view.viewType === "filtered" || view.viewType === "image") return undefined;
        this.build.role(statement, "autoLayout");
        view.autoLayoutStatements.push(statement);
        view.autoLayout = this.#autoLayout(values, context) ?? view.autoLayout;
        return "leaf";
      case "default":
        this.build.role(statement, "default");
        view.defaultStatements.push(statement);
        return "leaf";
      case "title":
        this.build.role(statement, "title");
        view.titleStatements.push(statement);
        if (
          new StatementShape(this.build).checkArity(values, context, {
            grammar: "title <title>",
            minimum: 2,
            maximum: 2,
          })
        )
          view.title = values.tokens[1];
        return "leaf";
      case "description":
        this.build.role(statement, "description");
        view.descriptionStatements.push(statement);
        if (
          new StatementShape(this.build).checkArity(values, context, {
            grammar: "description <description>",
            minimum: 2,
            maximum: 2,
          })
        )
          view.description = values.tokens[1];
        return "leaf";
      default:
        return undefined;
    }
  }

  /** `autoLayout [tb|bt|lr|rl] [rank] [node] [edge] [vertices]`, the 6.2.4 code defaults (R-DSL §11.6). */
  #autoLayout(values: Values, context: Context): AutoLayout | undefined {
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar:
          "autoLayout [tb|bt|lr|rl] [rankSeparation] [nodeSeparation] [edgeSeparation] [vertices]",
        minimum: 1,
        maximum: 6,
      })
    ) {
      return undefined;
    }
    const [, direction = "lr", rank, node, edge, vertices] = values.tokens;
    if (!["tb", "bt", "lr", "rl"].includes(direction)) {
      this.build.incompatible(
        values,
        context,
        "Structurizr knows the rank directions tb, bt, lr and rl, in lower case. Write one of them.",
        { code: "invalid-statement", token: 1 },
      );
      return undefined;
    }
    const separation = (text: string | undefined, fallback: number, index: number) => {
      if (text === undefined) return fallback;
      if (/^[+-]?\d+$/.test(text) && Math.abs(Number(text)) <= 2147483647) return Number(text);
      this.build.incompatible(
        values,
        context,
        "Structurizr expects whole pixels for the separations. Write a number.",
        { code: "invalid-statement", token: index },
      );
      return fallback;
    };
    const verticesValue = vertices?.toLowerCase();
    if (verticesValue !== undefined && verticesValue !== "true" && verticesValue !== "false") {
      this.build.incompatible(values, context, "Structurizr expects true or false for vertices.", {
        code: "invalid-statement",
        token: 5,
      });
    }
    return {
      rankDirection: direction as AutoLayout["rankDirection"],
      rankSeparation: separation(rank, 100, 2),
      nodeSeparation: separation(node, 50, 3),
      edgeSeparation: separation(edge, 50, 4),
      vertices: verticesValue !== "false",
    };
  }

  static isStaticView(view: ViewRecord): boolean {
    return STATIC_TYPES.has(view.viewType);
  }
}
