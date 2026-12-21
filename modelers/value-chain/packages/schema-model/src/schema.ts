import { z } from "zod";

/** Larger values overflow the 3-decimal rounding to Infinity or turn the fitted view into NaN. */
export const COORDINATE_LIMIT = 1e9;

const coordinate = z.number().finite().min(-COORDINATE_LIMIT).max(COORDINATE_LIMIT);

// Sizes below 0.0005 would round to 0 and fail re-validation.
const size = z.number().finite().min(1).max(COORDINATE_LIMIT);

// Strict: the editor recomputes bounds and points on every edit, so no unknown key could survive.
const boundsSchema = z.strictObject({
  x: coordinate,
  y: coordinate,
  width: size,
  height: size,
});

const pointSchema = z.strictObject({ x: coordinate, y: coordinate });

const elementBaseFields = {
  id: z.string().min(1),
  name: z.string(),
  bounds: boundsSchema,
  color: z.string().min(1).optional(),
};

// Unknown keys (vendor extensions, a newer tool's fields) are kept and written back unchanged.
export const stepElementSchema = z.looseObject({
  ...elementBaseFields,
  elementType: z.literal("step"),
  link: z.string().min(1).optional(),
});

export const orgUnitElementSchema = z.looseObject({
  ...elementBaseFields,
  elementType: z.literal("orgUnit"),
});

export const diagramElementSchema = z.discriminatedUnion("elementType", [
  stepElementSchema,
  orgUnitElementSchema,
]);

export const chainConnectionSchema = z.looseObject({
  id: z.string().min(1),
  connectionType: z.union([z.literal("sequence"), z.literal("hierarchy"), z.literal("assignment")]),
  source: z.string().min(1),
  target: z.string().min(1),
  waypoints: z.array(pointSchema).min(2),
});

export const documentMetaSchema = z.looseObject({ name: z.string() });

export const valueChainDocumentSchema = z.looseObject({
  schemaVersion: z.number().int().positive(),
  meta: documentMetaSchema,
  elements: z.array(diagramElementSchema),
  connections: z.array(chainConnectionSchema),
});

export type ValueChainDocumentInput = z.input<typeof valueChainDocumentSchema>;
