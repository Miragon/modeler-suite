import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export interface OrcaSmokeOptions {
  /** The built plugin folder, which holds `orca-plugin.json`. */
  plugin: string;
  /** The extracted Orca (`squashfs-root` of its AppImage); default `$ORCA_APP`. */
  app?: string | undefined;
  /** The document the smoke opens, such as `smoke.storm`. */
  document: { name: string; text: string };
  /** Screenshots and logs; default `test-results/orca-smoke`. */
  results?: string | undefined;
  /** The editor's size for every shot; default 1200 × 800. */
  size?: { width: number; height: number } | undefined;
  log?: ((line: string) => void) | undefined;
}

export interface OrcaSmokeResult {
  version: string;
  pluginKey: string;
  steps: string[];
}

/** Chromium's error for a capture of a frame its compositor has not drawn yet. */
const UNDRAWN_FRAME = "UnknownVizError";

interface CliResult {
  ok?: boolean;
  result?: Record<string, unknown>;
  error?: { code?: string; message?: string };
}

/** What the Orca CLI of one smoke run works with. */
interface OrcaCliSetup {
  /** The `orca-ide` executable. */
  cli: string;
  env: NodeJS.ProcessEnv;
  /** The built plugin folder. */
  plugin: string;
  /** The document the editor opens. */
  file: string;
  /** Where the screenshots go. */
  results: string;
  size: { width: number; height: number };
  log: (line: string) => void;
}

/**
 * The Orca CLI of one smoke run, on its profile.
 */
class OrcaCli {
  readonly #setup: OrcaCliSetup;

  constructor(setup: OrcaCliSetup) {
    this.#setup = setup;
  }

  /** Runs `orca <args> --json`; throws when it fails, unless `allowFailure`. */
  run(args: readonly string[], allowFailure = false): CliResult {
    const { cli, env } = this.#setup;
    const run = spawnSync(cli, [...args, "--json"], { encoding: "utf8", env, timeout: 120_000 });
    let parsed: CliResult;
    try {
      parsed = JSON.parse(run.stdout) as CliResult;
    } catch {
      throw new Error(`orca ${args.join(" ")} printed no JSON: ${run.stdout}${run.stderr}`);
    }
    if (!allowFailure && parsed.ok === false) {
      throw new Error(`orca ${args.join(" ")}: ${parsed.error?.message ?? JSON.stringify(parsed)}`);
    }
    return parsed;
  }

  /** A screenshot of the editor with the document; what the editor reported. */
  shot(name: string, extra: readonly string[] = []): Record<string, unknown> {
    // Chromium's compositor refuses the capture while the frame was never drawn yet, which a fresh
    // Orca under Xvfb sometimes does right after a load. A shot changes nothing, so it may simply
    // run again.
    for (let attempt = 0; ; attempt++) {
      try {
        return OrcaCli.#checkedShot(name, this.#shotOnce(name, extra));
      } catch (error) {
        if (attempt >= 3 || !String(error).includes(UNDRAWN_FRAME)) throw error;
        this.#setup.log(`${name}: the frame was not drawn yet, once more`);
        spawnSync("sleep", ["1"]);
      }
    }
  }

  pluginLogs(pluginKey: string): string {
    const { cli, env } = this.#setup;
    return spawnSync(cli, ["plugin", "logs", pluginKey], { encoding: "utf8", env }).stdout;
  }

  #shotOnce(name: string, extra: readonly string[]): CliResult {
    const { plugin, file, size, results } = this.#setup;
    return this.run([
      "plugin",
      "shot",
      plugin,
      "--editor",
      file,
      "--width",
      String(size.width),
      "--height",
      String(size.height),
      "--out",
      join(results, `${name}.png`),
      ...extra,
    ]);
  }

  static #checkedShot(name: string, run: CliResult): Record<string, unknown> {
    const result = run.result!;
    const errors = result.errors as unknown[] | undefined;
    if (errors && errors.length > 0)
      throw new Error(`${name}: the editor reported ${JSON.stringify(errors)}`);
    return result;
  }
}

/**
 * Orca's process group: started, waited for and stopped.
 */
class OrcaProcess {
  readonly #child: ChildProcess;
  #stderr = "";

  constructor(app: string, env: NodeJS.ProcessEnv) {
    this.#child = spawn(join(app, "AppRun"), ["--no-sandbox", "--password-store=basic"], {
      env,
      stdio: ["ignore", "ignore", "pipe"],
      detached: true,
    });
    this.#child.stderr?.on(
      "data",
      (chunk: Buffer) => (this.#stderr = `${this.#stderr}${chunk}`.slice(-4000)),
    );
  }

  /** Waits until Orca's runtime is ready, at most 90 s; how long it took. */
  async awaitReady(orca: OrcaCli): Promise<number> {
    const started = Date.now();
    for (;;) {
      const status = orca.run(["status"], true).result as
        { runtime?: { state?: string; reachable?: boolean } } | undefined;
      if (status?.runtime?.reachable && status.runtime.state === "ready") break;
      if (Date.now() - started > 90_000)
        throw new Error(`Orca did not start in 90 s: ${this.#stderr}`);
      await OrcaProcess.#sleep(1000);
    }
    return Date.now() - started;
  }

  /**
   * Ends Orca with every process it started. AppRun is the AppImage's start script, so a signal to
   * it alone leaves Orca and its helpers running, still writing into the profile.
   */
  async stop(): Promise<void> {
    const groupId = this.#child.pid;
    if (groupId === undefined) return;
    for (const [signal, waitMs] of [
      ["SIGTERM", 10_000],
      ["SIGKILL", 5_000],
    ] as const) {
      if (!OrcaProcess.#groupAlive(groupId)) return;
      process.kill(-groupId, signal);
      for (
        const started = Date.now();
        OrcaProcess.#groupAlive(groupId) && Date.now() - started < waitMs;
      ) {
        await OrcaProcess.#sleep(100);
      }
    }
  }

  static #sleep(ms: number): Promise<void> {
    return new Promise((done) => setTimeout(done, ms));
  }

  static #groupAlive(groupId: number): boolean {
    try {
      process.kill(-groupId, 0);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * One run of the Orca smoke: its steps, in the order they passed.
 */
class OrcaSmoke {
  readonly #options: OrcaSmokeOptions;
  readonly #log: (line: string) => void;
  readonly #steps: string[] = [];

  constructor(options: OrcaSmokeOptions) {
    this.#options = options;
    this.#log = options.log ?? ((line: string) => console.log(`[orca-smoke] ${line}`));
  }

  async run(): Promise<OrcaSmokeResult> {
    const options = this.#options;
    const results = resolve(options.results ?? "test-results/orca-smoke");
    mkdirSync(results, { recursive: true });
    const app = options.app ?? process.env.ORCA_APP;
    if (!app) throw new Error("runOrcaSmoke needs the extracted Orca: pass app or set ORCA_APP");
    const cli = join(app, "resources", "bin", "orca-ide");
    if (!existsSync(cli)) throw new Error(`no Orca CLI at ${cli}`);
    const version = spawnSync(cli, ["--version"], { encoding: "utf8" }).stdout.trim();
    this.#step("resolve", `Orca ${version} at ${app}`);

    const profile = mkdtempSync(join(tmpdir(), "modeler-shell-orca-"));
    const workspace = join(profile, "work");
    mkdirSync(workspace, { recursive: true });
    const file = join(workspace, options.document.name);
    writeFileSync(file, options.document.text);
    const env = {
      ...process.env,
      HOME: profile,
      XDG_CONFIG_HOME: join(profile, "config"),
      XDG_CACHE_HOME: join(profile, "cache"),
      ORCA_BACKGROUND_LAUNCH: "1",
      CI: "1",
    };
    const orca = new OrcaCli({
      cli,
      env,
      plugin: options.plugin,
      file,
      results,
      size: options.size ?? { width: 1200, height: 800 },
      log: this.#log,
    });
    let orcaProcess: OrcaProcess | undefined;
    let loadedKey = "";
    try {
      orcaProcess = new OrcaProcess(app, env);
      const readyMs = await orcaProcess.awaitReady(orca);
      this.#step("launch", `ready after ${Math.round(readyMs / 1000)} s`);
      this.#validate(orca);
      loadedKey = this.#load(orca);
      this.#openWithThemes(orca);
      this.#checkLogs(orca, loadedKey, results);
      return { version, pluginKey: loadedKey, steps: this.#steps };
    } catch (error) {
      writeFileSync(join(results, "plugin.log"), orca.pluginLogs(String(loadedKey)));
      throw error;
    } finally {
      if (orcaProcess) await orcaProcess.stop();
      this.#step("close");
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  }

  #step(name: string, detail = ""): void {
    this.#steps.push(name);
    this.#log(detail ? `${name}: ${detail}` : name);
  }

  #validate(orca: OrcaCli): void {
    const { plugin } = this.#options;
    orca.run(["plugin", "validate", plugin]);
    const check = orca.run(["plugin", "check", plugin]).result as {
      editors?: Array<{ issues?: unknown[]; warnings?: unknown[] }>;
    };
    const findings = (check.editors ?? []).flatMap((editor) => [
      ...(editor.issues ?? []),
      ...(editor.warnings ?? []),
    ]);
    if (findings.length > 0) throw new Error(`orca plugin check: ${JSON.stringify(findings)}`);
    this.#step("validate", "validate and check without findings");
  }

  /** Loads the plugin with the approval Orca asks for; its key. */
  #load(orca: OrcaCli): string {
    const { plugin } = this.#options;
    orca.run(["plugin", "system", "on"]);
    const asked = orca.run(["plugin", "dev", "load", plugin], true);
    const fingerprint = JSON.stringify(asked).match(/"approvalFingerprint":"([^"]+)"/)?.[1];
    const loaded = fingerprint
      ? orca.run(["plugin", "dev", "load", plugin, "--approve", fingerprint])
      : asked;
    const pluginKey = String((loaded.result as { pluginKey?: unknown }).pluginKey);
    this.#step("load", `${pluginKey}${fingerprint ? `, approved ${fingerprint}` : ""}`);
    return pluginKey;
  }

  #openWithThemes(orca: OrcaCli): void {
    const opened = orca.shot("open");
    if (opened.subscribed !== true || opened.settled !== true) {
      throw new Error(`open: the editor did not take its document (${JSON.stringify(opened)})`);
    }
    this.#step("open", `${opened.width} × ${opened.height}`);
    for (const theme of ["dark", "light"]) orca.shot(`theme-${theme}`, ["--theme", theme]);
    this.#step("themes", "dark and light without errors");
  }

  #checkLogs(orca: OrcaCli, pluginKey: string, results: string): void {
    const logs = orca.pluginLogs(pluginKey);
    writeFileSync(join(results, "plugin.log"), logs);
    const unexpected = logs.split("\n").filter((line) => /blocked|error/i.test(line));
    if (unexpected.length > 0) throw new Error(`logs:\n${unexpected.join("\n")}`);
    this.#step("logs", "no blocked request and no error");
  }
}

/**
 * Runs a modeler's Orca plugin in a real Orca, on Linux under an X server (`xvfb-run -a`), with an
 * isolated profile: launch, `validate` and `check`, load with the approval Orca asks for, open the
 * document in the editor, both themes, and no blocked request or error in the plugin's logs. Never
 * brings a window up on macOS: run it in a container (`modeler-shell-orca-docker`).
 */
export async function runOrcaSmoke(options: OrcaSmokeOptions): Promise<OrcaSmokeResult> {
  return new OrcaSmoke(options).run();
}
