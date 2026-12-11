import "event-storming-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/event-storming-renderer/assets/event-storming.css";
import "@miragon/modeler-shell/shell.css";
import "./block.css";
import { initCustomBlock } from "@notionhq/custom-blocks";
import { mergeStormText } from "@miragon/event-storming-renderer";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { boardEditor } from "event-storming-ide-editor";
import { notionEditorHost } from "./notion-editor-host.js";

await initCustomBlock();

export const editor = mountIdeEditor(
  notionEditorHost({ merge: mergeStormText }),
  boardEditor,
  document.getElementById("root"),
);
