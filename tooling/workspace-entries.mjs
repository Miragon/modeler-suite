import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseSync } from "oxc-parser";

/**
 * What a workspace offers through its entries, for C11 of docs/architecture/rules.md: the names an
 * entry file exports, followed through re-exports to the file that declares them. An entry file is
 * a target of the workspace's package.json (`exports`, `main`, `module`, `types`, `browser`), led
 * back from `dist` to `src`, or an app's entry that a bundler or a host loads by path.
 */

const ALL_NAMES = "*";

function packageTargets(packageJson) {
  const targets = [];
  const collect = (value) => {
    if (typeof value === "string") targets.push(value);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect([
    packageJson.main,
    packageJson.module,
    packageJson.types,
    packageJson.browser,
    packageJson.exports,
  ]);
  return targets;
}

function typeScriptFilesUnder(folder) {
  if (!existsSync(folder) || !statSync(folder).isDirectory()) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return typeScriptFilesUnder(path);
    return /\.tsx?$/.test(entry.name) && !/\.d\.ts$|\.(test|spec)\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

function withTypeScriptExtension(base) {
  return [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
}

/** The source files a package.json target stands for, if it leads into `src`. */
function sourcesOfTarget(workspace, target) {
  const path = target
    .replace(/^\.\//, "")
    .replace(/^(dist|out|build)\//, "src/")
    .replace(/\.d\.[cm]?ts$|\.[cm]?jsx?$|\.tsx?$/, "");
  if (!path.startsWith("src/")) return [];
  if (path.includes("*"))
    return typeScriptFilesUnder(join(workspace, path.slice(0, path.indexOf("*"))));
  const file = withTypeScriptExtension(join(workspace, path));
  return file ? [file] : [];
}

/** The entries an app's bundler or host loads by path, which its package.json does not name. */
function appEntries(workspace) {
  const known = ["src/main.ts", "src/extension.ts", "src/webview/main.ts"]
    .map((path) => join(workspace, path))
    .filter((path) => existsSync(path));
  const forgeModules =
    workspace.endsWith(`${join("apps", "confluence")}`) && existsSync(join(workspace, "src"))
      ? readdirSync(join(workspace, "src"))
          .filter((name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name))
          .map((name) => join(workspace, "src", name))
      : [];
  return [...known, ...forgeModules];
}

function entryFilesOf(workspace) {
  const packageJsonPath = join(workspace, "package.json");
  if (!existsSync(packageJsonPath)) return [];
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  const files = packageTargets(packageJson).flatMap((target) => sourcesOfTarget(workspace, target));
  return [...new Set([...files, ...appEntries(workspace)])];
}

function resolveRelativeModule(fromFile, specifier) {
  if (!specifier.startsWith(".")) return undefined;
  return withTypeScriptExtension(
    resolve(dirname(fromFile), specifier).replace(/\.[cm]?jsx?$|\.tsx?$/, ""),
  );
}

/** The name an import or export specifier carries: an identifier or, quoted, a string. */
function nameOf(node) {
  return node.type === "Identifier" ? node.name : node.value;
}

function importsOf(program, file) {
  const imports = new Map();
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration") continue;
    const module = resolveRelativeModule(file, statement.source.value);
    if (!module) continue;
    for (const specifier of statement.specifiers) {
      if (specifier.type === "ImportDefaultSpecifier") {
        imports.set(specifier.local.name, { module, name: "default" });
      } else if (specifier.type === "ImportNamespaceSpecifier") {
        imports.set(specifier.local.name, { module, name: ALL_NAMES });
      } else {
        imports.set(specifier.local.name, { module, name: nameOf(specifier.imported) });
      }
    }
  }
  return imports;
}

/** Follows each name an entry exports to the file that declares it; `found` collects them. */
function collectExports(file, wanted, found, visited) {
  const key = `${file}#${wanted}`;
  if (visited.has(key)) return;
  visited.add(key);
  const wants = (name) => wanted === ALL_NAMES || wanted === name;
  const declare = (name) => {
    if (!found.has(file)) found.set(file, new Set());
    found.get(file).add(name);
  };
  const { program } = parseSync(file, readFileSync(file, "utf8"));
  const imports = importsOf(program, file);
  const follow = (local) => {
    const imported = imports.get(local);
    if (imported) collectExports(imported.module, imported.name, found, visited);
    else declare(local);
  };
  for (const statement of program.body) {
    const declaration = statement.declaration;
    const isDeclaration =
      declaration?.type === "FunctionDeclaration" || declaration?.type === "ClassDeclaration";
    if (statement.type === "ExportDefaultDeclaration" && isDeclaration) {
      if (wants("default")) declare(declaration.id?.name ?? "default");
    } else if (
      statement.type === "ExportDefaultDeclaration" ||
      statement.type === "TSExportAssignment"
    ) {
      const expression = statement.declaration ?? statement.expression;
      if (wants("default") && expression?.type === "Identifier") follow(expression.name);
    } else if (statement.type === "ExportNamedDeclaration" && isDeclaration) {
      if (declaration.id && wants(declaration.id.name)) declare(declaration.id.name);
    } else if (
      statement.type === "ExportNamedDeclaration" &&
      declaration?.type === "VariableDeclaration"
    ) {
      for (const declarator of declaration.declarations) {
        if (declarator.id.type === "Identifier" && wants(declarator.id.name))
          declare(declarator.id.name);
      }
    } else if (statement.type === "ExportAllDeclaration" && statement.exportKind !== "type") {
      const module = resolveRelativeModule(file, statement.source.value);
      if (!module) continue;
      if (!statement.exported) {
        if (wanted !== "default") collectExports(module, wanted, found, visited);
      } else if (wants(nameOf(statement.exported))) {
        collectExports(module, ALL_NAMES, found, visited);
      }
    } else if (
      statement.type === "ExportNamedDeclaration" &&
      !declaration &&
      statement.exportKind !== "type"
    ) {
      const module = statement.source
        ? resolveRelativeModule(file, statement.source.value)
        : undefined;
      if (statement.source && !module) continue;
      for (const specifier of statement.specifiers) {
        if (specifier.exportKind === "type" || !wants(nameOf(specifier.exported))) continue;
        const local = nameOf(specifier.local);
        if (module) collectExports(module, local, found, visited);
        else follow(local);
      }
    }
  }
}

/**
 * The names each file of the workspaces declares for an entry, by absolute path: what C11 lets
 * stand on module level as a free function.
 */
export function entryNamesOf(workspaces) {
  const found = new Map();
  const visited = new Set();
  for (const workspace of workspaces) {
    for (const file of entryFilesOf(workspace)) collectExports(file, ALL_NAMES, found, visited);
  }
  return Object.fromEntries([...found].map(([file, names]) => [file, [...names].sort()]));
}
