import {
  ModelId,
  ModelVersion,
  StoredModel,
  VersionConflictError,
  type ModelCanvas,
  type ModelChannel,
  type ModelRepository,
} from "../src/core/index.js";

/** A model's versions in memory; `writeFromOutside` is another browser or an agent. */
export function memoryModel(...initial: string[]) {
  const versions = [...initial];
  let beforeNextWrite: (() => void) | undefined;
  let failingWrites = 0;
  const stored = (index: number) =>
    new StoredModel(versions[index - 1] ?? "", ModelVersion.of(index));
  const repository: ModelRepository = {
    id: ModelId.of("model-1"),
    canEdit: async () => true,
    currentVersion: async () => ModelVersion.of(versions.length),
    read: async () => stored(versions.length),
    readVersion: async (version) => {
      if (version.number < 1 || version.number > versions.length) throw new Error("no version");
      return stored(version.number);
    },
    write: async (text, base) => {
      if (failingWrites > 0) {
        failingWrites -= 1;
        throw new Error("HTTP 429");
      }
      beforeNextWrite?.();
      beforeNextWrite = undefined;
      if (base.number !== versions.length) throw new VersionConflictError(base);
      return ModelVersion.of(versions.push(text));
    },
  };
  return {
    repository,
    versions,
    writeFromOutside: (text: string) => versions.push(text),
    /** The next writes fail, as Confluence's rate limit or a dropped connection fails them. */
    failNextWrites: (count: number) => {
      failingWrites = count;
    },
    /** A write that lands between a version check and the write. */
    writeFromOutsideDuringNextWrite: (text: string) => {
      beforeNextWrite = () => versions.push(text);
    },
  };
}

/** A line-set merge, enough to tell merged from overwritten; a line "conflict" conflicts. */
export function lineMerge(base: string, outside: string, draft: string): string {
  if (`${outside}\n${draft}`.split("\n").includes("conflict")) throw new Error("conflict");
  const baseLines = new Set(base.split("\n"));
  const draftLines = draft.split("\n");
  const removed = new Set([...baseLines].filter((line) => !draftLines.includes(line)));
  const added = draftLines.filter((line) => !baseLines.has(line));
  return [...outside.split("\n").filter((line) => !removed.has(line)), ...added].join("\n");
}

/**
 * The canvas: what it shows, and an edit the way the shell reports one. Like the shell, it keeps
 * what it showed and locks itself when it cannot read a text (`readable`).
 */
export function fakeCanvas(readable: (text: string) => boolean = () => true) {
  const state = { shown: [] as string[], current: "", locked: false };
  const canvas: ModelCanvas = {
    importText: async (text) => {
      state.locked = !readable(text);
      if (state.locked) return false;
      state.shown.push(text);
      state.current = text;
      return true;
    },
    exportText: () => state.current,
    canWrite: () => !state.locked,
  };
  return { state, canvas };
}

/** Realtime between open copies: `arrive` is a version another copy announced. */
export function fakeChannel() {
  let listener: ((version: ModelVersion) => void) | undefined;
  const announced: number[] = [];
  const channel: ModelChannel = {
    announce: (version) => void announced.push(version.number),
    listen: (onVersion) => {
      listener = onVersion;
      return () => (listener = undefined);
    },
  };
  return { channel, announced, arrive: (version: number) => listener?.(ModelVersion.of(version)) };
}

/** The start of a PNG of the given size: signature, IHDR length and type, width and height. */
export function pngOf(width: number, height: number): Uint8Array {
  const png = new Uint8Array(33);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(png.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return png;
}
