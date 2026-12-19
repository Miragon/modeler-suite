# Third-party notices

`@miragon/modeler-operations` ports the layout utilities of
[diagram-js](https://github.com/bpmn-io/diagram-js) 15.30.1 in `src/kit/manhattan.ts` and its
build: `lib/layout/ManhattanLayout.js`, `LayoutUtil.js`, `CroppingConnectionDocking.js` and
`lib/util/Geometry.js`. That file opens with a legal comment (`/*! ... */`) that carries the
notice below, which esbuild keeps in `dist/index.js`. A bundle built with legal comments dropped
or moved to a separate file must ship this notice itself.

The kit calls [path-intersection](https://github.com/bpmn-io/path-intersection) 4.2.1 (MIT,
derived from Snap.svg under the Apache License 2.0) as a dependency and does not bundle it. A
bundle that inlines path-intersection must ship its `LICENSE` and its `NOTICE`.

## diagram-js

The MIT License (MIT)

Copyright (c) 2014-present Camunda Services GmbH

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
