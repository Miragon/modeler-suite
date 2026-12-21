import { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { ContextMap, parseDocumentText } from "@miragon/context-maps-schema-model";
import { contextMapsNotation as notation } from "@miragon/context-maps-schema-model/notation";

class ContextMapRefusals {
  constructor(private readonly text: string) {}

  /**
   * What refuses an agent's save: the schema, and a relationship to a context not on the map, which
   * the canvas cannot show and every merge would refuse. Other findings are advice.
   */
  list(): string[] {
    const parsed = parseDocumentText(this.text);
    if (parsed.ok) {
      return ContextMap.of(parsed.document)
        .validate()
        .errors.filter((finding) => finding.rule === "endpoints-on-map")
        .map((finding) => `relationship ${finding.relationshipId ?? ""}: ${finding.message}`);
    }
    const issues = parsed.issues ?? [{ path: [], message: parsed.error }];
    return issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  }
}

/** Context Maps in Confluence: its module key, the notation's descriptor and what refuses a save. */
export const confluenceNotation = ConfluenceNotation.of({
  moduleKey: "context-map",
  notation,
  refusals: (text) => new ContextMapRefusals(text).list(),
});
