// A consumer of the built package, run by built.sync.test.ts in a Node process of its own: Node's loader
// resolves both entries through the package's exports (a self-reference, as a dependent resolves
// them from node_modules) and loads dist/ with path-intersection from node_modules. It prints what
// it measured as one JSON line on stdout.
import { readFileSync } from "node:fs";

import * as kit from "@miragon/modeler-operations";
import * as conformance from "@miragon/modeler-operations/conformance";

const message = (error) => (error instanceof Error ? error.message : String(error));

const square = (x, y) => `M${x},${y}h100v100h-100z`;
const line = "M50,50L250,50";

const conference = readFileSync(
  new URL("../fixtures/kit-toy/conference.cm.json", import.meta.url),
  "utf8",
);
const subject = (engine) => conformance.toySubject(engine, conference);
const host = conformance.directHost(conformance.TOY_READING);

const checks = {};
for (const [name, check] of Object.entries(conformance.CONFORMANCE)) {
  try {
    await check(subject(conformance.toy()), host);
    checks[name] = "holds";
  } catch (error) {
    checks[name] = message(error);
  }
}

let saboteur = "passed";
try {
  await conformance.CONFORMANCE.K4(subject(conformance.toy({ randomIds: true })), host);
} catch (error) {
  saboteur = message(error);
}

const toy = subject(conformance.toy());
const refusal = await new conformance.DirectEngineRun(
  toy.engine,
  new conformance.KitRun(toy).context(),
).refusal(conference, [{ op: "no-such-op" }]);

process.stdout.write(
  `${JSON.stringify({
    resolved: {
      root: import.meta.resolve("@miragon/modeler-operations"),
      conformance: import.meta.resolve("@miragon/modeler-operations/conformance"),
      manifest: import.meta.resolve("@miragon/modeler-operations/package.json"),
    },
    exports: { root: Object.keys(kit).sort(), conformance: Object.keys(conformance).sort() },
    crop: {
      start: kit.elementLineIntersection(square(0, 0), line, true),
      end: kit.elementLineIntersection(square(200, 0), line, false),
      waypoints: kit.croppedWaypoints(
        [
          { x: 50, y: 50 },
          { x: 250, y: 50 },
        ],
        square(0, 0),
        square(200, 0),
        line,
      ),
    },
    checks,
    saboteur,
    refusal: {
      code: refusal.code,
      isEngineRefusal: kit.isEngineRefusal(refusal),
      instanceOf: refusal instanceof kit.EngineRefusal,
    },
  })}\n`,
);
