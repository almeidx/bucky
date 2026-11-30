import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PRESIGN_SECONDS } from "../../shared/constants.js";
import type { ConnectionId, PresignRequest } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter presign", () => {
	beforeEach(() => {
		resetS3AdapterTestHarnessMocks();
	});

	it("presigns with expiry clamping", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
		const adapter = await createAdapter({
			sessionExpiresAt: "2026-06-13T12:01:00.000Z",
			sessionToken: "token",
		});
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");
		try {
			const result = await adapter.presign({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "manifest.json",
				expiresInSeconds: 10_000,
				filename: 'résumé"\nreport.json',
			});

			expect(result.url).toBe("https://signed.example.test");
			expect(result.expiresInSeconds).toBe(60);
			expect(result.warnings.length).toBeGreaterThan(0);
			expect(awsMock.signedUrl.mock.calls[0]?.[1]?.input).toEqual(
				expect.objectContaining({
					ResponseContentDisposition:
						'attachment; filename="r_sum_\\"_report.json"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9%22_report.json',
				}),
			);
		} finally {
			vi.useRealTimers();
		}
	});

	it("warns for temporary presign credentials without a parseable expiration", async () => {
		const adapter = await createAdapter({
			sessionToken: "token",
			sessionExpiresAt: "not-a-date",
		});
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

		const result = await adapter.presign({
			connectionId: "conn" as ConnectionId,
			bucket: "bucket",
			key: "manifest.json",
			expiresInSeconds: 600,
		});

		expect(result.expiresInSeconds).toBe(600);
		expect(result.warnings).toContain(
			"This connection uses temporary credentials; the URL expires when the session token expires.",
		);
		expect(result.warnings).toContain("Session expiration could not be parsed; expiry was not session-clamped.");
	});

	it("normalizes malformed presign inputs before signing", async () => {
		const adapter = await createAdapter();
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

		const result = await adapter.presign({
			connectionId: " conn " as ConnectionId,
			bucket: " bucket ",
			key: " manifest.json ",
			expiresInSeconds: Number.NaN,
			filename: { unsafe: true } as unknown as string,
		});

		expect(result.expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
		expect(awsMock.signedUrl.mock.calls[0]?.[1]?.input).toEqual(
			expect.objectContaining({
				Bucket: "bucket",
				Key: " manifest.json ",
				ResponseContentDisposition: undefined,
			}),
		);
		expect(awsMock.signedUrl.mock.calls[0]?.[2]).toEqual({
			expiresIn: DEFAULT_PRESIGN_SECONDS,
		});
	});

	it("defaults non-number presign expiries before signing", async () => {
		const adapter = await createAdapter();
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

		const result = await adapter.presign({
			connectionId: "conn" as ConnectionId,
			bucket: "bucket",
			key: "manifest.json",
			expiresInSeconds: "900" as unknown as number,
		});

		expect(result.expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
		expect(awsMock.signedUrl.mock.calls[0]?.[2]).toEqual({
			expiresIn: DEFAULT_PRESIGN_SECONDS,
		});
	});

	it("rejects malformed presign identity before signing", async () => {
		const adapter = await createAdapter();

		await expect(adapter.presign(null as unknown as PresignRequest)).rejects.toThrow(
			"Presign request must be an object.",
		);
		await expect(
			adapter.presign({
				connectionId: " ",
				bucket: "bucket",
				key: "manifest.json",
				expiresInSeconds: 900,
			} as PresignRequest),
		).rejects.toThrow("Connection id must not be empty.");
		await expect(
			adapter.presign({
				connectionId: "conn" as ConnectionId,
				bucket: {},
				key: "manifest.json",
				expiresInSeconds: 900,
			} as unknown as PresignRequest),
		).rejects.toThrow("Bucket must be a string.");
		await expect(
			adapter.presign({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "",
				expiresInSeconds: 900,
			}),
		).rejects.toThrow("Object key must not be empty.");

		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.signedUrl).not.toHaveBeenCalled();
	});

	const request: PresignRequest = {
		connectionId: "conn" as ConnectionId,
		bucket: "bucket",
		key: "key",
		expiresInSeconds: 10_000,
	};

	it("builds safe content-disposition overrides for presigned filenames", async () => {
		const adapter = await createAdapter();
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");
		const dispositionFor = async (filename: string): Promise<string | undefined> => {
			await adapter.presign({ ...request, filename });
			return awsMock.signedUrl.mock.calls.at(-1)?.[1]?.input.ResponseContentDisposition;
		};

		const disposition = await dispositionFor('résumé"\nreport.txt');
		const reserved = await dispositionFor("report!*'().txt");
		const c1Control = await dispositionFor("report\u0085next.txt");
		const pathLike = await dispositionFor("reports/manifest\\latest.json");

		expect(disposition).toBe(
			'attachment; filename="r_sum_\\"_report.txt"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9%22_report.txt',
		);
		expect(reserved).toBe("attachment; filename=\"report!*'().txt\"; filename*=UTF-8''report%21%2A%27%28%29.txt");
		expect(c1Control).toBe("attachment; filename=\"report_next.txt\"; filename*=UTF-8''report_next.txt");
		expect(pathLike).toBe(
			"attachment; filename=\"reports_manifest_latest.json\"; filename*=UTF-8''reports_manifest_latest.json",
		);
		expect(disposition).not.toContain("\n");
		expect(c1Control).not.toContain("\u0085");
		expect(c1Control).not.toContain("%C2%85");
		expect(pathLike).not.toContain("/");
		expect(pathLike).not.toContain("\\");
		expect(pathLike).not.toContain("%2F");
		expect(pathLike).not.toContain("%5C");
		expect(await dispositionFor("   ")).toBeUndefined();
	});

	it("formats presign clamp durations for user-facing warnings", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");
		try {
			const clampWarning = async (remainingSeconds: number) => {
				const adapter = await createAdapter({
					sessionToken: "token",
					sessionExpiresAt: new Date(Date.now() + remainingSeconds * 1000).toISOString(),
				});
				return (await adapter.presign({ ...request, expiresInSeconds: 604_800 })).warnings.at(-1);
			};

			expect(await clampWarning(59)).toBe("Expiry was clamped to 59s.");
			expect(await clampWarning(90)).toBe("Expiry was clamped to 2m.");
			expect(await clampWarning(7200)).toBe("Expiry was clamped to 2h.");
			expect(await clampWarning(172_800)).toBe("Expiry was clamped to 2d.");
		} finally {
			vi.useRealTimers();
		}
	});

	it("floors and bounds finite presign expiries", async () => {
		const adapter = await createAdapter();
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

		expect((await adapter.presign({ ...request, expiresInSeconds: 0 })).expiresInSeconds).toBe(1);
		expect((await adapter.presign({ ...request, expiresInSeconds: 90.8 })).expiresInSeconds).toBe(90);
	});

	it("warns for temporary presign credentials even when expiration is unknown", async () => {
		const adapter = await createAdapter({ sessionToken: "token" });
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

		const result = await adapter.presign(request);

		expect(result.expiresInSeconds).toBe(10_000);
		expect(result.warnings).toContain(
			"This connection uses temporary credentials; the URL expires when the session token expires.",
		);
	});

	it("warns when temporary presign credentials are already expired", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-06-13T12:00:00.000Z"));
		awsMock.signedUrl.mockResolvedValue("https://signed.example.test");
		try {
			const adapter = await createAdapter({ sessionToken: "token", sessionExpiresAt: "2026-06-13T11:59:30.000Z" });

			const result = await adapter.presign({ ...request, expiresInSeconds: 900 });

			expect(result.expiresInSeconds).toBe(1);
			expect(result.warnings).toContain(
				"Session expiration is already past; refresh credentials before sharing this URL.",
			);
			expect(result.warnings).toContain("Expiry was clamped to 1s.");
		} finally {
			vi.useRealTimers();
		}
	});
});
