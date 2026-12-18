# Brand fixture

`miragon-komet-blau.svg`, the official Miragon icon (green Komet on the blue tile), vendored unchanged
from `Miragon/corporate-identity` (`docs/public/logo/miragon-komet-blau.svg`, design system 1.13.0) for
the web demo's empty-state card (guide §2, §8, §11). Never edit it by hand: re-copy it from the source.

`miragon-komet-gruen.svg` and `miragon-logo-gruen.svg` (comet and wordmark, same source folder,
corporate-identity commit d583b4f) are the geometry of the shell's watermark: `src/dom/watermark-geometry.ts`
holds their shapes unchanged, and `test/watermark-geometry.test.ts` compares the two. `brand-assets.mjs`
does not copy them (they are not in its source list), so re-copy them by hand and regenerate the
geometry module when the source changes.

The shell ships no other brand asset; a web app vendors its own copy of the start screen's icon and
passes its URL as `emptyState.komet`.
