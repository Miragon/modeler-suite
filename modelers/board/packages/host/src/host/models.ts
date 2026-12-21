/**
 * The models of a board host, from the files of a repository and a registry of editors: the list
 * the model picker offers, what a file is called, its editor, and a card for a file no editor
 * of the registry covers.
 */
import { bySuffix, type BoardFiles } from "@miragon/board-files";
import type { BoardModels, ModelDescription } from "@miragon/board-renderer";

import { createEditorHandover, FileCard, openEditor } from "../facade/index.js";
import type { EditorEntry } from "../registry.js";

export interface ModelsOptions {
  files: BoardFiles;
  editors: readonly EditorEntry[];
  /** see `EmbedOptions.containHistoryKeys` */
  containHistoryKeys?: boolean | undefined;
  /** see `OpenEditorOptions.invalidText` */
  invalidText?: string | undefined;
}

interface FileName {
  folder: string;
  name: string;
  /** the name without the suffix its editor is registered for */
  stem: string;
}

/**
 * The parts of a model's path: its folder, its name and its stem.
 */
class FileNaming implements FileName {
  readonly folder: string;
  readonly name: string;
  readonly stem: string;

  constructor(path: string, suffixes: readonly string[]) {
    const slash = path.lastIndexOf("/");
    const name = path.slice(slash + 1);
    const suffix = suffixes.find(
      (one) => name.toLowerCase().endsWith(one) && name.length > one.length,
    );
    this.folder = slash < 0 ? "" : path.slice(0, slash);
    this.name = name;
    this.stem = suffix ? name.slice(0, name.length - suffix.length) : name;
  }
}

export function modelsFrom(options: ModelsOptions): BoardModels {
  const { files, editors } = options;
  const handover = createEditorHandover();
  let from: readonly string[] | undefined;
  let listed: readonly string[] = [];
  let names = new Map<string, FileName>();
  const described = new Map<string, ModelDescription>();
  const list = (): readonly string[] => {
    const paths = files.paths();
    if (paths !== from) {
      from = paths;
      listed = paths.filter((path) => bySuffix(editors, path) !== undefined);
      names = new Map(
        listed.map((path) => [path, new FileNaming(path, bySuffix(editors, path)?.suffixes ?? [])]),
      );
      described.clear();
    }
    return listed;
  };
  const titleOf = (path: string, own: FileName): string => {
    const others = [...names].filter(([other]) => other !== path).map(([, name]) => name);
    const sameStem = others.filter((other) => other.stem === own.stem);
    if (sameStem.length === 0) return own.stem;
    // two files of one name are told apart by their folder, and in one folder by their suffix
    const name = sameStem.some((other) => other.folder === own.folder) ? own.name : own.stem;
    return own.folder ? `${name} in ${own.folder}` : name;
  };
  return {
    list,
    onChange: (listener) => files.onPaths(listener),
    describe(path) {
      list();
      const entry = bySuffix(editors, path);
      if (!entry) return undefined;
      let description = described.get(path);
      if (!description) {
        description = {
          title: titleOf(path, new FileNaming(path, entry.suffixes)),
          kind: entry.kind,
        };
        described.set(path, description);
      }
      return description;
    },
    open(context) {
      const entry = bySuffix(editors, context.path);
      // a file no editor of this host shows, a board among them
      if (!entry) return new FileCard(context, { files });
      return openEditor(context, {
        entry,
        files,
        containHistoryKeys: options.containHistoryKeys,
        invalidText: options.invalidText,
        handover,
      });
    },
  };
}
