/**
 * The `./findings` entry: what is wrong with a topology, for a host that checks files and edits
 * none, such as a validator. It loads the schema model and never the engine.
 */
export {
  TEAM_TOPOLOGY_FINDING_CODES,
  type TeamTopologyFinding,
  type TeamTopologyFindingCode,
  TeamTopologyFindings,
} from "./reading/findings.js";
