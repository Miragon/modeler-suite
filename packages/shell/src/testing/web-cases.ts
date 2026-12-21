import type { ShellConformanceCase } from "./harness.js";
import { discoverabilityCase } from "./discoverability-case.js";
import { prerenderedStartCase } from "./prerendered-start-case.js";
import { webChromeCase } from "./web-chrome-case.js";
import { emptyStateCase } from "./empty-state-case.js";
import { toastsCase } from "./toasts-case.js";
import { problemsListCase } from "./problems-list-case.js";
import { dropZoneCase } from "./drop-zone-case.js";

/**
 * The web column's cases (0.2), in this order after the 0.1 cases of `BASE_CASES` (`cases.ts`):
 * `webChrome` (primary action, legal line, raised zoom row, File entries), `emptyState`, `toasts`,
 * `problemsList`, `dropZone`, `discoverability` and `prerenderedStart`. Each runs in every host;
 * outside the hosts it applies to it asserts that nothing of it shows (API.md, `./testing`).
 */
export const WEB_CASES: readonly ShellConformanceCase[] = [
  webChromeCase,
  emptyStateCase,
  toastsCase,
  problemsListCase,
  dropZoneCase,
  discoverabilityCase,
  prerenderedStartCase,
];
