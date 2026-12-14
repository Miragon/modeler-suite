import { ModelFrame } from "@miragon/modeler-confluence";
import { HarnessPorts } from "@miragon/modeler-confluence/testing";
import { createConfluenceEditor } from "./editor.js";

/** The diagram in the local harness, against the fake Confluence of `@miragon/modeler-confluence`. */
const ports = HarnessPorts.fromLocation();
export const frame = ModelFrame.mount({ ...createConfluenceEditor(ports.platform), ...ports });
