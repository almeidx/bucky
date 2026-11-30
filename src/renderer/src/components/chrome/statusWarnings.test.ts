import { describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import {
	buildStatusWarningModel,
	isImportCapabilityWarning,
	isSecretStorageCapabilityWarning,
	isSetupOnlyCapabilityWarning,
} from "./StatusWarningStack.js";

const connectionId = "connection-1" as ConnectionId;

describe("status warnings", () => {
	it("keeps runtime capability warnings while filtering setup-only messages", () => {
		expect(
			buildStatusWarningModel({
				capabilityWarnings: [
					"Desktop integration fallback active.",
					"AWS CLI import files are unreadable or absent.",
					"Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
					"rclone import file is unreadable or absent.",
				],
				dismissedWarningKeys: new Set(),
			}),
		).toEqual([
			{
				key: "capability:Desktop integration fallback active.",
				kind: "runtime",
				message: "Desktop integration fallback active.",
			},
		]);
	});

	it("builds TLS and HTTP credential warnings for the active connection", () => {
		expect(
			buildStatusWarningModel({
				activeConnection: connection({
					acceptedHttpWarning: false,
					endpoint: "http://127.0.0.1:9000",
					secretStorage: "plaintext",
					skipTlsVerify: true,
				}),
				capabilityWarnings: [],
				dismissedWarningKeys: new Set(),
			}),
		).toEqual([
			{
				key: "connection:connection-1:tls:2026-06-21T00:00:00.000Z",
				kind: "tls",
				message: "TLS verification is disabled for this connection.",
			},
			{
				key: "connection:connection-1:http:2026-06-21T00:00:00.000Z",
				kind: "http",
				message: "This endpoint sends credentials over unencrypted HTTP.",
			},
		]);
	});

	it("omits HTTP warnings once accepted or when no stored credential material exists", () => {
		expect(
			buildStatusWarningModel({
				activeConnection: connection({
					acceptedHttpWarning: true,
					endpoint: "http://127.0.0.1:9000",
					secretStorage: "plaintext",
				}),
				capabilityWarnings: [],
				dismissedWarningKeys: new Set(),
			}),
		).toEqual([]);
		expect(
			buildStatusWarningModel({
				activeConnection: connection({
					acceptedHttpWarning: false,
					endpoint: "http://127.0.0.1:9000",
					maskedAccessKeyId: "",
					secretStorage: "keyring",
				}),
				capabilityWarnings: [],
				dismissedWarningKeys: new Set(),
			}),
		).toEqual([]);
	});

	it("filters dismissed warnings by stable warning key", () => {
		expect(
			buildStatusWarningModel({
				activeConnection: connection({ skipTlsVerify: true }),
				capabilityWarnings: ["Desktop integration fallback active."],
				dismissedWarningKeys: new Set([
					"capability:Desktop integration fallback active.",
					"connection:connection-1:tls:2026-06-21T00:00:00.000Z",
				]),
			}),
		).toEqual([]);
	});

	it("shows a newly revised connection risk after an older revision was dismissed", () => {
		expect(
			buildStatusWarningModel({
				activeConnection: connection({
					skipTlsVerify: true,
					updatedAt: "2026-06-22T00:00:00.000Z",
				}),
				capabilityWarnings: [],
				dismissedWarningKeys: new Set(["connection:connection-1:tls:2026-06-21T00:00:00.000Z"]),
			}),
		).toEqual([
			{
				key: "connection:connection-1:tls:2026-06-22T00:00:00.000Z",
				kind: "tls",
				message: "TLS verification is disabled for this connection.",
			},
		]);
	});
});

function connection(patch: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
	return {
		acceptedHttpWarning: false,
		acceptedTlsWarning: false,
		addressing: "virtual",
		bucketRegions: {},
		createdAt: "2026-06-21T00:00:00.000Z",
		displayName: "AWS",
		endpoint: "https://s3.amazonaws.com",
		id: connectionId,
		maskedAccessKeyId: "AKIA...TEST",
		pinnedBuckets: [],
		provider: "aws-s3",
		region: "us-east-1",
		secretStorage: "keyring",
		skipTlsVerify: false,
		status: "verified",
		updatedAt: "2026-06-21T00:00:00.000Z",
		...patch,
	};
}

describe("setup-only capability warnings", () => {
	it("identifies import setup warnings from supported source labels", () => {
		expect(isImportCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(true);
		expect(isImportCapabilityWarning("rclone import source file unavailable.")).toBe(true);
		expect(isImportCapabilityWarning("Desktop integration fallback active.")).toBe(false);
	});

	it("identifies secret-storage setup warnings", () => {
		expect(isSecretStorageCapabilityWarning("Secure credential storage is unavailable.")).toBe(true);
		expect(isSecretStorageCapabilityWarning("Using disclosed plaintext fallback for secrets.")).toBe(true);
		expect(isSecretStorageCapabilityWarning("AWS CLI import files are unreadable.")).toBe(false);
	});

	it("groups setup-only capability warnings", () => {
		expect(isSetupOnlyCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(true);
		expect(isSetupOnlyCapabilityWarning("Secure credential storage is unavailable.")).toBe(true);
		expect(isSetupOnlyCapabilityWarning("Desktop integration fallback active.")).toBe(false);
	});
});
