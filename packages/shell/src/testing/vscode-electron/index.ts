export type {
  VsCodeSmokeContext,
  VsCodeSmokeFixture,
  VsCodeSmokeOptions,
} from "./smoke-session.js";
export { createFromPalette, runVsCodeSmoke } from "./driver.js";
export type {
  VsCodeSmokeDockerOptions,
  VsCodeSmokeDockerResult,
  VsCodeSmokeDockerRunOptions,
} from "./vscode-docker.js";
export {
  VSCODE_SMOKE_DOCKER_PACKAGES,
  VSCODE_SMOKE_DOCKER_VOLUMES,
  runVsCodeSmokeInDocker,
  vsCodeSmokeDockerImage,
  vsCodeSmokeDockerRunArgs,
  vsCodeSmokeDockerfile,
} from "./vscode-docker.js";
export type {
  ExtensionManifest,
  PlatformKeys,
  UserSettingsOptions,
  VsCodeSmokePaths,
  VsCodeSmokeSkippableStep,
} from "./launch.js";
export {
  DEFAULT_WINDOW_SIZE,
  VSCODE_SMOKE_SKIPPABLE_STEPS,
  customEditorViewType,
  defaultVsCodeCachePath,
  extensionIdOf,
  matchesFilenamePattern,
  platformKeys,
  resolveExtensionMain,
  vsCodeEnvironment,
  vsCodeLaunchArgs,
  vsCodeSmokeSkip,
  vsCodeUserSettings,
} from "./launch.js";
export type {
  ChromePresence,
  VsCodeSmokeHiddenResult,
  VsCodeSmokeHistoryResult,
  VsCodeSmokeHistoryView,
  VsCodeSmokeKeysResult,
  VsCodeSmokeMotionResult,
  VsCodeSmokeReloadResult,
  VsCodeSmokeReloadView,
  VsCodeSmokeResult,
  VsCodeSmokeStep,
  VsCodeSmokeThemeResult,
  VsCodeSmokeTimings,
} from "./result.js";
export { VSCODE_SMOKE_STEPS, formatVsCodeSmoke, screenshotFileName } from "./result.js";
export type { VsCodeColorTheme } from "./themes.js";
export { VSCODE_COLOR_THEMES } from "./themes.js";
export type { ColorThemeKind } from "../vscode-theme-kind.js";
export { VsCodeThemeKind } from "../vscode-theme-kind.js";
