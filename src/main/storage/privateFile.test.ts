import { chmod, rm, stat, writeFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { tempAppPaths } from "./tempAppPathsTestHarness.js";

describe("store file-mode repair failures", () => {
	it("keeps loading config when existing-file mode repair fails", async () => {
		const { root, paths } = await tempAppPaths("bucky-config-repair-");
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

			const loaded = await new ConfigStore(paths, { warn: () => undefined }).load();

			expect(loaded.rowSoftCeiling).toBe(9000);
			expect(chmodMock).toHaveBeenCalledWith(paths.configFile, 0o600);
			expect((await stat(paths.configFile)).mode & 0o777).toBe(0o644);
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
