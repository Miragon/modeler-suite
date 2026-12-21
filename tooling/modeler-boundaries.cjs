const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

function readModelerBoundaries(modelerRoot) {
  const packageJson = JSON.parse(readFileSync(join(modelerRoot, "package.json"), "utf8"));
  const manifest = packageJson.modelerSuite;
  if (!Array.isArray(manifest?.domFreePackages) || manifest.domFreePackages.length === 0) {
    throw new Error(`${packageJson.name}: package.json needs "modelerSuite.domFreePackages".`);
  }
  const boundaries = {
    domFreePackages: manifest.domFreePackages,
    appLibraries: manifest.appLibraries ?? [],
  };
  for (const folder of boundaries.appLibraries) {
    if (!/^apps\/[^/]+$/.test(folder) || !existsSync(join(modelerRoot, folder, "package.json"))) {
      throw new Error(
        `${packageJson.name}: "modelerSuite.appLibraries" names ${folder}, which is no app of it.`,
      );
    }
  }
  for (const packageName of boundaries.domFreePackages) {
    if (!existsSync(join(modelerRoot, "packages", packageName))) {
      throw new Error(
        `${packageJson.name}: "modelerSuite" names packages/${packageName}, which does not exist.`,
      );
    }
  }
  return boundaries;
}

module.exports = { readModelerBoundaries };
