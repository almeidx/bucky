/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ConnectionMetadata, RendererSnapshot } from "../../../../shared/types.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { dismissWarning } from "../../state/transferActivityStore.js";
import { connectionId, makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { useStatusWarnings } from "./StatusWarningStack.js";

const updatedAt = "2026-06-21T00:00:00.000Z";
const tlsWarning = {
	key: `connection:${connectionId}:tls:${updatedAt}`,
	kind: "tls",
	message: "TLS verification is disabled for this connection.",
};
const httpWarning = {
	key: `connection:${connectionId}:http:${updatedAt}`,
	kind: "http",
	message: "This endpoint sends credentials over unencrypted HTTP.",
};

/** Shows a workspace whose active connection is the fixture connection with `patch` applied. */
function showConnection(
	patch: Partial<ConnectionMetadata>,
	warnings: RendererSnapshot["capabilities"]["warnings"] = [],
): void {
	const snapshot = makeSnapshot(makeState());
	setRendererSnapshot({
		...snapshot,
		capabilities: { ...snapshot.capabilities, warnings },
		config: {
			...snapshot.config,
			connections: snapshot.config.connections.map((connection) => ({
				...connection,
				acceptedHttpWarning: false,
				updatedAt,
				...patch,
			})),
		},
	});
}

describe("status warnings", () => {
	it("keeps runtime capability warnings while filtering setup-only messages", () => {
		showConnection({}, [
			{ kind: "runtime", message: "Desktop integration fallback active." },
			{ kind: "import-source", message: "AWS CLI import files are unreadable or absent." },
			{ kind: "secret-storage", message: "Secure credential storage is unavailable." },
		]);

		expect(renderHook(useStatusWarnings).result.current).toEqual([
			{
				key: "capability:Desktop integration fallback active.",
				kind: "runtime",
				message: "Desktop integration fallback active.",
			},
		]);
	});

	it("warns about disabled TLS verification and credentials over HTTP for the active connection", () => {
		showConnection({ endpoint: "http://127.0.0.1:9000", secretStorage: "plaintext", skipTlsVerify: true });

		expect(renderHook(useStatusWarnings).result.current).toEqual([tlsWarning, httpWarning]);
	});

	it.each<[string, Partial<ConnectionMetadata>]>([
		["the HTTP risk was accepted", { acceptedHttpWarning: true, secretStorage: "plaintext" }],
		["no credential material is stored", { maskedAccessKeyId: "", secretStorage: "keyring" }],
	])("omits the HTTP warning once %s", (_name, patch) => {
		showConnection({ endpoint: "http://127.0.0.1:9000", ...patch });

		expect(renderHook(useStatusWarnings).result.current).toEqual([]);
	});

	it("hides dismissed warnings until the connection is revised", () => {
		showConnection({ skipTlsVerify: true }, [{ kind: "runtime", message: "Desktop integration fallback active." }]);
		const warnings = renderHook(useStatusWarnings);

		act(() => {
			dismissWarning("capability:Desktop integration fallback active.");
			dismissWarning(tlsWarning.key);
		});

		expect(warnings.result.current).toEqual([]);

		act(() => showConnection({ skipTlsVerify: true, updatedAt: "2026-06-22T00:00:00.000Z" }));

		expect(warnings.result.current).toEqual([
			{ ...tlsWarning, key: `connection:${connectionId}:tls:2026-06-22T00:00:00.000Z` },
		]);
	});
});
