# testing

The local harness, a stand-in for Confluence. Export `./testing` and bin `modeler-confluence-harness`.

- `harness-server.mjs`: the fake page and the custom content, operations and attachment API, versions on disk; serves the notation's editor bundle from `HARNESS_EDITOR_DIR`.
- `HarnessPorts`: Forge's stand-ins in the editor frame, from its URL: REST to the server, `BroadcastModelChannel` as realtime, `HarnessFlags` and the full screen modal on the fake page.
- `page/`, `Dockerfile`: the fake page, and the harness as an image.
