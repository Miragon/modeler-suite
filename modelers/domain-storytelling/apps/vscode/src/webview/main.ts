import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The renderer's stylesheet brings the vendored tokens, egon-core's sheet and the mapping onto the
// roles; the shell's comes after it, so the chrome wins where both style the same element.
import "@miragon/domain-storytelling-renderer/style.css";
import "@miragon/modeler-shell/shell.css";
import type { CollaborativeDomainStoryModeler } from "@miragon/domain-storytelling-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { vsCodeEditorHost } from "@miragon/modeler-shell/vscode/webview";
import { storyEditor } from "domain-storytelling-ide-editor";

const editor = mountIdeEditor(vsCodeEditorHost(), storyEditor);

/** For test pages: the mounted parts, and `ready` once the first `init` import settled. */
export const webview: {
  shell: ShellHandle;
  modeler: CollaborativeDomainStoryModeler;
  connection: DiagramJsConnection;
  ready: Promise<void>;
} = editor;
