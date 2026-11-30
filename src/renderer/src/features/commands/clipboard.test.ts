/* @vitest-environment happy-dom */
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionMetadata, HeadObjectDetails, ObjectRow } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { setInspector } from "../../state/objectDetailsStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnectionSnapshot } from "../../test/connectionSnapshotTestFixtures.js";
import {
	browserConnection,
	browserObjectPage,
	browserTab,
	browserViewObjectRows,
} from "../listing/panel/browserViewModelTestHelpers.js";
import {
	copyBucketName,
	copyInspectorField,
	copyInspectorRawKey,
	copyInspectorS3Uri,
	copySelection,
	copyText,
} from "./clipboard.js";

const STALE_STATUS = "Copy context changed. Repeat the copy action to continue.";

function objectRow(key: string): ObjectRow {
	return {
		displayName: key.split("/").at(-1) ?? key,
		id: `object:${key}`,
		key,
		type: "object",
	};
}

function objectPage(): ObjectPageState {
	return {
		fullyLoaded: false,
		isTruncated: false,
		loading: false,
		rows: [],
		status: "Ready.",
	};
}

function source(patch: Partial<DialogSource> = {}): DialogSource {
	const tab = browserTab();
	return {
		bucket: "example-backups",
		connectionId: tab.connectionId!,
		prefix: "docs/",
		tabId: tab.id,
		...patch,
	};
}

/** Makes `tab` the active tab of `connection` and returns the object page the copy starts from. */
function showTab(tab: Partial<BrowseTabState> = {}, connection: Partial<ConnectionMetadata> = {}): ObjectPageState {
	setRendererSnapshot(makeConnectionSnapshot(browserConnection(connection), browserTab({ prefix: "docs/", ...tab })));
	const page = objectPage();
	setObjectPage(page);
	return page;
}

function showSelection(tab: Partial<BrowseTabState> = {}, connection: Partial<ConnectionMetadata> = {}): ObjectRow[] {
	const rows = browserViewObjectRows();
	setRendererSnapshot(makeConnectionSnapshot(browserConnection(connection), browserTab(tab)));
	setObjectPage(browserObjectPage(rows));
	return rows;
}

beforeEach(() => {
	vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
	vi.spyOn(toast, "success").mockImplementation(() => "toast-id");
	return () => {
		vi.restoreAllMocks();
	};
});

describe("copyText", () => {
	it("writes clipboard text without mutating object-page status", async () => {
		const page = showTab();

		await copyText("Copy selected keys", "docs/report.txt", source());

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("docs/report.txt");
		expect(getObjectPage()).toBe(page);
		expect(toast.success).toHaveBeenCalledWith("Selected keys copied");
	});

	it("does not confirm a copy whose source tab changed before the write finished", async () => {
		const page = showTab({ bucket: "logs" });

		await copyText("Copy selected keys", "docs/report.txt", source());

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("docs/report.txt");
		expect(getObjectPage()).toBe(page);
		expect(toast.success).not.toHaveBeenCalled();
	});

	it("marks copy requests stale when the source tab changed before write failure", async () => {
		showTab({ bucket: "logs" });
		vi.mocked(navigator.clipboard.writeText).mockRejectedValue(new Error("Denied"));

		await copyText("Copy selected keys", "docs/report.txt", source());

		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: STALE_STATUS,
		});
	});

	it("surfaces write failures while the copy source is still current", async () => {
		const toastError = vi.spyOn(toast, "error").mockImplementation(() => "toast-id");
		showTab();
		vi.mocked(navigator.clipboard.writeText).mockRejectedValue(new Error("Denied"));

		await copyText("Copy selected keys", "docs/report.txt", source());

		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Copy selected keys failed: Denied",
		});
		expect(toastError).not.toHaveBeenCalled();
	});
});

describe("copySelection", () => {
	it.each([
		["key" as const, "2 selected keys copied", "logs/a.txt\nlogs/b.txt"],
		["uri" as const, "2 selected S3 URIs copied", "s3://example-backups/logs/a.txt\ns3://example-backups/logs/b.txt"],
	])("builds the %s selection label and text", async (kind, confirmation, text) => {
		showTab({ prefix: "logs/" });

		await copySelection(kind, [objectRow("logs/a.txt"), objectRow("logs/b.txt")], source({ prefix: "logs/" }));

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith(text);
		expect(toast.success).toHaveBeenCalledWith(confirmation);
	});

	it("copies default selected rows from renderer and object-page stores", async () => {
		showSelection({ selectedRowIds: ["object:alpha.txt"] });

		await copySelection("uri");

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("s3://example-backups/alpha.txt");
	});

	it("copies an unsigned URL using the selected file and connection endpoint", async () => {
		showSelection(
			{ selectedRowIds: ["object:alpha.txt"] },
			{ endpoint: "https://objects.example.test", addressing: "path" },
		);

		await copySelection("public-url");

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
			"https://objects.example.test/example-backups/alpha.txt",
		);
	});

	it("uses explicit context-menu rows and source over store defaults", async () => {
		const rows = showSelection({ selectedRowIds: [] });
		const row = rows[0];
		if (!row) {
			throw new Error("Expected object row fixture.");
		}

		await copySelection("uri", [row], source({ bucket: "logs", prefix: "" }));

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("s3://logs/beta.txt");
	});

	it("does not copy keys when URI context has no bucket", async () => {
		showSelection({ bucket: undefined, selectedRowIds: ["object:beta.txt"] });

		await copySelection("uri");

		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
	});
});

describe("inspector and bucket copies", () => {
	it("copies inspector identity fields from the object-details store", async () => {
		const details: HeadObjectDetails = {
			bucket: "example-backups",
			escapedKey: "docs/report.txt",
			key: "docs/report.txt",
			metadata: {},
			s3Uri: "s3://example-backups/docs/report.txt",
		};
		showTab();
		setInspector(details);

		await copyInspectorRawKey();
		await copyInspectorS3Uri();

		expect(navigator.clipboard.writeText).toHaveBeenNthCalledWith(1, "docs/report.txt");
		expect(navigator.clipboard.writeText).toHaveBeenNthCalledWith(2, "s3://example-backups/docs/report.txt");
	});

	it("copies nothing from an empty inspector", async () => {
		showTab();

		await copyInspectorRawKey();
		await copyInspectorS3Uri();

		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
	});

	it("copies inspector field values with their display label", async () => {
		showTab();

		await copyInspectorField("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"');
		expect(toast.success).toHaveBeenCalledWith("ETag copied");
	});

	it("copies the active tab's bucket name", async () => {
		showTab();

		await copyBucketName();

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("example-backups");
	});
});

describe("public object URLs", () => {
	const connection = {
		endpoint: "https://objects.example.test/base/",
		region: "eu-west-1",
		addressing: "path" as const,
		bucketRegions: {},
	};

	async function copyPublicUrl(patch: Partial<ConnectionMetadata>, key: string): Promise<void> {
		showTab({ bucket: "photos", prefix: "" }, { ...connection, ...patch });
		await copySelection("public-url", [objectRow(key)], source({ bucket: "photos", prefix: "" }));
	}

	it("encodes object keys without losing prefix separators or literal percent signs", async () => {
		await copyPublicUrl({}, "a folder/猫 #?%+.png");

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
			"https://objects.example.test/base/photos/a%20folder/%E7%8C%AB%20%23%3F%25%2B.png",
		);
	});

	it("supports virtual hosting, ports and endpoint paths", async () => {
		await copyPublicUrl({ endpoint: "https://objects.example.test:9443/base/", addressing: "virtual" }, "a//b.txt");

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
			"https://photos.objects.example.test:9443/base/a//b.txt",
		);
	});

	it("uses the bucket region for the default AWS endpoint", async () => {
		await copyPublicUrl(
			{ endpoint: "https://s3.amazonaws.com", addressing: "virtual", bucketRegions: { photos: "eu-west-2" } },
			"a.txt",
		);

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("https://photos.s3.eu-west-2.amazonaws.com/a.txt");
	});

	it("does not copy endpoint credentials, queries or fragments", async () => {
		await copyPublicUrl({ endpoint: "https://user:secret@example.test/?token=secret#hash" }, "a.txt");

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith("https://example.test/photos/a.txt");
	});

	it("rejects non-web endpoints", async () => {
		await copyPublicUrl({ endpoint: "file:///tmp/" }, "a.txt");

		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Copy public URL failed: Public URLs require an HTTP or HTTPS endpoint.",
		});
	});
});
