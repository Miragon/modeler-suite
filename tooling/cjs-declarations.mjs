import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

/**
 * Writes the CommonJS declarations of the package in the working folder: each `.d.cts` its
 * package.json names under `require` re-exports the `.d.ts` beside it, which `tsc` emitted. A
 * consumer on moduleResolution nodenext reads them, as Node's require of an ES module allows.
 */
class CjsDeclarations {
  static write(packageFolder) {
    const manifest = JSON.parse(readFileSync(join(packageFolder, "package.json"), "utf8"));
    for (const target of Object.values(manifest.exports ?? {})) {
      const commonJs = target?.require?.types;
      const esModule = target?.import?.types;
      if (typeof commonJs !== "string" || typeof esModule !== "string") continue;
      const module = `./${basename(esModule).replace(/\.d\.ts$/, ".js")}`;
      if (dirname(commonJs) !== dirname(esModule)) {
        throw new Error(`${commonJs}: not beside ${esModule}`);
      }
      writeFileSync(join(packageFolder, commonJs), `export * from "${module}";\n`);
    }
  }
}

CjsDeclarations.write(process.cwd());
