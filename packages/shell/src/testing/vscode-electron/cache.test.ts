import { mkdtempSync, rmSync } from "node:fs";
import { chmod, mkdir, readdir, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { download, type ProgressReport, ProgressReportStage } from "@vscode/test-electron";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  fakeTestElectron,
  readInstall,
  writeInstall,
} from "../../../test/support/test-electron.js";
import {
  ABANDONED_DOWNLOAD_MS,
  ABANDONED_REPLACE_MS,
  PRIVATE_DOWNLOAD_PREFIX,
  REPLACING_PREFIX,
  SharedCache,
} from "./cache.js";
import type * as FsPromises from "node:fs/promises";

const directory = mkdtempSync(join(tmpdir(), "modeler-shell-cache-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

// root writes through any mode bits
const isRoot = process.getuid?.() === 0;

let cacheCount = 0;
async function emptyCache(): Promise<string> {
  const cachePath = join(directory, `cache-${cacheCount++}`);
  await mkdir(cachePath);
  return cachePath;
}

async function identity(path: string): Promise<string> {
  const stats = await stat(path, { bigint: true });
  return `${stats.dev}:${stats.ino}`;
}

describe("resolveInSharedCache", () => {
  it("moves a new install into the shared cache and leaves no private folder", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();

    const executable = await SharedCache.resolveInSharedCache({
      cachePath,
      download: (path) => fake.download({ cachePath: path }),
    });

    expect(executable).toBe(join(cachePath, fake.folderName, "code"));
    expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
      code: "A",
      app: "A",
      complete: true,
    });
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
  });

  it("resolves a cached version through its link: nothing unpacked, the install untouched", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    const install = join(cachePath, fake.folderName);
    await writeInstall(install, "earlier run");
    await writeInstall(join(cachePath, "vscode-linux-x64-1.95.0"), "older version");
    const before = await identity(install);

    const executable = await SharedCache.resolveInSharedCache({
      cachePath,
      download: (path) => fake.download({ cachePath: path }),
    });

    expect(executable).toBe(join(install, "code"));
    expect(fake.unpacked).toEqual([]);
    expect(await identity(install)).toBe(before);
    expect(await readInstall(install)).toEqual({
      code: "earlier run",
      app: "earlier run",
      complete: true,
    });
    expect((await readdir(cachePath)).sort()).toEqual(["vscode-linux-x64-1.95.0", fake.folderName]);
  });

  it("keeps the install another run moved in first, which that run may have started, and drops its own", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron({ pauseUnpacking: true });
    const lines: string[] = [];
    const resolveOnce = () =>
      SharedCache.resolveInSharedCache({
        cachePath,
        download: (path) => fake.download({ cachePath: path }),
        log: (line) => lines.push(line),
      });

    const first = resolveOnce();
    await fake.paused(0);
    const second = resolveOnce();
    await fake.paused(1);
    fake.resume(1);
    const secondExecutable = await second;
    const startedBySecond = await identity(join(cachePath, fake.folderName));
    fake.resume(0);
    const firstExecutable = await first;

    expect(firstExecutable).toBe(secondExecutable);
    expect(await identity(join(cachePath, fake.folderName))).toBe(startedBySecond);
    expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
      code: "B",
      app: "B",
      complete: true,
    });
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
    expect(lines).toEqual([
      `another run installed ${join(cachePath, fake.folderName)} first, this run uses that one`,
    ]);
  });

  it("replaces the install @vscode/test-electron rejected, here one an older driver left unfinished", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    await writeInstall(join(cachePath, fake.folderName), "cut short", false);
    const lines: string[] = [];

    const executable = await SharedCache.resolveInSharedCache({
      cachePath,
      download: (path) => fake.download({ cachePath: path }),
      log: (line) => lines.push(line),
    });

    expect(executable).toBe(join(cachePath, fake.folderName, "code"));
    expect(fake.unpacked).toEqual(["A"]);
    expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
      code: "A",
      app: "A",
      complete: true,
    });
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
    expect(lines).toEqual([
      `replaced ${join(cachePath, fake.folderName)}, which @vscode/test-electron did not accept`,
    ]);
  });

  it("waits while another run moves out the rejected install, then replaces what is still there", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    await writeInstall(join(cachePath, fake.folderName), "cut short", false);
    const lock = join(cachePath, `${REPLACING_PREFIX}${fake.folderName}`);
    await mkdir(lock);
    let downloaded!: () => void;
    const isDownloaded = new Promise<void>((done) => (downloaded = done));
    let finished = false;

    const resolving = SharedCache.resolveInSharedCache({
      cachePath,
      download: async (path) => {
        const executable = await fake.download({ cachePath: path });
        downloaded();
        return executable;
      },
    }).finally(() => (finished = true));
    await isDownloaded;
    await delay(300);
    expect(finished).toBe(false);
    await rm(lock, { recursive: true });

    expect(await resolving).toBe(join(cachePath, fake.folderName, "code"));
    expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
      code: "A",
      app: "A",
      complete: true,
    });
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
  });

  it("takes over the lock of a run killed while it moved out a rejected install", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    await writeInstall(join(cachePath, fake.folderName), "cut short", false);
    const lock = join(cachePath, `${REPLACING_PREFIX}${fake.folderName}`);
    await mkdir(lock);
    const longAgo = new Date(Date.now() - ABANDONED_REPLACE_MS - 60_000);
    await utimes(lock, longAgo, longAgo);

    const executable = await SharedCache.resolveInSharedCache({
      cachePath,
      download: (path) => fake.download({ cachePath: path }),
    });

    expect(executable).toBe(join(cachePath, fake.folderName, "code"));
    expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
      code: "A",
      app: "A",
      complete: true,
    });
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
  });

  it("leaves the shared cache as it was when the download fails", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron({ failUnpacking: true });
    await writeInstall(join(cachePath, "vscode-linux-x64-1.95.0"), "older version");

    await expect(
      SharedCache.resolveInSharedCache({
        cachePath,
        download: (path) => fake.download({ cachePath: path }),
      }),
    ).rejects.toThrow("Failed to download and unzip VS Code 1.96.0");

    expect(await readdir(cachePath)).toEqual(["vscode-linux-x64-1.95.0"]);
    expect(await readInstall(join(cachePath, "vscode-linux-x64-1.95.0"))).toEqual({
      code: "older version",
      app: "older version",
      complete: true,
    });
  });

  it("removes the private folder of a run killed more than a day ago, not the one of a run in progress", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    const killed = join(cachePath, `${PRIVATE_DOWNLOAD_PREFIX}killed`);
    const inProgress = join(cachePath, `${PRIVATE_DOWNLOAD_PREFIX}in-progress`);
    await writeInstall(join(killed, fake.folderName), "killed", false);
    await writeInstall(join(inProgress, fake.folderName), "in progress", false);
    const longAgo = new Date(Date.now() - ABANDONED_DOWNLOAD_MS - 60_000);
    await utimes(killed, longAgo, longAgo);

    await SharedCache.resolveInSharedCache({
      cachePath,
      download: (path) => fake.download({ cachePath: path }),
    });

    expect((await readdir(cachePath)).sort()).toEqual([
      `${PRIVATE_DOWNLOAD_PREFIX}in-progress`,
      fake.folderName,
    ]);
  });

  it.skipIf(isRoot)("reads a cache it cannot write to as it is", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    await writeInstall(join(cachePath, fake.folderName), "earlier run");
    const cachePaths: string[] = [];
    await chmod(cachePath, 0o555);
    try {
      const executable = await SharedCache.resolveInSharedCache({
        cachePath,
        download: (path) => {
          cachePaths.push(path);
          return fake.download({ cachePath: path });
        },
      });

      expect(executable).toBe(join(cachePath, fake.folderName, "code"));
      expect(cachePaths).toEqual([cachePath]);
      expect(fake.unpacked).toEqual([]);
    } finally {
      await chmod(cachePath, 0o755);
    }
  });

  it.skipIf(isRoot)(
    "retries a move the file system refuses for a moment, as Windows does while a virus scanner holds a file",
    async () => {
      const cachePath = await emptyCache();
      const fake = fakeTestElectron();
      let writableAgain: Promise<void> | undefined;
      try {
        const executable = await SharedCache.resolveInSharedCache({
          cachePath,
          download: async (path) => {
            const unpacked = await fake.download({ cachePath: path });
            await chmod(cachePath, 0o555);
            writableAgain = delay(150).then(() => chmod(cachePath, 0o755));
            return unpacked;
          },
        });

        expect(executable).toBe(join(cachePath, fake.folderName, "code"));
        expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
          code: "A",
          app: "A",
          complete: true,
        });
        expect(await readdir(cachePath)).toEqual([fake.folderName]);
      } finally {
        await writableAgain;
        await chmod(cachePath, 0o755);
      }
    },
  );

  it.skipIf(isRoot)(
    "returns the VS Code when its private folder cannot be removed, which a later run removes",
    async () => {
      const cachePath = await emptyCache();
      const fake = fakeTestElectron();
      let locked = "";
      try {
        const executable = await SharedCache.resolveInSharedCache({
          cachePath,
          download: async (path) => {
            locked = join(path, "locked");
            await mkdir(locked);
            await writeFile(join(locked, "in-use"), "");
            await chmod(locked, 0o555);
            return fake.download({ cachePath: path });
          },
        });

        expect(executable).toBe(join(cachePath, fake.folderName, "code"));
        expect(await readInstall(join(cachePath, fake.folderName))).toEqual({
          code: "A",
          app: "A",
          complete: true,
        });
        expect((await readdir(cachePath)).sort()).toEqual([
          basename(dirname(locked)),
          fake.folderName,
        ]);
      } finally {
        if (locked) await chmod(locked, 0o755);
      }
    },
  );

  it("does not link an entry of the cache it cannot read, here a link to itself, and resolves as without it", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    const unreadable = "vscode-linux-x64-1.95.0";
    await symlink(unreadable, join(cachePath, unreadable));

    const executable = await SharedCache.resolveInSharedCache({
      cachePath,
      download: (path) => fake.download({ cachePath: path }),
    });

    expect(executable).toBe(join(cachePath, fake.folderName, "code"));
    expect(fake.unpacked).toEqual(["A"]);
    expect((await readdir(cachePath)).sort()).toEqual([unreadable, fake.folderName]);
  });

  it("returns an executable outside the private folder as it is and moves nothing", async () => {
    const cachePath = await emptyCache();
    const elsewhere = join(directory, "installed", "code");

    expect(
      await SharedCache.resolveInSharedCache({ cachePath, download: async () => elsewhere }),
    ).toBe(elsewhere);
    expect(await readdir(cachePath)).toEqual([]);
  });
});

describe("resolveInSharedCache with @vscode/test-electron 3.1.0", () => {
  const folderName = "vscode-linux-x64-1.96.0";
  /** Fails a download before it reaches the network. */
  function offlineReporter(stages: string[]) {
    return {
      report(report: ProgressReport) {
        stages.push(report.stage);
        if (report.stage === ProgressReportStage.ResolvingCDNLocation) throw new Error("offline");
      },
      error() {},
    };
  }
  const realDownload = (stages: string[]) => (cachePath: string) =>
    download({
      version: "1.96.0",
      platform: "linux-x64",
      cachePath,
      reporter: offlineReporter(stages),
    });

  it("finds a cached version through the link", async () => {
    const cachePath = await emptyCache();
    await writeInstall(join(cachePath, folderName), "earlier run");
    const stages: string[] = [];

    const executable = await SharedCache.resolveInSharedCache({
      cachePath,
      download: realDownload(stages),
    });

    expect(executable).toBe(join(cachePath, folderName, "code"));
    expect(stages).toEqual([
      ProgressReportStage.ResolvedVersion,
      ProgressReportStage.FoundMatchingInstall,
    ]);
    expect(await readdir(cachePath)).toEqual([folderName]);
  });

  it("deletes the link of an unfinished install, never the install", async () => {
    const cachePath = await emptyCache();
    await writeInstall(join(cachePath, folderName), "cut short", false);
    const stages: string[] = [];

    await expect(
      SharedCache.resolveInSharedCache({ cachePath, download: realDownload(stages) }),
    ).rejects.toThrow("Failed to download and unzip VS Code 1.96.0");

    expect(stages).toContain(ProgressReportStage.ResolvingCDNLocation);
    expect(await readInstall(join(cachePath, folderName))).toEqual({
      code: "cut short",
      app: undefined,
      complete: false,
    });
    expect(await readdir(cachePath)).toEqual([folderName]);
  });
});

describe("resolveInSharedCache on a file system the test controls", () => {
  const fileSystem = {
    heldStat: undefined as
      { path: string; reached: () => void; release: Promise<void> } | undefined,
    watched: undefined as string | undefined,
    movedOutOfWatched: [] as string[],
    symlinkError: undefined as string | undefined,
  };

  /** Holds the next `stat` of `path` once its result is read, until `release`. */
  function holdNextStat(path: string) {
    let reached!: () => void;
    let release!: () => void;
    const isReached = new Promise<void>((done) => (reached = done));
    fileSystem.heldStat = { path, reached, release: new Promise<void>((done) => (release = done)) };
    return { reached: isReached, release };
  }

  // A cache module of its own on the wrapped file system, so the other cases keep the real one.
  let ControlledCache: typeof SharedCache;
  beforeAll(async () => {
    vi.resetModules();
    vi.doMock("node:fs/promises", async (importOriginal) => {
      const fs = await importOriginal<typeof FsPromises>();
      const identityOf = async (path: string) =>
        fs.stat(path, { bigint: true }).then(
          (stats) => `${stats.dev}:${stats.ino}`,
          () => undefined,
        );
      return {
        ...fs,
        stat: async (...args: Parameters<typeof fs.stat>) => {
          const stats = await fs.stat(...args);
          const held = fileSystem.heldStat;
          if (held && args[0] === held.path) {
            fileSystem.heldStat = undefined;
            held.reached();
            await held.release;
          }
          return stats;
        },
        rename: async (from: string, to: string) => {
          if (from === fileSystem.watched) {
            const identity = await identityOf(from);
            if (identity) fileSystem.movedOutOfWatched.push(identity);
          }
          return fs.rename(from, to);
        },
        symlink: async (...args: Parameters<typeof fs.symlink>) => {
          const code = fileSystem.symlinkError;
          if (code) throw Object.assign(new Error(`${code}, symlink`), { code });
          return fs.symlink(...args);
        },
      };
    });
    ({ SharedCache: ControlledCache } = await import("./cache.js"));
  });

  afterAll(() => {
    vi.doUnmock("node:fs/promises");
    vi.resetModules();
  });

  afterEach(() => {
    fileSystem.heldStat = undefined;
    fileSystem.watched = undefined;
    fileSystem.movedOutOfWatched = [];
    fileSystem.symlinkError = undefined;
  });

  it("never moves out the install a run put in place of a rejected one, also for a run that saw the rejected one", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron({ pauseUnpacking: true });
    const shared = join(cachePath, fake.folderName);
    await writeInstall(shared, "cut short", false);
    const rejected = await identity(shared);
    const lines: [string[], string[]] = [[], []];
    const resolveAs = (run: 0 | 1) =>
      ControlledCache.resolveInSharedCache({
        cachePath,
        download: (path) => fake.download({ cachePath: path }),
        log: (line) => lines[run].push(line),
      });

    const first = resolveAs(0);
    await fake.paused(0);
    const second = resolveAs(1);
    await fake.paused(1);
    fileSystem.watched = shared;
    // The first run finds the rejected install in its way and waits right after it looked at it.
    const firstLooked = holdNextStat(shared);
    fake.resume(0);
    await firstLooked.reached;
    fake.resume(1);
    const secondExecutable = await second;
    const startedBySecond = await identity(shared);
    firstLooked.release();
    const firstExecutable = await first;

    expect(fileSystem.movedOutOfWatched).toEqual([rejected]);
    expect(await identity(shared)).toBe(startedBySecond);
    expect(await readInstall(shared)).toEqual({ code: "B", app: "B", complete: true });
    expect(firstExecutable).toBe(secondExecutable);
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
    expect(lines).toEqual([
      [`another run installed ${shared} first, this run uses that one`],
      [`replaced ${shared}, which @vscode/test-electron did not accept`],
    ]);
  });

  it.each(["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS"])(
    "reads a cache on a file system without links (%s) as it is",
    async (code) => {
      const cachePath = await emptyCache();
      const fake = fakeTestElectron();
      await writeInstall(join(cachePath, fake.folderName), "earlier run");
      fileSystem.symlinkError = code;
      const cachePaths: string[] = [];
      const lines: string[] = [];

      const executable = await ControlledCache.resolveInSharedCache({
        cachePath,
        download: (path) => {
          cachePaths.push(path);
          return fake.download({ cachePath: path });
        },
        log: (line) => lines.push(line),
      });

      expect(executable).toBe(join(cachePath, fake.folderName, "code"));
      expect(cachePaths).toEqual([cachePath]);
      expect(fake.unpacked).toEqual([]);
      expect(await readdir(cachePath)).toEqual([fake.folderName]);
      expect(lines).toEqual([
        `${cachePath} cannot hold links (${code}), so this run uses it directly, unprotected from runs at the same time`,
      ]);
    },
  );

  it("fails on any other error of a link", async () => {
    const cachePath = await emptyCache();
    const fake = fakeTestElectron();
    await writeInstall(join(cachePath, fake.folderName), "earlier run");
    fileSystem.symlinkError = "EIO";

    await expect(
      ControlledCache.resolveInSharedCache({
        cachePath,
        download: (path) => fake.download({ cachePath: path }),
      }),
    ).rejects.toThrow("EIO");
    expect(await readdir(cachePath)).toEqual([fake.folderName]);
  });
});
