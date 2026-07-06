import { chmod, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { AppPaths } from "../app/paths.js";

describe("store file-mode repair failures", () => {
  it("keeps loading config when existing-file mode repair fails", async () => {
    const { root, paths } = await tempPaths("bucky-config-repair-");
    try {
      await writeFile(
        paths.configFile,
        `
schemaVersion = 1
rowSoftCeiling = 9000
`,
      );
      await chmod(paths.configFile, 0o644);
      const chmodMock = await mockFailingChmod();
      const { ConfigStore } = await import("../config/configStore.js");

      const loaded = await new ConfigStore(paths).load();

      expect(loaded.rowSoftCeiling).toBe(9000);
      expect(chmodMock).toHaveBeenCalledWith(paths.configFile, 0o600);
      expect((await stat(paths.configFile)).mode & 0o777).toBe(0o644);
    } finally {
      restoreFsMock();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps loading state when existing-file mode repair fails", async () => {
    const { root, paths } = await tempPaths("bucky-state-repair-");
    try {
      await writeFile(
        paths.stateFile,
        JSON.stringify({
          activeTabId: "tab_permissive",
          tabs: [{ id: "tab_permissive", bucket: "bucket", prefix: "logs/", loaded: true }],
        }),
      );
      await chmod(paths.stateFile, 0o644);
      const chmodMock = await mockFailingChmod();
      const { StateStore } = await import("./stateStore.js");

      const loaded = await new StateStore(paths).load();

      expect(loaded.activeTabId).toBe("tab_permissive");
      expect(loaded.tabs[0]?.loaded).toBe(false);
      expect(chmodMock).toHaveBeenCalledWith(paths.stateFile, 0o600);
      expect((await stat(paths.stateFile)).mode & 0o777).toBe(0o644);
    } finally {
      restoreFsMock();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps future partial registries when existing-file mode repair fails", async () => {
    const { root, paths } = await tempPaths("bucky-partials-repair-");
    try {
      const futurePart = join(root, "future.part");
      const futureRegistry = JSON.stringify(
        {
          schemaVersion: 2,
          partPaths: [futurePart],
        },
        null,
        2,
      );
      await writeFile(futurePart, "partial");
      await writeFile(paths.partialRegistryFile, futureRegistry);
      await chmod(paths.partialRegistryFile, 0o644);
      const chmodMock = await mockFailingChmod();
      const { PartialFileRegistry } = await import("./partialRegistry.js");

      expect(await new PartialFileRegistry(paths).sweep()).toBe(0);

      expect(chmodMock).toHaveBeenCalledWith(paths.partialRegistryFile, 0o600);
      expect(await readFile(paths.partialRegistryFile, "utf8")).toBe(futureRegistry);
      expect((await stat(paths.partialRegistryFile)).mode & 0o777).toBe(0o644);
      await expect(stat(futurePart)).resolves.toBeDefined();
    } finally {
      restoreFsMock();
      await rm(root, { recursive: true, force: true });
    }
  });
});

async function mockFailingChmod() {
  vi.resetModules();
  const chmodMock = vi.fn<() => Promise<void>>(async () => {
    throw new Error("chmod denied");
  });
  vi.doMock("node:fs/promises", async (importOriginal) => {
    const actual = await importOriginal<typeof import("node:fs/promises")>();
    return {
      ...actual,
      chmod: chmodMock,
    };
  });
  return chmodMock;
}

function restoreFsMock(): void {
  vi.doUnmock("node:fs/promises");
  vi.resetModules();
}

async function tempPaths(prefix: string): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), prefix));
  return {
    root,
    paths: {
      configDir: root,
      stateDir: root,
      logDir: root,
      tempDir: root,
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    },
  };
}
