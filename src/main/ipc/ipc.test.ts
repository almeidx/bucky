import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importersMock, resetIpcTestHarnessMocks, setupIpcHarness } from "./ipcTestHarness.js";

describe("IPC registration", () => {
	const originalPath = process.env.PATH;

	beforeEach(() => {
		process.env.PATH = "";
		resetIpcTestHarnessMocks();
	});

	afterEach(() => {
		process.env.PATH = originalPath;
	});

	it("re-probes capabilities on request instead of answering from the cached status", async () => {
		const harness = await setupIpcHarness();
		const fresh = { ...(await harness.context.capabilities()), keyringAvailable: false };
		vi.mocked(harness.context.refreshCapabilities).mockResolvedValueOnce(fresh);

		await expect(harness.call("capabilities")).resolves.toBe(fresh);
	});

	it("lists only the candidates of an import discovery", async () => {
		const harness = await setupIpcHarness();
		importersMock.discoverImportCandidates.mockResolvedValueOnce({
			awsReadable: true,
			rcloneReadable: false,
			candidates: [{ id: "import-1", source: "aws", profileName: "default", displayName: "AWS" }],
		});

		await expect(harness.call("import:candidates")).resolves.toEqual([
			{ id: "import-1", source: "aws", profileName: "default", displayName: "AWS" },
		]);
	});
});
