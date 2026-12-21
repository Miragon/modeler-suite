// The Orca stub as a classic script (an IIFE in dist), served by openOrcaEditorBundle.
import { OrcaStubScript } from "./testing/orca-stub-script.js";

new OrcaStubScript(document.currentScript).install();
