import type { Point, Size } from "@miragon/board-schema-model";
import { type BoardHost, HostPorts } from "../host/index.js";
import {
  assetPath,
  checkImage,
  fitImage,
  formatBytes,
  takenIn,
  type BoardStore,
} from "../store/index.js";
import { notices } from "./notices.js";

// ── images ───────────────────────────────────────────────────────────────────

/**
 * Image files as files of the repository and as image nodes.
 */
export class ImageImport {
  constructor(private readonly board: { host: BoardHost; store: BoardStore }) {}

  /** the picture's own size; undefined when it has none (an SVG without one), "unreadable" when it is no picture */
  static async #naturalSize(blob: Blob): Promise<Size | undefined | "unreadable"> {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image.naturalWidth > 0 && image.naturalHeight > 0
        ? { width: image.naturalWidth, height: image.naturalHeight }
        : undefined;
    } catch {
      return "unreadable";
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Image files become files of the repository (the host's images, `assets/<name>`) and one image
   * node each, which holds the path and nothing else. A node is written once the host has stored
   * its file, which may take a promise's time. A file the board does not take, or the host refuses,
   * is named in a notice with the reason. Returns the ids of the new nodes.
   */
  async run(files: readonly File[], centre: Point): Promise<string[]> {
    const { board } = this;
    const added: string[] = [];
    const images = HostPorts.of(board.host).images();
    if (images.store === undefined) {
      if (files.length > 0)
        notices.push(
          "refused",
          "This board cannot store a new image yet. Add it to the repository first.",
        );
      return added;
    }
    for (const file of files) {
      const name = file.name === "" ? "The pasted file" : file.name;
      const check = checkImage(file);
      if (!check.ok) {
        notices.push("refused", check.reason);
        continue;
      }
      // the same bytes under the type its extension stands for: what the image route would answer with
      const blob = file.slice(0, file.size, check.type);
      const size = await ImageImport.#naturalSize(blob);
      if (board.store.ended) return added;
      if (size === "unreadable") {
        notices.push("refused", `${name} was not added: it could not be read as an image.`);
        continue;
      }
      let path: string;
      try {
        path = assetPath(file.name, check.extension, takenIn(images));
        // a store that returns at once is followed by its node in the same task, as it was measured
        const stored = images.store(path, blob);
        if (stored !== undefined) await stored;
      } catch (error) {
        if (board.store.ended) return added;
        const reason = error instanceof Error ? error.message : String(error);
        notices.push("refused", `${name} was not added: ${reason}`);
        continue;
      }
      if (board.store.ended) return added;
      const offset = added.length * 28;
      added.push(
        board.store.addNode(
          { type: "image", file: path, ...fitImage(size) },
          { x: centre.x + offset, y: centre.y + offset },
        ),
      );
      notices.push("added", `${path} is a file of the repository now (${formatBytes(blob.size)}).`);
    }
    return added;
  }
}
