import {
  installOrcaEditorStub,
  type OrcaEditorStub,
  type OrcaEditorStubOptions,
} from "./orca-stub.js";
import { STUB_OPTIONS_ATTRIBUTE } from "./vscode-stub-script.js";

/**
 * The Orca stub as its own classic script installs it, from that `<script>` element.
 */
export class OrcaStubScript {
  /**
   * Installs the Orca stub with the options its own `<script>` element carries in `data-options`:
   * the classic script `openOrcaEditorBundle` serves as the first script of the editor's `<head>`.
   */
  constructor(private readonly script: Element | null) {}

  install(): OrcaEditorStub {
    const options = this.script?.getAttribute(STUB_OPTIONS_ATTRIBUTE);
    if (!options) {
      throw new Error(
        `@miragon/modeler-shell: the Orca stub's <script> carries no ${STUB_OPTIONS_ATTRIBUTE}`,
      );
    }
    return installOrcaEditorStub(JSON.parse(options) as OrcaEditorStubOptions);
  }
}
