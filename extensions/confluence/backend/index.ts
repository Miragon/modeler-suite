import { ModelTools, PageExport } from "@miragon/modeler-confluence/server";
import { notations } from "virtual:notations";
import { ForgeServer } from "./forge-server.js";
import { MacroExportPayload } from "./macro-export-payload.js";

/**
 * The app's functions, which Forge calls by their export names: the MCP tools (`rovo:mcp`) and
 * the macros' page export (`adfExport`). Each hands its payload to the package's classes.
 */
const forge = new ForgeServer();

const tools = () => new ModelTools({ client: forge.userClient(), notations, platform: forge });

export const listModels = (payload: { spaceKey?: string }) => tools().list(payload.spaceKey);

export const getModel = (payload: { modelId?: string }) =>
  payload.modelId
    ? tools().get(payload.modelId)
    : "Give the modelId of a model, as List models names it.";

export const saveModel = (payload: {
  modelId?: string;
  text?: string;
  baseVersion?: number | string;
}) =>
  payload.modelId && payload.text !== undefined && Number.isInteger(Number(payload.baseVersion))
    ? tools().save(payload.modelId, payload.text, Number(payload.baseVersion))
    : "Give modelId, text and baseVersion: the version Get a model returned.";

export const adfExport = async (payload: unknown) => {
  const macro = new MacroExportPayload(payload);
  const embedded = { modelId: macro.modelId(), pageId: macro.pageId() };
  return (await new PageExport(forge.appClient(), notations, forge).adf(embedded)).toJSON();
};
