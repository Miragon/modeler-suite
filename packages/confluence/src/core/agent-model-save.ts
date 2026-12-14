import type { ModelTextMerge } from "@miragon/modeler-api";
import type { ModelVersion } from "./model-version.js";
import { VersionConflictError, type ModelRepository } from "./ports.js";
import type { StoredModel } from "./stored-model.js";

export type AgentSaveResult =
  | { readonly kind: "saved"; readonly version: ModelVersion; readonly merged: boolean }
  /** The notation cannot read the text: nothing was saved. */
  | { readonly kind: "invalid"; readonly findings: readonly string[] }
  /** Nothing was saved; the agent starts again from `current`. */
  | { readonly kind: "conflict"; readonly reason: string; readonly current: StoredModel };

export interface AgentModelSaveOptions {
  repository: ModelRepository;
  merge: ModelTextMerge;
  /** What the notation's parser cannot read in a text; empty when it reads all of it. */
  findings(text: string): readonly string[];
}

/** A write that keeps landing between the read and the write gives up after this many tries. */
const MAX_ATTEMPTS = 3;

/**
 * Saves a model text an agent wrote on top of a base version. A version written since then is
 * merged in with the notation's merge, as the canvas does for its user; a text the notation cannot
 * read, or a change the merge refuses, saves nothing and tells the agent why.
 */
export class AgentModelSave {
  readonly #options: AgentModelSaveOptions;

  constructor(options: AgentModelSaveOptions) {
    this.#options = options;
  }

  async save(agentText: string, base: ModelVersion): Promise<AgentSaveResult> {
    const findings = this.#options.findings(agentText);
    if (findings.length > 0) return { kind: "invalid", findings };
    const { repository } = this.#options;
    const baseModel = await repository.readVersion(base).catch(() => undefined);
    for (let attempt = 1; ; attempt++) {
      const current = await repository.read();
      if (!baseModel || base.isNewerThan(current.version) || base.number < 1) {
        return { kind: "conflict", reason: `The model has no version ${base.number}.`, current };
      }
      const merged = !base.equals(current.version);
      let next: string;
      try {
        next = merged ? this.#options.merge(baseModel.text, current.text, agentText) : agentText;
      } catch (error) {
        const reason = `A change made since version ${base.number} touches the same elements: ${String(error)}`;
        return { kind: "conflict", reason, current };
      }
      try {
        return { kind: "saved", version: await repository.write(next, current.version), merged };
      } catch (error) {
        if (!(error instanceof VersionConflictError) || attempt >= MAX_ATTEMPTS) throw error;
      }
    }
  }
}
