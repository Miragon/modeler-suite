import type { EditorModule } from "@miragon/board-host";
import "@miragon/bpmn-modeler/styles.css";
import { createCollaborativeModeler, bpmnTextRules } from "../bpmn/index.js";

export const create: EditorModule["create"] = (options) => createCollaborativeModeler(options);

export const text: NonNullable<EditorModule["text"]> = bpmnTextRules;
