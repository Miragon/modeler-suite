import { ModelTools, PageExport } from "@miragon/modeler-confluence/server";
import { notations } from "virtual:notations";
import { announce, appClient, contentTypeOf, userClient } from "./forge-server.js";

/** The app's functions: the MCP tools (`rovo:mcp`) and the macros' page export (`adfExport`). */
const tools = () =>
  new ModelTools({ client: userClient(), notations, contentType: contentTypeOf, announce });

export const listModels = (payload: { spaceKey?: string }) => tools().list(payload.spaceKey);

export async function getModel(payload: { modelId?: string }): Promise<string> {
  return payload.modelId
    ? tools().get(payload.modelId)
    : "Give the modelId of a model, as List models names it.";
}

export async function saveModel(payload: {
  modelId?: string;
  text?: string;
  baseVersion?: number | string;
}): Promise<string> {
  const baseVersion = Number(payload.baseVersion);
  if (!payload.modelId || payload.text === undefined || !Number.isInteger(baseVersion)) {
    return "Give modelId, text and baseVersion: the version Get a model returned.";
  }
  return tools().save(payload.modelId, payload.text, baseVersion);
}

/** The model a macro embeds: its config's `contentId`, wherever the export payload carries it. */
function configuredModelId(value: unknown, depth = 0): string | undefined {
  if (typeof value !== "object" || value === null || depth > 6) return undefined;
  const record = value as Record<string, unknown>;
  const config = record["config"] as { contentId?: unknown } | undefined;
  if (typeof config?.contentId === "string") return config.contentId;
  for (const child of Object.values(record)) {
    const found = configuredModelId(child, depth + 1);
    if (found) return found;
  }
  return undefined;
}

export const adfExport = (payload: unknown) =>
  new PageExport(appClient(), notations).adf(configuredModelId(payload));
