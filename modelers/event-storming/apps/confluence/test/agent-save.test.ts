import { describe, expect, it } from "vitest";
import { saveFromAgent, type AgentBoardStore } from "../src/agent-save.js";
import { VersionConflictError } from "../src/board-store.js";

/** A board's versions in memory; `beforeNextWrite` lands a write from someone else first. */
function memoryBoard(...initial: string[]) {
  const versions = [...initial];
  let beforeNextWrite: (() => void) | undefined;
  const store: AgentBoardStore = {
    read: async () => ({ text: versions.at(-1) ?? "", version: versions.length }),
    readVersion: async (version) => ({ text: versions[version - 1] ?? "", version }),
    write: async (text, baseVersion) => {
      beforeNextWrite?.();
      beforeNextWrite = undefined;
      if (baseVersion !== versions.length) throw new VersionConflictError(baseVersion);
      return versions.push(text);
    },
  };
  return {
    store,
    versions,
    writeFromOutsideDuringNextSave: (text: string) => {
      beforeNextWrite = () => versions.push(text);
    },
  };
}

/** A line-set merge; a line "conflict" conflicts. */
function lineMerge(base: string, outside: string, draft: string): string {
  if (`${outside}\n${draft}`.split("\n").includes("conflict")) throw new Error("same line");
  const baseLines = new Set(base.split("\n"));
  const draftLines = draft.split("\n");
  const removed = new Set([...baseLines].filter((line) => !draftLines.includes(line)));
  const added = draftLines.filter((line) => !baseLines.has(line));
  return [...outside.split("\n").filter((line) => !removed.has(line)), ...added].join("\n");
}

/** Lines that start with "?" are what the notation's parser cannot read. */
const findings = (text: string) =>
  text.split("\n").flatMap((line, index) => (line.startsWith("?") ? [`line ${index + 1}`] : []));

const save = (board: ReturnType<typeof memoryBoard>, text: string, baseVersion: number) =>
  saveFromAgent({ store: board.store, merge: lineMerge, findings }, text, baseVersion);

describe("saveFromAgent", () => {
  it("writes the agent's text as the next version when it builds on the current one", async () => {
    const board = memoryBoard("a");
    expect(await save(board, "a\nb", 1)).toEqual({ kind: "saved", version: 2, merged: false });
    expect(board.versions).toEqual(["a", "a\nb"]);
  });

  it("merges a version written since the agent read the board", async () => {
    const board = memoryBoard("a", "a\ntheirs");
    expect(await save(board, "a\nagent", 1)).toEqual({ kind: "saved", version: 3, merged: true });
    expect(board.versions.at(-1)).toBe("a\ntheirs\nagent");
  });

  it("saves nothing and names the findings of a text the notation cannot read", async () => {
    const board = memoryBoard("a");
    expect(await save(board, "a\n?broken", 1)).toEqual({ kind: "invalid", findings: ["line 2"] });
    expect(board.versions).toEqual(["a"]);
  });

  it("saves nothing and returns the current text when the merge refuses", async () => {
    const board = memoryBoard("a", "a\nconflict");
    const result = await save(board, "a\nagent", 1);
    expect(result).toMatchObject({ kind: "conflict", version: 2, text: "a\nconflict" });
    expect(board.versions).toHaveLength(2);
  });

  it("refuses a base version the board does not have", async () => {
    const board = memoryBoard("a");
    expect(await save(board, "a\nb", 5)).toMatchObject({ kind: "conflict", version: 1 });
  });

  it("merges again when another write lands between its read and its write", async () => {
    const board = memoryBoard("a");
    board.writeFromOutsideDuringNextSave("a\ntheirs");
    expect(await save(board, "a\nagent", 1)).toEqual({ kind: "saved", version: 3, merged: true });
    expect(board.versions.at(-1)).toBe("a\ntheirs\nagent");
  });
});
