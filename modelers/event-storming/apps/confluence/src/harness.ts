import { ModelFrame } from "@miragon/modeler-confluence";
import { HarnessPorts } from "@miragon/modeler-confluence/testing";
import { confluenceEditor } from "./editor.js";

/** The board in the local harness, against the fake Confluence of `@miragon/modeler-confluence`. */
export const frame = ModelFrame.mount({ ...confluenceEditor, ...HarnessPorts.fromLocation() });
