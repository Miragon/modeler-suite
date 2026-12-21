/**
 * The DOM boundary (P1), the dependency direction of the modeler platform and the folder rules of
 * the Miragon architecture (F1 to F4) on the module graph, next to the same import rules in
 * .oxlintrc.json: a violating import fails `npm run depcruise`. `layered` is the suite preset's
 * (Miragon/modeler-suite, tooling/dependency-cruiser.cjs), kept here for a repository of its own.
 */

/** A regular expression that matches any of the names, taken literally. */
function anyOf(names) {
  return `(${names.map((name) => name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|')})`;
}

/**
 * F3: the layers of one workspace's src, inner first. A folder imports only folders of its own
 * layer or an inner one; `entryOnly` folders are reached from the workspace's src/index.ts alone.
 * A layer is a folder name or a list of folder names that stand side by side.
 */
function layered(workspace, layers, { entryOnly = [] } = {}) {
  const asLists = layers.map((layer) => (Array.isArray(layer) ? layer : [layer]));
  const src = `^${workspace.replace(/\//g, '\\/')}/src/`;
  const name = workspace.replace(/\//g, '-');
  const rules = asLists.slice(0, -1).map((layer, index) => ({
    name: `layers-of-${name}`,
    comment: `F3: in ${workspace}, ${layer.join(', ')} import no outer layer (${asLists
      .slice(index + 1)
      .flat()
      .join(', ')}).`,
    severity: 'error',
    from: { path: `${src}${anyOf(layer)}/` },
    to: { path: `${src}${anyOf(asLists.slice(index + 1).flat())}/` },
  }));
  if (entryOnly.length > 0) {
    rules.push({
      name: `entry-only-of-${name}`,
      comment: `F3: in ${workspace}, ${entryOnly.join(', ')} is reached from src/index.ts alone.`,
      severity: 'error',
      from: { path: src, pathNot: [`${src}index\\.ts$`, `${src}${anyOf(entryOnly)}/`] },
      to: { path: `${src}${anyOf(entryOnly)}/` },
    });
  }
  return rules;
}

/** The folder rules F1, F2 and F4 for every workspace's src. */
const FOLDER_RULES = [
  {
    name: 'folder-public-api',
    comment: 'F1: another folder of the same src is used through its index.ts only.',
    severity: 'error',
    from: { path: '^((packages|apps)/[^/]+/src)/([^/]+)/' },
    to: { path: '^$1/[^/]+/', pathNot: ['^$1/$3/', '^$1/[^/]+/index\\.tsx?$'] },
  },
  {
    name: 'no-folder-cycle',
    comment: 'F2: the graph of folders has no cycle, not only the graph of files.',
    severity: 'error',
    scope: 'folder',
    from: { path: '^((packages|apps)/[^/]+/src|e2e)/' },
    to: { circular: true },
  },
  {
    name: 'test-code-only-in-tests',
    comment: 'F4: production code imports no test, test support or module mock.',
    severity: 'error',
    from: {
      path: '^(packages|apps)/[^/]+/src/',
      pathNot: ['^(packages|apps)/[^/]+/src/testing/', '\\.(test|spec)\\.tsx?$'],
    },
    to: {
      path: ['(^|/)(test|test-support|testing|__mocks__)/', '\\.(test|spec)\\.tsx?$'],
      pathNot: '(^|/)node_modules/',
    },
  },
];

/**
 * The renderer's folders, inner first: the DI types and the theme, the drawing, the import and
 * export, the features, the viewers that assemble them and the contract adapter, which only the
 * package's entry reaches. A new folder joins a layer, and a folder that needs an outer one moves.
 */
const RENDERER_LAYERS = layered(
  'packages/renderer',
  [
    ['model', 'theme'],
    'draw',
    'io',
    ['gestures', 'modeling', 'read-only', 'rules'],
    'label-editing',
    ['keyboard', 'menu', 'palette'],
    'viewer',
    'collaborative',
  ],
  { entryOnly: ['collaborative'] },
);

module.exports = {
  forbidden: [
    {
      name: 'dom-free-no-diagram-js',
      comment: 'DOM-free packages must not import diagram-js / DOM libraries (P1).',
      severity: 'error',
      from: { path: '^packages/(schema-model|dsl)/src' },
      to: { path: 'node_modules/(diagram-js|tiny-svg|min-dom)' },
    },
    {
      name: 'dom-free-no-renderer',
      comment: 'DOM-free packages must not depend on the DOM-dependent renderer.',
      severity: 'error',
      from: { path: '^packages/(schema-model|dsl)/src' },
      to: { path: '^packages/renderer/src' },
    },
    {
      name: 'packages-no-shell',
      comment: 'Renderers and the DOM-free packages never import @miragon/modeler-shell.',
      severity: 'error',
      from: { path: '^packages/[^/]+/src' },
      // Also an unresolved specifier (the shell not installed next to the package) must fail.
      to: { path: '@miragon/modeler-shell' },
    },
    {
      name: 'dom-free-contract-types-only',
      comment:
        'DOM-free packages take only types from @miragon/modeler-api, never runtime code; the ' +
        "DSL's notation entry (src/notation/) builds the descriptor on the contract's merge " +
        'functions and ModelOutline, which have no dependencies and no DOM.',
      severity: 'error',
      from: { path: '^packages/(schema-model|dsl)/src', pathNot: '^packages/dsl/src/notation/' },
      to: { path: '@miragon/modeler-api', dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'no-circular',
      comment: 'No circular dependencies.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    ...FOLDER_RULES,
    ...RENDERER_LAYERS,
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
