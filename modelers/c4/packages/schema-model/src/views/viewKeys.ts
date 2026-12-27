import type {
  ElementId,
  ModelElement,
  StaticViewType,
  ViewKey,
  ViewType,
  Workspace,
} from "../types.js";

/** `ViewSet`'s view type constants, the prefixes of generated keys. */
const GENERATED_PREFIXES: Readonly<Record<ViewType, string>> = {
  systemLandscape: "SystemLandscape",
  systemContext: "SystemContext",
  container: "Container",
  component: "Component",
  dynamic: "Dynamic",
  deployment: "Deployment",
  filtered: "Filtered",
  custom: "Custom",
  image: "Image",
};

const GENERATED_KEY =
  /^(SystemLandscape|SystemContext|Container|Component|Dynamic|Deployment|Filtered|Custom|Image)-\d{3,}$/;

const DRAFT_PREFIXES: Readonly<Record<Exclude<StaticViewType, "systemLandscape">, string>> = {
  systemContext: "SystemContext",
  container: "Containers",
  component: "Components",
};

const LANDSCAPE_KEY = "SystemLandscape";

const draftKeysByWorkspace = new WeakMap<Workspace, Map<StaticViewType, Map<string, ViewKey>>>();

/**
 * The key an implicit view or a draft carries and is written under (SPEC 4.2):
 * `SystemLandscape`, `SystemContext-<slug>`, `Containers-<slug>`, `Components-<slug>`, the slug
 * the scope's id with `.` as `-`. A key a written view holds (case-insensitively), one in
 * Structurizr's generated pattern, or one an earlier scope of the same type got takes `-2`, `-3`.
 */
export function draftKey(
  type: StaticViewType,
  scopeId: ElementId | undefined,
  workspace: Workspace,
): ViewKey {
  const viewKeys = new ViewKeys(workspace);
  const keys = viewKeys.draftKeysOf(type);
  const known = keys.get(scopeId ?? "");
  if (known !== undefined) return known;
  return ViewKeys.unusedKey(ViewKeys.candidateKey(type, scopeId), viewKeys.takenKeys(keys));
}

/** Structurizr's `generateViewKey`: the first unused `<Type>-NNN`, case-sensitive. */
export function generateViewKey(type: ViewType, taken: ReadonlySet<ViewKey>): ViewKey {
  const prefix = GENERATED_PREFIXES[type];
  for (let counter = 1; ; counter++) {
    const key = `${prefix}-${String(counter).padStart(3, "0")}`;
    if (!taken.has(key)) return key;
  }
}

export class ViewKeys {
  constructor(private readonly workspace: Workspace) {}

  /** The elements a draft of `type` can be scoped on, in document order. */
  draftScopes(type: StaticViewType): readonly ModelElement[] {
    if (type === "systemLandscape") return [];
    const kind = type === "component" ? "container" : "softwareSystem";
    return this.workspace.elements.filter((element) => element.kind === kind);
  }

  draftKeysOf(type: StaticViewType): Map<string, ViewKey> {
    let perType = draftKeysByWorkspace.get(this.workspace);
    if (perType === undefined) {
      perType = new Map();
      draftKeysByWorkspace.set(this.workspace, perType);
    }
    const cached = perType.get(type);
    if (cached !== undefined) return cached;
    const keys = new Map<string, ViewKey>();
    const taken = this.takenKeys(keys);
    if (type === "systemLandscape") {
      keys.set("", ViewKeys.unusedKey(LANDSCAPE_KEY, taken));
    } else {
      for (const scope of this.draftScopes(type)) {
        const key = ViewKeys.unusedKey(ViewKeys.candidateKey(type, scope.id), taken);
        keys.set(scope.id, key);
        taken.add(key.toLowerCase());
      }
    }
    perType.set(type, keys);
    return keys;
  }

  takenKeys(drafts: ReadonlyMap<string, ViewKey>): Set<string> {
    return new Set([
      ...this.workspace.views.map((view) => view.key.toLowerCase()),
      ...[...drafts.values()].map((key) => key.toLowerCase()),
    ]);
  }

  static candidateKey(type: StaticViewType, scopeId: ElementId | undefined): ViewKey {
    if (type === "systemLandscape") return LANDSCAPE_KEY;
    const slug = (scopeId ?? "").replace(/[^A-Za-z0-9_-]/g, "-");
    return `${DRAFT_PREFIXES[type]}-${slug}`;
  }

  static unusedKey(candidate: ViewKey, taken: ReadonlySet<string>): ViewKey {
    const usable = (key: string) => !taken.has(key.toLowerCase()) && !GENERATED_KEY.test(key);
    if (usable(candidate)) return candidate;
    for (let counter = 2; ; counter++) {
      const key = `${candidate}-${counter}`;
      if (usable(key)) return key;
    }
  }
}
