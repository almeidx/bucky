import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { markE2eRendererReady } from "./e2eReady.js";

describe("E2E renderer readiness marker", () => {
  it("stays inactive outside the explicit test mock environment", async () => {
    const app = { quit: vi.fn<() => void>() };
    const window = { webContents: { getTitle: vi.fn<() => string>(() => "Bucky") } };

    await expect(
      markE2eRendererReady({
        app,
        env: { BUCKY_E2E_READY_FILE: "/tmp/ready.json", NODE_ENV: "test" },
        window,
      }),
    ).resolves.toBe(false);

    expect(window.webContents.getTitle).not.toHaveBeenCalled();
    expect(app.quit).not.toHaveBeenCalled();
  });

  it("writes a renderer-ready marker and can quit after readiness", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-e2e-ready-"));
    const readyFile = join(root, "ready.json");
    const app = { quit: vi.fn<() => void>() };
    const window = { webContents: { getTitle: vi.fn<() => string>(() => "Bucky") } };

    try {
      await expect(
        markE2eRendererReady({
          app,
          env: {
            BUCKY_E2E_MOCK: "1",
            BUCKY_E2E_QUIT_AFTER_READY: "1",
            BUCKY_E2E_READY_FILE: readyFile,
            NODE_ENV: "test",
          },
          now: () => new Date("2026-06-13T12:00:00.000Z"),
          window,
        }),
      ).resolves.toBe(true);

      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });

      await expect(readFile(readyFile, "utf8")).resolves.toBe(
        '{\n  "readyAt": "2026-06-13T12:00:00.000Z",\n  "title": "Bucky"\n}\n',
      );
      expect((await stat(readyFile)).mode & 0o777).toBe(0o600);
      expect(app.quit).toHaveBeenCalledOnce();
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
