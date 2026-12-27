import type { ShellConformanceCase } from "./harness.js";
import { cspCase } from "./csp-case.js";
import { shortcutsDialogCase } from "./dialog-case.js";
import { emptyFileCase } from "./empty-file-case.js";
import { keysCase } from "./keys-case.js";
import { labelEditorCase } from "./label-editor-case.js";
import { forcedColorsCase, reducedMotionCase } from "./media-cases.js";
import { overlayLayersCase } from "./overlay-layers-case.js";
import { paletteDragCase } from "./palette-drag-case.js";

import { geometryCase } from "./geometry-case.js";
import { legendStartCase } from "./legend-start-case.js";
import { ariaCase } from "./aria-case.js";
import { focusHandBackCase } from "./focus-hand-back-case.js";
import { appearanceCase } from "./appearance-case.js";
import { createCase } from "./create-case.js";
import { readOnlyCase } from "./read-only-case.js";
import { cleanupCase } from "./cleanup-case.js";

/**
 * The cases of every host: those of 0.1, extended for the web column, the focus hand-back of 0.2.2,
 * the legend's start state and the label editor of 0.4, the empty file on the harness's `documents`
 * (with `appearance` on each of them), reduced motion, forced colours and the canvas's overlay
 * layers, added after 0.5.0, the production webview bundle under its CSP of 0.6 (which only the
 * IDE host has) and the shell's shortcuts dialog of 0.7.
 */
export const BASE_CASES: readonly ShellConformanceCase[] = [
  geometryCase,
  legendStartCase,
  ariaCase,
  keysCase,
  focusHandBackCase,
  createCase,
  paletteDragCase,
  emptyFileCase,
  labelEditorCase,
  readOnlyCase,
  appearanceCase,
  reducedMotionCase,
  forcedColorsCase,
  overlayLayersCase,
  shortcutsDialogCase,
  cspCase,
  cleanupCase,
];
