import { describe, expect, it, test } from 'vitest';
import {
  registerMergeConformance,
  registerNotationConformance,
} from '@miragon/modeler-api/conformance';
import { validateDocument } from '@miragon/__NOTATION__-schema-model';
import { parseText } from '../../src/index.js';
import { diagramNotation } from '../../src/notation/index.js';

const lines = (...text: string[]): string => `${text.join('\n')}\n`;

const TITLE = 'title Orders';
const ORDER = 'node order "Place order" [40, 40]';
const PAY = 'node pay "Pay" [280, 40]';
const SHIP = 'node ship "Ship" [520, 40]';
const ORDERS = lines(TITLE, ORDER, PAY, SHIP);

describe('the __DISPLAY_NAME__ notation', () => {
  registerNotationConformance(diagramNotation, it);

  it('outlines the nodes, by label', () => {
    expect(diagramNotation.outline(ORDERS).sections).toEqual([
      { title: 'Nodes', lines: ['Place order', 'Pay', 'Ship'] },
    ]);
  });

  it('reports a line it keeps as a warning, and a diagram the canvas refuses as an error', () => {
    expect(
      diagramNotation.findings(lines(ORDER, 'node order "Twice" [0, 0]', 'arrow a b')),
    ).toEqual([
      expect.objectContaining({ code: 'statement-unknown', severity: 'warning', line: 3 }),
      expect.objectContaining({ code: 'diagram-unreadable', severity: 'error', line: 1 }),
    ]);
  });

  it('writes a new diagram as one title line, whatever the title holds', () => {
    expect(diagramNotation.newModelText('New diagram')).toBe('title New diagram\n');
    expect(diagramNotation.newModelText(' Two\nlines ')).toBe('title Two lines\n');
  });
});

// The merge an IDE host (Orca) calls when an agent writes the file under the user's unsaved edits.
describe('the diagram merges an outside write into a draft', () => {
  registerMergeConformance(
    diagramNotation.merge,
    {
      base: ORDERS,
      disjoint: [
        {
          name: 'a rename outside, a move in the draft',
          external: lines(TITLE, 'node order "Order placed" [40, 40]', PAY, SHIP),
          draft: lines(TITLE, ORDER, PAY, 'node ship "Ship" [520, 200]'),
          merged: lines(
            TITLE,
            'node order "Order placed" [40, 40]',
            PAY,
            'node ship "Ship" [520, 200]',
          ),
        },
        {
          name: 'a node added outside, one removed in the draft',
          external: lines(TITLE, ORDER, PAY, SHIP, 'node pack "Pack" [760, 40]'),
          draft: lines(TITLE, ORDER, SHIP),
          merged: lines(TITLE, ORDER, SHIP, 'node pack "Pack" [760, 40]'),
        },
      ],
      conflicting: [
        {
          name: 'two renames of one node',
          external: lines(TITLE, ORDER, 'node pay "Take payment" [280, 40]', SHIP),
          draft: lines(TITLE, ORDER, 'node pay "Collect payment" [280, 40]', SHIP),
        },
        {
          name: 'a rename against a removal',
          external: lines(TITLE, ORDER, 'node pay "Take payment" [280, 40]', SHIP),
          draft: lines(TITLE, ORDER, SHIP),
        },
      ],
      invalidTexts: [lines('node order "Twice" [0, 0]', 'node order "Twice" [200, 0]')],
      parse: (text) => validateDocument(parseText(text).document),
    },
    test,
  );
});
