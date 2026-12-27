/**
 * The `./findings` entry: what is wrong with a board, for a host that checks files and edits none,
 * such as a validator. Like `./reading` it loads neither the engine nor zod.
 */
export {
  BOARD_FINDING_CODES,
  type BoardFinding,
  type BoardFindingCode,
  BoardFindings,
} from "./reading/findings.js";
export type { ModelFile, ModelFiles } from "./reading/index.js";
