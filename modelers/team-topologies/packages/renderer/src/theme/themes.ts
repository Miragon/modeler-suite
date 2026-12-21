import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

/**
 * The modes Team Topologies draws, the one it falls back to first: the notation's own list, so the
 * contract's `appearance.themes`, the chrome of both apps and the VS Code theme bridge cannot
 * disagree.
 */
export const TEAM_TOPOLOGIES_THEMES = teamTopologiesNotation.themes;
