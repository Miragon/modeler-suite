import { basename, dirname } from "node:path";

/**
 * The encapsulation rules of docs/architecture/rules.md that a linter can see in one file: C1 no
 * state on module level, C2 no open fields or exported mutable literals, C7 no utility modules,
 * C8 no wholesale re-export, C11 no function without an owner and no class of static members alone.
 */

const MUTABLE_COLLECTION_TYPES = new Set(["Array", "Map", "Set", "Record", "WeakMap", "WeakSet"]);
const MODULE_STATE_CONSTRUCTORS = new Set(["Map", "Set"]);
const UTILITY_NAME = /^(utils?|helpers?)$|[-_.](utils?|helpers?)$|[a-z](Utils?|Helpers?)$/;

function isHidden(member) {
  return (
    member.accessibility === "private" ||
    member.accessibility === "protected" ||
    member.key?.type === "PrivateIdentifier"
  );
}

function isDependencyInjectionMetadata(member) {
  return member.static && member.key?.type === "Identifier" && member.key.name === "$inject";
}

function isMutableCollectionType(typeAnnotation) {
  const type = typeAnnotation?.typeAnnotation;
  if (!type) return false;
  if (type.type === "TSArrayType" || type.type === "TSTupleType") return true;
  return (
    type.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    MUTABLE_COLLECTION_TYPES.has(type.typeName.name)
  );
}

function isReadonlyCollectionType(typeAnnotation) {
  const type = typeAnnotation?.typeAnnotation;
  return (
    type?.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    /^Readonly(Map|Set)$/.test(type.typeName.name)
  );
}

function isMutableCollectionValue(value) {
  if (!value) return false;
  if (value.type === "ArrayExpression") return true;
  return (
    value.type === "NewExpression" &&
    value.callee.type === "Identifier" &&
    MUTABLE_COLLECTION_TYPES.has(value.callee.name)
  );
}

function isDependencyInjectionModule(value) {
  return (
    value?.type === "ObjectExpression" &&
    value.properties.some(
      (property) =>
        property.type === "Property" &&
        property.key.type === "Identifier" &&
        ["__init__", "__depends__"].includes(property.key.name),
    )
  );
}

function memberName(node) {
  if (node.type === "TSParameterProperty") {
    const parameter =
      node.parameter.type === "AssignmentPattern" ? node.parameter.left : node.parameter;
    return parameter.name;
  }
  if (node.key?.type === "Identifier" || node.key?.type === "PrivateIdentifier")
    return node.key.name;
  return "(computed)";
}

const noModuleState = {
  meta: {
    type: "problem",
    docs: { description: "C1: no mutable state on module level; state belongs to an instance." },
    schema: [],
    messages: {
      variable:
        "C1: `{{name}}` is mutable state on module level. Give it to an instance (a class or a closure the caller owns).",
      collection:
        "C1: `{{name}}` is a {{kind}} on module level, mutable state every caller shares. Give it to an instance, or type it `Readonly{{kind}}` when it is a constant table.",
    },
  },
  create(context) {
    function check(declaration) {
      for (const declarator of declaration.declarations) {
        const name = declarator.id.type === "Identifier" ? declarator.id.name : "(pattern)";
        if (declaration.kind !== "const") {
          context.report({ node: declarator, messageId: "variable", data: { name } });
        } else if (
          !isReadonlyCollectionType(declarator.id.typeAnnotation) &&
          declarator.init?.type === "NewExpression" &&
          declarator.init.callee.type === "Identifier" &&
          MODULE_STATE_CONSTRUCTORS.has(declarator.init.callee.name)
        ) {
          context.report({
            node: declarator,
            messageId: "collection",
            data: { name, kind: declarator.init.callee.name },
          });
        }
      }
    }
    return {
      "Program > VariableDeclaration": check,
      "Program > ExportNamedDeclaration > VariableDeclaration": check,
    };
  },
};

const noOpenField = {
  meta: {
    type: "problem",
    docs: { description: "C2: no public mutable field and no public mutable collection." },
    schema: [],
    messages: {
      field:
        "C2: `{{name}}` is a public field anyone can overwrite. Make it `readonly` or `#private` and change it through a method.",
      collection:
        "C2: `{{name}}` hands out a mutable collection. Type it `readonly T[]`, `ReadonlyMap` or `ReadonlySet`, or keep it `#private`.",
    },
  },
  create(context) {
    function check(node, typeAnnotation, value) {
      const name = memberName(node);
      if (!node.readonly) context.report({ node, messageId: "field", data: { name } });
      else if (
        isMutableCollectionType(typeAnnotation) ||
        (!typeAnnotation && isMutableCollectionValue(value))
      ) {
        context.report({ node, messageId: "collection", data: { name } });
      }
    }
    return {
      PropertyDefinition(node) {
        if (node.declare || isHidden(node) || isDependencyInjectionMetadata(node)) return;
        check(node, node.typeAnnotation, node.value);
      },
      TSParameterProperty(node) {
        if (isHidden(node)) return;
        const parameter =
          node.parameter.type === "AssignmentPattern" ? node.parameter.left : node.parameter;
        check(node, parameter.typeAnnotation, node.parameter.right);
      },
    };
  },
};

function isClosedType(typeAnnotation) {
  const type = typeAnnotation?.typeAnnotation;
  if (!type) return false;
  if (type.type === "TSTypeOperator" && type.operator === "readonly") return true;
  if (type.type === "TSTypeReference" && type.typeName.type === "Identifier") {
    return !MUTABLE_COLLECTION_TYPES.has(type.typeName.name);
  }
  return !isMutableCollectionType(typeAnnotation) && type.type !== "TSTypeLiteral";
}

function isFrozenOrConstant(value) {
  if (value.type === "TSAsExpression" || value.type === "TSSatisfiesExpression") {
    if (
      value.typeAnnotation.type === "TSTypeReference" &&
      value.typeAnnotation.typeName.name === "const"
    )
      return true;
    return isFrozenOrConstant(value.expression);
  }
  return (
    value.type === "CallExpression" &&
    value.callee.type === "MemberExpression" &&
    value.callee.object.name === "Object" &&
    value.callee.property.name === "freeze"
  );
}

function isMutableLiteral(value) {
  if (!value || isDependencyInjectionModule(value) || isFrozenOrConstant(value)) return false;
  const literal = value.type === "TSSatisfiesExpression" ? value.expression : value;
  if (literal.type === "ObjectExpression" || literal.type === "ArrayExpression") return true;
  return (
    literal.type === "NewExpression" &&
    literal.callee.type === "Identifier" &&
    MUTABLE_COLLECTION_TYPES.has(literal.callee.name)
  );
}

const noOpenExport = {
  meta: {
    type: "problem",
    docs: { description: "C2: no exported mutable object, array, Map or Set." },
    schema: [],
    messages: {
      export:
        "C2: `{{name}}` is an exported mutable {{kind}} any importer can change. Close it with `as const`, a `readonly` / `Readonly…` type or `Object.freeze`.",
    },
  },
  create(context) {
    return {
      "Program > ExportNamedDeclaration > VariableDeclaration[kind='const']"(declaration) {
        for (const declarator of declaration.declarations) {
          if (isClosedType(declarator.id.typeAnnotation)) continue;
          if (!isMutableLiteral(declarator.init)) continue;
          const kind = declarator.init.type === "ArrayExpression" ? "array" : "collection";
          context.report({
            node: declarator,
            messageId: "export",
            data: { name: declarator.id.name ?? "(pattern)", kind },
          });
        }
      },
    };
  },
};

const noExportAll = {
  meta: {
    type: "problem",
    docs: { description: "C8: an index lists what it exports; no `export *`." },
    schema: [],
    messages: {
      exportAll:
        "C8: `export *` makes everything of `{{source}}` public and grows with it. Name each export.",
    },
  },
  create(context) {
    return {
      ExportAllDeclaration(node) {
        context.report({ node, messageId: "exportAll", data: { source: node.source.value } });
      },
    };
  },
};

const noUtilityModule = {
  meta: {
    type: "suggestion",
    docs: { description: "C7: no util or helper modules; behaviour lives with its data." },
    schema: [],
    messages: {
      utility:
        "C7: `{{name}}` is a utility module. Move each function to the type it works on, or name the module after what it does.",
    },
  },
  create(context) {
    return {
      Program(node) {
        const file = context.filename;
        const stem = basename(file)
          .replace(/\.(test|spec)?\.?[cm]?[jt]sx?$/, "")
          .replace(/\.$/, "");
        const folder = basename(dirname(file));
        const name = UTILITY_NAME.test(stem)
          ? basename(file)
          : UTILITY_NAME.test(folder)
            ? `${folder}/`
            : null;
        if (name)
          context.report({
            node,
            loc: { line: 1, column: 0 },
            messageId: "utility",
            data: { name },
          });
      },
    };
  },
};

const COMPONENT_NAME = /^[A-Z]/;
const HOOK_NAME = /^use[A-Z0-9]/;

function isFunctionValue(value) {
  return value?.type === "ArrowFunctionExpression" || value?.type === "FunctionExpression";
}

/** The functions a statement on module level declares, each with its name and the node to report. */
function moduleLevelFunctions(statement) {
  const declaration =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? statement.declaration
      : statement;
  if (!declaration) return [];
  if (declaration.type === "FunctionDeclaration") {
    return [{ name: declaration.id?.name ?? "default", node: declaration }];
  }
  if (statement.type === "ExportDefaultDeclaration" && isFunctionValue(declaration)) {
    return [{ name: "default", node: declaration }];
  }
  if (declaration.type !== "VariableDeclaration") return [];
  return declaration.declarations
    .filter((declarator) => declarator.id.type === "Identifier" && isFunctionValue(declarator.init))
    .map((declarator) => ({ name: declarator.id.name, node: declarator }));
}

const functionHasOwner = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "C11: every function has an owner; on module level stand only a workspace's entries, React components and hooks.",
    },
    schema: [
      {
        type: "object",
        properties: {
          entries: {
            description:
              "Per absolute file path, the names it declares for an entry of its workspace.",
            type: "object",
            additionalProperties: { type: "array", items: { type: "string" } },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      free: "C11: `{{name}}` is a function on module level. Make it a method of the class that does the work (`#{{name}}`, or `static` when it needs no state); only a workspace's entries, React components and hooks stand free.",
    },
  },
  create(context) {
    const entryNames = new Set(context.options[0]?.entries?.[context.filename] ?? []);
    const isComponentFile = context.filename.endsWith(".tsx");
    const allowed = (name) =>
      entryNames.has(name) ||
      HOOK_NAME.test(name) ||
      (isComponentFile && COMPONENT_NAME.test(name));
    return {
      Program(program) {
        for (const statement of program.body) {
          for (const { name, node } of moduleLevelFunctions(statement)) {
            if (!allowed(name)) context.report({ node, messageId: "free", data: { name } });
          }
        }
      },
    };
  },
};

/** `private constructor() {}`: it only keeps the class from being made, so it holds no state. */
function isSealingConstructor(member) {
  return (
    member.kind === "constructor" &&
    member.value.params.length === 0 &&
    member.value.body?.body.length === 0
  );
}

const noStaticOnlyClass = {
  meta: {
    type: "suggestion",
    docs: {
      description:
        "C11: a class holds state; a class of static members alone, private ones included, is a module of free functions.",
    },
    schema: [],
    messages: {
      staticOnly:
        "C11: `{{name}}` has static members only. Give it the state its functions share (`new LineReader(text).next()`), or move its methods into the class that uses them.",
    },
  },
  create(context) {
    const check = (node) => {
      if (node.superClass) return;
      const members = node.body.body;
      if (
        members.length === 0 ||
        !members.every(
          (member) =>
            member.static || member.type === "StaticBlock" || isSealingConstructor(member),
        )
      )
        return;
      context.report({
        node: node.id ?? node,
        messageId: "staticOnly",
        data: { name: node.id?.name ?? "(anonymous class)" },
      });
    };
    return { ClassDeclaration: check, ClassExpression: check };
  },
};

export default {
  meta: { name: "encapsulation" },
  rules: {
    "no-module-state": noModuleState,
    "no-open-field": noOpenField,
    "no-open-export": noOpenExport,
    "no-export-all": noExportAll,
    "no-utility-module": noUtilityModule,
    "function-has-owner": functionHasOwner,
    "no-static-only-class": noStaticOnlyClass,
  },
};
