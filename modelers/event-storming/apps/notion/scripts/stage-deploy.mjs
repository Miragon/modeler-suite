// Stages a standalone Worker project in .deploy/ for `ntn workers deploy`: Notion's cloud build
// installs from the public npm registry, so it cannot resolve the suite's workspace packages.
// The block is built here, in the suite, and deployed as a static block; the staged project
// depends on @notionhq/workers alone.
import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stage = resolve(app, ".deploy");
const appPackage = JSON.parse(await readFile(resolve(app, "package.json"), "utf8"));

execFileSync("npx", ["vite", "build", "blocks/board"], { cwd: app, stdio: "inherit" });

await rm(stage, { recursive: true, force: true });
await mkdir(resolve(stage, "src"), { recursive: true });
await cp(resolve(app, "blocks/board/dist"), resolve(stage, "block"), { recursive: true });
await cp(resolve(app, "src/board-block.ts"), resolve(stage, "src/board-block.ts"));
await writeFile(
  resolve(stage, "src/index.ts"),
  `import { Worker } from "@notionhq/workers";
import { declareBoardBlock } from "./board-block.js";

const worker = new Worker();
export default worker;

declareBoardBlock(worker, { type: "static", path: "./block" });
`,
);
await writeFile(
  resolve(stage, "package.json"),
  `${JSON.stringify(
    {
      name: "event-storming-notion-deploy",
      private: true,
      type: "module",
      scripts: { build: "tsc -p tsconfig.json" },
      dependencies: { "@notionhq/workers": appPackage.dependencies["@notionhq/workers"] },
      devDependencies: { typescript: appPackage.devDependencies.typescript },
    },
    null,
    2,
  )}\n`,
);
await writeFile(
  resolve(stage, "tsconfig.json"),
  `${JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022",
        module: "nodenext",
        moduleResolution: "nodenext",
        outDir: "./dist",
        rootDir: "./src",
        strict: true,
        skipLibCheck: true,
      },
      include: ["src/**/*"],
    },
    null,
    2,
  )}\n`,
);
if (existsSync(resolve(app, "workers.json"))) {
  await cp(resolve(app, "workers.json"), resolve(stage, "workers.json"));
}
console.log(`[event-storming-notion] staged ${stage}: run \`ntn workers deploy --no-git\` there`);
