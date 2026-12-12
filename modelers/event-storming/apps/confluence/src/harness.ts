import { mountModel } from "@miragon/modeler-confluence";
import { harnessPorts } from "@miragon/modeler-confluence/testing";
import { confluenceEditor } from "./editor.js";

/** The board in the local harness, against the fake Confluence of `@miragon/modeler-confluence`. */
export const editor = mountModel({ ...confluenceEditor, ...harnessPorts() });
