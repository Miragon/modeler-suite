import type { ViewKey } from "@miragon/c4-schema-model";
import { DeflateLinkCodec } from "@miragon/modeler-shell/web";

/** A workspace and the view a link opens it on, as the web app's address holds them. */
export interface SharedLink {
  readonly text: string;
  readonly view: ViewKey | undefined;
}

const DOCUMENT_PARAMETER = "mz";
const VIEW_PARAMETER = "v";
const codec = new DeflateLinkCodec();

/** `#mz=<deflate-raw, base64url>&v=<view>`: the hash the web app writes for a workspace. */
export async function linkHash(text: string, view?: ViewKey): Promise<string> {
  const viewPart = view ? `&${VIEW_PARAMETER}=${encodeURIComponent(view)}` : "";
  return `${await codec.hashOf(text)}${viewPart}`;
}

/** The workspace and the view a hash holds; undefined for a hash without a readable workspace. */
export async function readLink(hash: string): Promise<SharedLink | undefined> {
  const parameters = new URLSearchParams(hash.slice(1));
  const encoded = parameters.get(DOCUMENT_PARAMETER);
  if (!encoded) return undefined;
  const text = await codec.read(`#${DOCUMENT_PARAMETER}=${encoded}`);
  return text === null ? undefined : { text, view: parameters.get(VIEW_PARAMETER) || undefined };
}
