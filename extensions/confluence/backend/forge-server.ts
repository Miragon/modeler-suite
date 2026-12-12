import api, {
  assumeTrustedRoute,
  getAppContext,
  type RequestInit as ForgeRequestInit,
} from "@forge/api";
import { publishGlobal } from "@forge/realtime";
import {
  ConfluenceClient,
  ContentType,
  type ConfluenceNotation,
  type ConfluenceResponse,
  type ModelId,
  type ModelVersion,
} from "@miragon/modeler-confluence/server";

type Requester = ReturnType<typeof api.asUser> | ReturnType<typeof api.asApp>;

function clientAs(requester: Requester): ConfluenceClient {
  return new ConfluenceClient(
    (path, init) =>
      requester.requestConfluence(
        assumeTrustedRoute(path),
        init as ForgeRequestInit,
      ) as unknown as Promise<ConfluenceResponse>,
  );
}

/** Confluence as the user a tool acts for, so Confluence's permissions apply. */
export const userClient = (): ConfluenceClient => clientAs(api.asUser());

/** Confluence as the app, for a page export, which may run without a user. */
export const appClient = (): ConfluenceClient => clientAs(api.asApp());

/** The content type of a notation's models in the installation the function runs in. */
export function contentTypeOf(notation: ConfluenceNotation): ContentType {
  const { appAri, environmentAri } = getAppContext();
  return new ContentType(appAri.appId, environmentAri.environmentId, notation.moduleKey);
}

/** Tells a model's open copies about a version an agent saved, on its global realtime channel. */
export async function announce(id: ModelId, version: ModelVersion): Promise<void> {
  const result = await publishGlobal(id.realtimeChannel(), { version: version.number });
  if (result.errors) console.warn("modeler-confluence: realtime publish failed", result.errors);
}
