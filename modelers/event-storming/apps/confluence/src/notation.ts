import { ConfluenceNotation } from "@miragon/modeler-confluence/server";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

/** Event Storming in Confluence: its manifest's module key and the notation's descriptor. */
export const confluenceNotation = ConfluenceNotation.of({
  moduleKey: "event-storming-board",
  notation: eventStormingNotation,
});
