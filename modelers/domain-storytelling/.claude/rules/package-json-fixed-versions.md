---
paths:
  - "**/package.json"
---

# Always use fixed dependency versions

Never use version ranges (`^`, `~`, `>=`, `*`) in `package.json`. Always pin to an exact version
(e.g. `"diagram-js": "15.30.1"`).

This applies to `dependencies` and `devDependencies`, including the internal
`@miragon/domain-storytelling-*` workspace dependencies, which are pinned to the exact current
workspace version (not `*` or `workspace:*`); npm links them locally because the versions match,
and release-please bumps them on release (see the suite's
[docs/ci-and-releases.md](../../../../docs/ci-and-releases.md)).

**egon-core is a URL pin.** The renderer draws with
[egon-core](https://github.com/Miragon/egon-core), which is not on npm. `packages/renderer` and
`packages/schema-model`, the two workspaces that import it, name the archive of the same GitHub
release (bump both together); the apps bundle it through them and read its licence files from
the renderer's:

    "egon-core": "https://github.com/Miragon/egon-core/releases/download/v0.7.0/egon-core-0.7.0.tgz"

The lockfile records its integrity, `Miragon/actions/pin-npm-dependencies` accepts the URL, and
Dependabot never moves it: a new egon-core release is a manual bump of the URL, then `npm install`
from the root. The root `.npmrc`'s `min-release-age` (7 days) does not reach a URL either, so the
cooldown does not hold a bump back: egon-core is Miragon's own release, taken on purpose for its
fixes after reading its release notes, and the bump is reviewed in its pull request like code.
In return egon-core follows the suite's supply-chain rules in Yarn's terms (its ADR ENG-1, its
`.yarnrc.yml`, [egon-core#471](https://github.com/Miragon/egon-core/pull/471)): it resolves no npm version younger than 7 days, runs no install script of a
dependency that its `dependenciesMeta` does not list, and gives Dependabot a 7-day cooldown, so
what its release archive is built with passed the same age gate as the suite's own dependencies,
its own contract `@miragon/modeler-api` included.
egon-core pins `@miragon/modeler-api`, `diagram-js` and `didi` as plain dependencies; while they
match the suite's, npm dedupes them to one copy (`npm ls diagram-js didi @miragon/modeler-api`
shows each `deduped`). A diagram-js or didi bump of the suite therefore needs an egon-core release
that follows it, since the renderer registers its own diagram-js modules in egon-core's injector.
A contract bump does not: until egon-core follows, npm installs egon-core's copy of the contract
beside the suite's, which the contract allows. A modeler states the release it implements in
`meta.apiVersion`, hosts match it on the major, and `isMergeConflict` tells a conflict apart across
copies. egon-core does not take the contract as a ranged peer for that reason: `meta.apiVersion`
would then name the suite's release, which egon-core never ran the conformance kit against.

**No ranged `peerDependencies` here.** The other modelers declare `zod` and the
`diagram-js` / `didi` / `tiny-svg` ecosystem as ranged peers so that a host installing their npm
packages dedupes them against its own copy. This modeler publishes nothing to npm: every workspace
is `private` (a package that depends on a GitHub archive must not be published), and the web app
and the VS Code extension bundle the packages from source. No host ever installs them, so there is
nothing to dedupe, and a runtime library is an exact `dependency` of the package that imports it.

Exact pinning is enforced in CI by
[`Miragon/actions/pin-npm-dependencies`](https://github.com/Miragon/actions/tree/main/pin-npm-dependencies).

When adding a dependency: install it with `npm install <pkg> -w <workspace>` from the repository
root (the root `.npmrc` sets `save-exact=true`), then check the installed version with
`npm ls <pkg>` and make sure that exact version is in `package.json`. Keep it on the version the
rest of the suite uses: the hoisted root copy is the one the bundles take.
