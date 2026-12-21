/*
 * `styles`, `theme(s)` and `terminology` (R-DSL §12): element and relationship styles per tag,
 * values normalised as Structurizr's model stores them. Themes are named, never fetched.
 */
import type { MetadataSymbols, ShapeName } from "@miragon/c4-schema-model";
import { HTML_COLOURS } from "./colourNames.js";
import { type Context, ParentContext } from "./context.js";
import { StatementShape, type Outcome } from "./outcome.js";
import type { StyleRecord } from "./records.js";
import type { Build } from "./state.js";
import type { Values } from "./sites.js";

const SHAPES: readonly ShapeName[] = [
  "Box",
  "RoundedBox",
  "Circle",
  "Ellipse",
  "Hexagon",
  "Diamond",
  "Cylinder",
  "Bucket",
  "Pipe",
  "Person",
  "Robot",
  "Folder",
  "WebBrowser",
  "Window",
  "Terminal",
  "Shell",
  "MobileDevicePortrait",
  "MobileDeviceLandscape",
  "Component",
];

/** Drawn as another shape in v1 (SPEC 6.2). */
const SUBSTITUTED: Readonly<Partial<Record<ShapeName, ShapeName>>> = {
  Robot: "Person",
  Bucket: "Cylinder",
  Terminal: "Window",
  Shell: "Window",
};

const LINE_STYLES = ["solid", "dashed", "dotted"] as const;

const TERMS = [
  "person",
  "softwaresystem",
  "container",
  "component",
  "deploymentnode",
  "infrastructurenode",
  "relationship",
];
const SYMBOLS: readonly MetadataSymbols[] = [
  "square",
  "round",
  "curly",
  "angle",
  "double-angle",
  "none",
];

export class StyleStatements {
  constructor(private readonly build: Build) {}

  stylesStatement(values: Values, context: Context): Outcome {
    const statement = values.statement;
    switch (values.lower) {
      case "light":
      case "dark":
        this.build.role(statement, "colourScheme");
        return new StatementShape(this.build).requireBlock(
          values,
          context,
          new ParentContext(context).child("styles", { scheme: values.lower }),
        );
      case "element":
      case "relationship":
        return StyleStatements.#style(
          this.build,
          values,
          context,
          values.lower === "element" ? "elementStyle" : "relationshipStyle",
        );
      case "theme":
      case "themes":
        return this.theme(values, context);
      default:
        return undefined;
    }
  }

  /** `theme <name|url>` and `themes <name|url> […]`: kept by name, never loaded (SPEC 3.7). */
  theme(values: Values, context: Context): Outcome {
    const statement = values.statement;
    this.build.role(statement, "theme");
    if (values.lower === "theme")
      new StatementShape(this.build).checkArity(values, context, {
        grammar: "theme <name|url>",
        minimum: 2,
        maximum: 2,
      });
    else
      new StatementShape(this.build).checkArity(values, context, {
        grammar: "themes <name|url> [name|url…]",
        minimum: 2,
        maximum: Number.MAX_SAFE_INTEGER,
      });
    for (const [index, name] of values.tokens.slice(1).entries()) {
      this.build.addTheme(name);
      this.build.report.note({
        code: "theme-not-loaded",
        severity: "info",
        message: `The modeler doesn't load the theme “${name}”, so its styles and icons aren't drawn. Structurizr still applies it.`,
        range: this.build.tokenRange(statement, index + 1),
        anchor: this.build.anchor(statement, context),
      });
    }
    return "leaf";
  }

  elementStyleStatement(values: Values, context: Context): Outcome {
    const record = context.style;
    if (record === undefined) return undefined;
    const set = (name: keyof StyleRecord["values"], value: unknown) => {
      if (value !== undefined) record.values[name] = value;
    };
    if (!StyleStatements.#isElementStyleProperty(values.lower)) return undefined;
    this.build.role(values.statement, "styleProperty");
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar: `${values.keyword} <value>`,
        minimum: 2,
        maximum: 2,
      })
    )
      return "leaf";
    switch (values.lower) {
      case "shape": {
        const shape = StyleStatements.#oneOf(this.build, values, context, SHAPES);
        set("shape", shape);
        const substitute = shape === undefined ? undefined : SUBSTITUTED[shape];
        if (substitute) {
          this.build.report.note({
            code: "shape-substituted",
            severity: "info",
            message: `The modeler draws the shape ${shape} as ${substitute}. Structurizr still draws it as ${shape}.`,
            range: values.statement.head,
            anchor: this.build.anchor(values.statement, context),
          });
        }
        return "leaf";
      }
      case "background":
      case "stroke":
        set(values.lower, StyleStatements.#colour(this.build, values, context));
        return "leaf";
      case "color":
      case "colour":
        set("color", StyleStatements.#colour(this.build, values, context));
        return "leaf";
      case "strokewidth":
        set(
          "strokeWidth",
          StyleStatements.#clamp(
            StyleStatements.#integer(this.build, values, context, "the stroke width"),
            1,
            10,
          ),
        );
        return "leaf";
      case "width":
      case "height":
        set(
          values.lower,
          StyleStatements.#integer(this.build, values, context, `the ${values.lower}`),
        );
        return "leaf";
      case "fontsize":
        set("fontSize", StyleStatements.#integer(this.build, values, context, "the font size"));
        StyleStatements.#ignored(this.build, values, context, "(text keeps its size)");
        return "leaf";
      case "border":
        set("border", StyleStatements.#oneOf(this.build, values, context, LINE_STYLES));
        return "leaf";
      case "opacity":
        set(
          "opacity",
          StyleStatements.#clamp(
            StyleStatements.#integer(this.build, values, context, "the opacity"),
            0,
            100,
          ),
        );
        return "leaf";
      case "metadata":
      case "description":
        set(values.lower, StyleStatements.#flag(this.build, values, context));
        return "leaf";
      case "icon":
        set("icon", values.tokens[1]);
        StyleStatements.#ignored(this.build, values, context, "(icons aren't loaded)");
        return "leaf";
      default:
        StyleStatements.#ignored(this.build, values, context, "");
        return "leaf";
    }
  }

  relationshipStyleStatement(values: Values, context: Context): Outcome {
    const record = context.style;
    if (record === undefined) return undefined;
    const set = (name: keyof StyleRecord["values"], value: unknown) => {
      if (value !== undefined) record.values[name] = value;
    };
    const known = [
      "thickness",
      "color",
      "colour",
      "dashed",
      "opacity",
      "width",
      "fontsize",
      "position",
      "style",
      "routing",
      "jump",
      "metadata",
      "description",
    ];
    if (!known.includes(values.lower)) return undefined;
    this.build.role(values.statement, "styleProperty");
    if (
      !new StatementShape(this.build).checkArity(values, context, {
        grammar: `${values.keyword} <value>`,
        minimum: 2,
        maximum: 2,
      })
    )
      return "leaf";
    switch (values.lower) {
      case "thickness":
        set("thickness", StyleStatements.#integer(this.build, values, context, "the thickness"));
        return "leaf";
      case "color":
      case "colour":
        set("color", StyleStatements.#colour(this.build, values, context));
        return "leaf";
      case "dashed": {
        const dashed = StyleStatements.#flag(this.build, values, context);
        set("style", dashed === undefined ? undefined : dashed ? "dashed" : "solid");
        return "leaf";
      }
      case "style":
        set("style", StyleStatements.#oneOf(this.build, values, context, LINE_STYLES));
        return "leaf";
      case "routing": {
        const routing = StyleStatements.#oneOf(this.build, values, context, [
          "Direct",
          "Orthogonal",
          "Curved",
        ] as const);
        set("routing", routing?.toLowerCase());
        if (routing !== undefined && routing !== "Direct")
          StyleStatements.#ignored(
            this.build,
            values,
            context,
            `${routing.toLowerCase()} (lines are drawn direct)`,
          );
        return "leaf";
      }
      case "opacity":
      case "position":
        set(
          values.lower,
          StyleStatements.#clamp(
            StyleStatements.#integer(this.build, values, context, `the ${values.lower}`),
            0,
            100,
          ),
        );
        return "leaf";
      case "width":
      case "fontsize":
        set(
          values.lower === "width" ? "width" : "fontSize",
          StyleStatements.#integer(this.build, values, context, `the ${values.lower}`),
        );
        StyleStatements.#ignored(this.build, values, context, "(labels keep their size)");
        return "leaf";
      case "metadata":
      case "description":
        set(values.lower, StyleStatements.#flag(this.build, values, context));
        return "leaf";
      default:
        StyleStatements.#flag(this.build, values, context);
        StyleStatements.#ignored(this.build, values, context, "(lines don't jump)");
        return "leaf";
    }
  }

  /** `terminology { person "Persona" … metadata round }` */
  terminologyStatement(values: Values, context: Context): Outcome {
    const statement = values.statement;
    if (values.lower === "metadata") {
      this.build.role(statement, "terminology");
      if (
        new StatementShape(this.build).checkArity(values, context, {
          grammar: "metadata <square|round|curly|angle|double-angle|none>",
          minimum: 2,
          maximum: 2,
        })
      ) {
        const symbols = values.tokens[1]?.toLowerCase();
        const match = SYMBOLS.find((symbol) => symbol === symbols);
        if (match === undefined)
          this.build.incompatible(
            values,
            context,
            "Structurizr expects square, round, curly, angle, double-angle or none for the metadata symbols.",
            { code: "invalid-statement", token: 1 },
          );
        else this.build.useMetadataSymbols(match);
      }
      return "leaf";
    }
    if (!TERMS.includes(values.lower)) return undefined;
    this.build.role(statement, "terminology");
    if (
      new StatementShape(this.build).checkArity(values, context, {
        grammar: `${values.keyword} <term>`,
        minimum: 2,
        maximum: 2,
      })
    ) {
      this.build.nameTerm(values.lower, values.tokens[1] ?? "");
    }
    return "leaf";
  }

  static #style(
    build: Build,
    values: Values,
    context: Context,
    type: StyleRecord["type"],
  ): Outcome {
    const statement = values.statement;
    build.role(statement, type);
    const grammar = `${values.keyword} <tag> {`;
    new StatementShape(build).checkArity(values, context, { grammar, minimum: 2, maximum: 2 });
    const tag = values.tokens[1] ?? "";
    if (tag === "")
      build.incompatible(
        values,
        context,
        "Structurizr needs a tag for every style. Write the tag in quotes after the keyword.",
      );
    const record: StyleRecord = { type, tag, scheme: context.scheme, statement, values: {} };
    build.addStyle(record);
    return new StatementShape(build).requireBlock(values, context, {
      kind: type,
      style: record,
      anchor: () => `style ${tag} `,
    });
  }

  /** `#rrggbb` or an HTML colour name, as lower-case hex; undefined, with the refusal reported, otherwise. */
  static #colour(build: Build, values: Values, context: Context): string | undefined {
    const value = values.tokens[1] ?? "";
    if (/^#[A-Fa-f0-9]{6}$/.test(value)) return value.toLowerCase();
    const named = HTML_COLOURS[value.toLowerCase()];
    if (named !== undefined) return named;
    build.incompatible(
      values,
      context,
      `Structurizr accepts a colour as #rrggbb or an HTML colour name, not “${value}”. Write it in one of these forms.`,
      { code: "invalid-statement", token: 1 },
    );
    return undefined;
  }

  static #integer(
    build: Build,
    values: Values,
    context: Context,
    what: string,
  ): number | undefined {
    const value = values.tokens[1] ?? "";
    if (/^[+-]?\d+$/.test(value) && Math.abs(Number(value)) <= 2147483647) return Number(value);
    build.incompatible(
      values,
      context,
      `Structurizr expects a whole number for ${what}, not “${value}”.`,
      { code: "invalid-statement", token: 1 },
    );
    return undefined;
  }

  static #flag(build: Build, values: Values, context: Context): boolean | undefined {
    const value = (values.tokens[1] ?? "").toLowerCase();
    if (value === "true") return true;
    if (value === "false") return false;
    build.incompatible(values, context, "Structurizr expects true or false here.", {
      code: "invalid-statement",
      token: 1,
    });
    return undefined;
  }

  static #oneOf<Value extends string>(
    build: Build,
    values: Values,
    context: Context,
    allowed: readonly Value[],
  ): Value | undefined {
    const value = (values.tokens[1] ?? "").toLowerCase();
    const match = allowed.find((candidate) => candidate.toLowerCase() === value);
    if (match === undefined) {
      build.incompatible(
        values,
        context,
        `Structurizr expects one of ${allowed.join(", ")} here.`,
        { code: "invalid-statement", token: 1 },
      );
    }
    return match;
  }

  static #ignored(build: Build, values: Values, context: Context, why: string): void {
    build.report.note({
      code: "style-property-ignored",
      severity: "info",
      message: `The modeler doesn't draw “${values.keyword}” ${why}. Structurizr still applies it.`,
      range: values.statement.head,
      anchor: build.anchor(values.statement, context),
    });
  }

  static #clamp(value: number | undefined, minimum: number, maximum: number) {
    return value === undefined ? undefined : Math.min(maximum, Math.max(minimum, value));
  }

  static #isElementStyleProperty(lower: string): boolean {
    return [
      "shape",
      "background",
      "stroke",
      "color",
      "colour",
      "strokewidth",
      "width",
      "height",
      "fontsize",
      "border",
      "opacity",
      "metadata",
      "description",
      "icon",
      "iconposition",
    ].includes(lower);
  }
}
