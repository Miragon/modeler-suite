# core

What a model in Confluence is and does, without DOM, Forge or a notation.

- **Value objects:** `ModelId` (with its realtime channel), `ModelVersion`, `StoredModel`, `ContentType` (`forge:<app>:<environment>:<module>`, built and read only here), `ModelPicture` (a PNG with its size and `data:` URL), `ConfluenceNotation` (a notation as Confluence reads it from its `NotationDescriptor`: names, suffix, a new model with the example in it, merge, what refuses an agent's save, the outline).
- **Ports:** `ModelRepository`, `ModelPictures`, `ModelChannel`.
- **Use cases:** `ModelSync` (canvas ↔ repository: debounced saves, the repository's version as base, merges), `AgentModelSave` (an agent's save: findings, merge, retry), `PictureRefresh` (the picture once the saves settle), `PictureLoader` (pictures for a list of models: a few downloads at a time, each model version once).
