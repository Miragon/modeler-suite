import { describe, expect, it } from "vitest";
import { AgentModelSave, ModelVersion } from "../src/core/index.js";
import { lineMerge, memoryModel } from "./support.js";

/** Lines that start with "?" are what the notation's parser cannot read. */
const findings = (text: string) =>
  text.split("\n").flatMap((line, index) => (line.startsWith("?") ? [`line ${index + 1}`] : []));

const save = (model: ReturnType<typeof memoryModel>, text: string, base: number) =>
  new AgentModelSave({ repository: model.repository, merge: lineMerge, findings }).save(
    text,
    ModelVersion.of(base),
  );

describe("AgentModelSave", () => {
  it("writes the agent's text as the next version when it builds on the current one", async () => {
    const model = memoryModel("a");
    expect(await save(model, "a\nb", 1)).toEqual({
      kind: "saved",
      version: ModelVersion.of(2),
      merged: false,
    });
    expect(model.versions).toEqual(["a", "a\nb"]);
  });

  it("merges a version written since the agent read the board", async () => {
    const model = memoryModel("a", "a\ntheirs");
    expect(await save(model, "a\nagent", 1)).toEqual({
      kind: "saved",
      version: ModelVersion.of(3),
      merged: true,
    });
    expect(model.versions.at(-1)).toBe("a\ntheirs\nagent");
  });

  it("saves nothing and names the findings of a text the notation cannot read", async () => {
    const model = memoryModel("a");
    expect(await save(model, "a\n?broken", 1)).toEqual({ kind: "invalid", findings: ["line 2"] });
    expect(model.versions).toEqual(["a"]);
  });

  it("saves nothing and returns the current text when the merge refuses", async () => {
    const model = memoryModel("a", "a\nconflict");
    const result = await save(model, "a\nagent", 1);
    expect(result).toMatchObject({ kind: "conflict", current: { text: "a\nconflict" } });
    expect(result.kind === "conflict" && result.current.version.number).toBe(2);
    expect(model.versions).toHaveLength(2);
  });

  it("refuses a base version the board does not have", async () => {
    const model = memoryModel("a");
    const result = await save(model, "a\nb", 5);
    expect(result.kind === "conflict" && result.current.version.number).toBe(1);
  });

  it("merges again when another write lands between its read and its write", async () => {
    const model = memoryModel("a");
    model.writeFromOutsideDuringNextWrite("a\ntheirs");
    expect(await save(model, "a\nagent", 1)).toEqual({
      kind: "saved",
      version: ModelVersion.of(3),
      merged: true,
    });
    expect(model.versions.at(-1)).toBe("a\ntheirs\nagent");
  });
});
