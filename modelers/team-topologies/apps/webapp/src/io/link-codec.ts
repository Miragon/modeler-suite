import LZString from "lz-string";
import type { ShareLinkCodec } from "@miragon/modeler-shell/web";
import { Topology } from "@miragon/team-topologies-schema-model";

const HASH_KEY = "d";

/**
 * `#d=…`: the diagram's compact canonical JSON, LZ-compressed into the hash, so a link and the
 * diagram it shows compare equal; one that does not read as a valid diagram is broken.
 */
export class LzStringLinkCodec implements ShareLinkCodec {
  holdsDocument(hash: string): boolean {
    return LzStringLinkCodec.#payloadOf(hash) !== null;
  }

  async read(hash: string): Promise<string | null> {
    const encoded = LzStringLinkCodec.#payloadOf(hash);
    if (encoded === null) return null;
    try {
      const json = encoded ? LZString.decompressFromEncodedURIComponent(encoded) : "";
      if (!json) throw new Error("The diagram data could not be decompressed.");
      const topology = Topology.parse(json);
      const [idProblem] = topology.idProblems();
      if (idProblem) throw new Error(idProblem.message);
      return topology.text(false);
    } catch (error) {
      console.warn("[tt-modeler] Could not read the shared link:", error);
      return null;
    }
  }

  async hashOf(text: string): Promise<string> {
    return `#${HASH_KEY}=${LZString.compressToEncodedURIComponent(text)}`;
  }

  static #payloadOf(hash: string): string | null {
    return new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash).get(HASH_KEY);
  }
}
