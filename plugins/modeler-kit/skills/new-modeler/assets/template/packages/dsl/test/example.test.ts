import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { diagramNotation } from '../src/notation/index.js';

it("keeps the example file, which Orca and the smoke tests open, equal to the notation's example", () => {
  const file = readFileSync(
    new URL('../../../example/order-fulfilment.__EXT__', import.meta.url),
    'utf8',
  );
  expect(file).toBe(diagramNotation.exampleText);
});
