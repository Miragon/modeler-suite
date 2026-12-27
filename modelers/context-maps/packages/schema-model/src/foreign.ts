/** The keys of a document this version understands. */
export const DOCUMENT_KEYS = ["version", "title", "contexts", "relationships"] as const;

/** The keys of a bounded context this version understands. */
export const CONTEXT_KEYS = [
  "id",
  "label",
  "subdomainType",
  "team",
  "description",
  "position",
  "size",
  "fill",
  "stroke",
] as const;

/** The keys of a relationship this version understands. */
export const RELATIONSHIP_KEYS = [
  "id",
  "from",
  "to",
  "pattern",
  "upstreamRoles",
  "downstreamRoles",
  "label",
  "description",
  "implementationTechnology",
] as const;

/**
 * The fields of `source` whose keys are not in `knownKeys`, kept so a save drops no content (L6);
 * `undefined` ones do not count. `Object.fromEntries` keeps even `__proto__` a field.
 */
export function foreignFields(
  source: object,
  knownKeys: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(source).filter(
      ([key, value]) => !knownKeys.includes(key) && value !== undefined,
    ),
  );
}

/** `known` followed by the foreign fields of `source`, sorted by key (the canonical order). */
export function withForeignFields<T extends object>(
  known: T,
  source: object,
  knownKeys: readonly string[],
): T {
  const foreign = Object.entries(foreignFields(source, knownKeys)).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  if (foreign.length === 0) return known;
  return Object.fromEntries([...Object.entries(known), ...foreign]) as T;
}
