import type { ModuleDeclaration } from 'didi';
import NodeRenderer from './NodeRenderer.js';

export const drawModule: ModuleDeclaration = {
  __init__: ['nodeRenderer'],
  nodeRenderer: ['type', NodeRenderer],
};

export { ICONS } from './icons.js';
export { COLORS, FONT } from './styles.js';
