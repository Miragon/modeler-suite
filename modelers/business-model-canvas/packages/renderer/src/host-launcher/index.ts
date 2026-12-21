import type { ModuleDeclaration } from "didi";
import HostLauncher from "./HostLauncher.js";

export const hostLauncherModule: ModuleDeclaration = {
  hostLauncher: ["type", HostLauncher],
};

export { default as HostLauncher } from "./HostLauncher.js";
