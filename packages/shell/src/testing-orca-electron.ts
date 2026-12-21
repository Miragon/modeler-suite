// "@miragon/modeler-shell/testing/orca-electron": smoke tests of a modeler's Orca plugin in a real Orca.
export {
  DEFAULT_ORCA_VERSION,
  ORCA_SMOKE_DOCKER_USAGE,
  orcaSmokeDockerImage,
  parseOrcaSmokeDockerArguments,
  runOrcaSmoke,
  runOrcaSmokeInDocker,
} from "./testing/orca-electron/index.js";
export type {
  OrcaSmokeDockerArguments,
  OrcaSmokeDockerOptions,
  OrcaSmokeOptions,
  OrcaSmokeResult,
} from "./testing/orca-electron/index.js";
