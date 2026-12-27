# @miragon/wardley-schema-model

[![npm](https://img.shields.io/npm/v/@miragon/wardley-schema-model)](https://www.npmjs.com/package/@miragon/wardley-schema-model)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/wardley-maps/LICENSE)

DOM-free Wardley metamodel: types, Zod validation, stage derivation, and deterministic JSON
serialization.

## Install

```bash
npm install @miragon/wardley-schema-model
```

## Usage

```ts
import { createEmptyMap, serializeMap, parseMapJSON } from "@miragon/wardley-schema-model";

const map = createEmptyMap("Tea Shop");

const json = serializeMap(map); // deterministic: stable key order, rounded coordinates
const restored = parseMapJSON(json); // validated + migrated to the current schema
```

### The map

`MapModel` puts what a map can do around the read-only data: `MapModel.of(map)` finds an element
(`element(id)`), and its `with…` methods return a changed map; `document` hands the data on.

```ts
import { MapModel } from "@miragon/wardley-schema-model";

const changed = MapModel.of(map)
  .withEvolution("cmp_kettle", 0.62, { method: "buy" }) // withoutMovement(id) clears it
  .withMethod("cmp_kettle", "outsource") // build, buy, outsource or undefined
  .withInertia("cmp_kettle") // toggles; withInertia(id, true) sets it
  .withComponentInPipeline("cmp_kettle", "pipe_kettles") // withComponentOutOfPipeline(id)
  .withPipelineRangeOfMembers("pipe_kettles").document; // or withPipelineRange(id, start, end)
```

Part of the [Wardley Maps Modeler](https://github.com/Miragon/modeler-suite/tree/main/modelers/wardley-maps) in the [Miragon modeler suite](https://github.com/Miragon/modeler-suite).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

MIT
