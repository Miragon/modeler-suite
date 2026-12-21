import { defineConfig } from 'tsup';

export default defineConfig({
  // `./notation`: the descriptor hosts read without the canvas (the extension host, Orca's merge).
  entry: { index: 'src/index.ts', 'notation/index': 'src/notation/index.ts' },
  format: ['esm', 'cjs'],
  sourcemap: true,
  clean: true,
  external: ['@miragon/__NOTATION__-schema-model', '@miragon/modeler-api'],
});
