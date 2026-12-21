import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseSync } from "oxc-parser";

/**
 * The encapsulation rules of docs/architecture/rules.md that need more than one file in view:
 * C4 behaviour far from its data, C5 identity checked on a bare string, C6 schema data that is not
 * read-only. Each finding has a stable id: the rule, the workspace or file, and the name.
 */

const SKIPPED_FOLDERS: ReadonlySet<string> = new Set([
  "node_modules",
  "dist",
  "coverage",
  "__mocks__",
  "build",
]);
const MIN_FUNCTIONS_PER_TYPE = 3;

export interface Finding {
  /** Stable: the rule, the workspace or file, and the name. */
  readonly id: string;
  readonly detail: string;
}

export interface Workspace {
  /** From its root, such as `packages/renderer` or `.` for a shared package. */
  readonly folder: string;
  readonly sources: readonly string[];
}

/** The files under a folder whose name `accepts` takes, outside tool output and module mocks. */
export function filesUnder(
  folder: string,
  accepts: (name: string) => boolean,
  alsoSkipped: readonly string[] = [],
): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    // A probe of the guard tests comes and goes while they run beside this scan.
    if (entry.name.startsWith("probe-")) return [];
    if (entry.isDirectory()) {
      return SKIPPED_FOLDERS.has(entry.name) || alsoSkipped.includes(entry.name)
        ? []
        : filesUnder(path, accepts, alsoSkipped);
    }
    return accepts(entry.name) ? [path] : [];
  });
}

/** The TypeScript sources under a folder: no declarations, no tests. */
export function sourceFiles(folder: string): string[] {
  return filesUnder(
    folder,
    (name) => /\.tsx?$/.test(name) && !/\.d\.ts$|\.(test|spec)\.tsx?$/.test(name),
  );
}

/** The workspaces under a root: its packages and apps (a modeler) or the root itself. */
export function workspacesOf(root: string): Workspace[] {
  const nested = ["packages", "apps"].flatMap((kind) =>
    existsSync(join(root, kind))
      ? readdirSync(join(root, kind))
          .filter((name) => existsSync(join(root, kind, name, "package.json")))
          .map((name) => `${kind}/${name}`)
      : [],
  );
  const folders = nested.length > 0 ? nested : ["."];
  return folders.map((folder) => ({
    folder,
    sources: ["src", "test", "test-support", "testing"].flatMap((part) =>
      sourceFiles(join(root, folder, part)),
    ),
  }));
}

/** A node of oxc's ESTree, read by its fields. */
interface Node {
  readonly type: string;
  readonly start: number;
  readonly end: number;
  readonly [field: string]: unknown;
}

interface ParsedSource {
  readonly fileName: string;
  readonly text: string;
  readonly program: Node;
}

function parse(file: string): ParsedSource {
  const text = readFileSync(file, "utf8");
  return { fileName: file, text, program: parseSync(file, text).program as unknown as Node };
}

const textOf = (source: ParsedSource, node: Node) => source.text.slice(node.start, node.end);
const field = (node: Node, name: string) => node[name] as Node | undefined;
const fields = (node: Node, name: string) => (node[name] ?? []) as readonly Node[];

/** Every node below a node, depth first, each with the node it is in. */
function visitTree(node: Node, visit: (node: Node) => boolean | void) {
  if (visit(node) === false) return;
  for (const value of Object.values(node)) {
    const children = Array.isArray(value) ? value : [value];
    for (const child of children) {
      if (child && typeof child === "object" && typeof (child as Node).type === "string") {
        visitTree(child as Node, visit);
      }
    }
  }
}

/** A parameter's type annotation, also for one with a default value. */
function parameterType(parameter: Node | undefined) {
  const target = parameter?.type === "AssignmentPattern" ? field(parameter, "left") : parameter;
  return target && field(field(target, "typeAnnotation") ?? ({} as Node), "typeAnnotation");
}

interface ExportedFunction {
  readonly name: string;
  readonly firstParameterType: string | undefined;
  readonly parameters: readonly Node[];
}

function exportedFunctions(source: ParsedSource): ExportedFunction[] {
  const typeName = (parameter: Node | undefined) => {
    const type = parameterType(parameter);
    if (!type) return undefined;
    const reference = type.type === "TSTypeOperator" ? field(type, "typeAnnotation") : type;
    return reference?.type === "TSTypeReference"
      ? textOf(source, field(reference, "typeName")!)
      : undefined;
  };
  return fields(source.program, "body").flatMap((statement): ExportedFunction[] => {
    if (
      statement.type !== "ExportNamedDeclaration" &&
      statement.type !== "ExportDefaultDeclaration"
    ) {
      return [];
    }
    const declaration = field(statement, "declaration");
    const isFunction = ["FunctionDeclaration", "TSDeclareFunction"].includes(
      declaration?.type ?? "",
    );
    if (declaration && isFunction && field(declaration, "id")) {
      const parameters = fields(declaration, "params");
      return [
        {
          name: textOf(source, field(declaration, "id")!),
          firstParameterType: typeName(parameters[0]),
          parameters,
        },
      ];
    }
    if (declaration?.type === "VariableDeclaration") {
      return fields(declaration, "declarations").flatMap((declarator) => {
        const value = field(declarator, "init");
        if (!value || !["ArrowFunctionExpression", "FunctionExpression"].includes(value.type)) {
          return [];
        }
        const parameters = fields(value, "params");
        return [
          {
            name: textOf(source, field(declarator, "id")!).replace(/:[\s\S]*$/, ""),
            firstParameterType: typeName(parameters[0]),
            parameters,
          },
        ];
      });
    }
    return [];
  });
}

const TYPE_DECLARATIONS: ReadonlySet<string> = new Set([
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "ClassDeclaration",
]);

function declaredTypeNames(sources: readonly ParsedSource[]) {
  const names = new Set<string>();
  for (const source of sources) {
    visitTree(source.program, (node) => {
      const id = field(node, "id");
      if (TYPE_DECLARATIONS.has(node.type) && id) names.add(textOf(source, id));
    });
  }
  return names;
}

/** C4: three or more exported functions of one workspace that take the suite's own type first. */
function behaviourFarFromData(
  workspace: Workspace,
  sources: readonly ParsedSource[],
  suiteTypes: ReadonlySet<string>,
): Finding[] {
  const byType = new Map<string, string[]>();
  for (const source of sources) {
    for (const fn of exportedFunctions(source)) {
      if (!fn.firstParameterType || !suiteTypes.has(fn.firstParameterType)) continue;
      byType.set(fn.firstParameterType, [...(byType.get(fn.firstParameterType) ?? []), fn.name]);
    }
  }
  return [...byType]
    .filter(([, names]) => names.length >= MIN_FUNCTIONS_PER_TYPE)
    .map(([type, names]) => ({
      id: `C4 ${workspace.folder} ${type}`,
      detail: `${names.length} exported functions take ${type} first: ${names.sort().join(", ")}`,
    }));
}

/** C5: an exported `is…Id` predicate over a bare string, where a value object would decide once. */
function identityOnStrings(root: string, sources: readonly ParsedSource[]): Finding[] {
  return sources.flatMap((source) =>
    exportedFunctions(source)
      .filter(
        (fn) =>
          /^is\w*Id$/.test(fn.name) && parameterType(fn.parameters[0])?.type === "TSStringKeyword",
      )
      .map((fn) => ({
        id: `C5 ${relative(root, source.fileName)} ${fn.name}`,
        detail: `${fn.name}(string) checks an identity on a bare string`,
      })),
  );
}

function isReadonlyArray(type: Node | undefined) {
  if (!type || type.type === "TSTypeOperator") return true;
  return !(type.type === "TSArrayType" || type.type === "TSTupleType");
}

/** C6: an interface or object type of a schema model with a field that is not read-only. */
function openSchemaData(root: string, sources: readonly ParsedSource[]): Finding[] {
  const findings: Finding[] = [];
  for (const source of sources) {
    const visit = (node: Node, owner: string | undefined) => {
      if (node.type === "TSInterfaceDeclaration" || node.type === "TSTypeAliasDeclaration") {
        owner = textOf(source, field(node, "id")!);
      }
      if (owner && node.type === "TSPropertySignature") {
        const type = field(field(node, "typeAnnotation") ?? ({} as Node), "typeAnnotation");
        if (node["readonly"] !== true || !isReadonlyArray(type)) {
          const id = `C6 ${relative(root, source.fileName)} ${owner}`;
          if (!findings.some((finding) => finding.id === id)) {
            findings.push({
              id,
              detail: `${owner}.${textOf(source, field(node, "key")!)} is not read-only`,
            });
          }
        }
      }
      visitTree(node, (child) => {
        if (child === node) return;
        visit(child, owner);
        return false;
      });
    };
    visit(source.program, undefined);
  }
  return findings;
}

/** Every finding of C4, C5 and C6 under a root. */
export function scanEncapsulation(root: string, suiteTypes: ReadonlySet<string>): Finding[] {
  return workspacesOf(root).flatMap((workspace) => {
    const sources = workspace.sources.map(parse);
    const schemaSources = /(^|\/)schema-model$/.test(workspace.folder)
      ? sources.filter((source) => source.fileName.includes("/src/"))
      : [];
    return [
      ...behaviourFarFromData(workspace, sources, suiteTypes),
      ...identityOnStrings(root, sources),
      ...openSchemaData(root, schemaSources),
    ];
  });
}

/** The type names the suite declares itself, so functions over a library's types do not count. */
export function suiteTypeNames(roots: readonly string[]) {
  return declaredTypeNames(
    roots.flatMap((root) =>
      workspacesOf(root).flatMap((workspace) => workspace.sources.map(parse)),
    ),
  );
}
