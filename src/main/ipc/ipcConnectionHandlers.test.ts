/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../shared/constants.js";
import type {
  AppState,
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
} from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import {
  assertAcceptedTlsWarningForCreate,
  assertAcceptedTlsWarningForUpdate,
  requiresTlsCredentialWarning,
} from "./ipcConnectionHttpWarnings.js";
import { makeConnection, makeIpcConnectionInputHarness } from "./ipcConnectionInputsTestHarness.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

const HTTP_ENDPOINT = "http://127.0.0.1:9000";

const validCreateInput = {
  displayName: "Object storage",
  provider: "custom",
  endpoint: "https://objects.example.test",
  region: "us-east-1",
  addressing: "path",
  skipTlsVerify: false,
  acceptedHttpWarning: false,
  pinnedBuckets: [],
  secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
};

const rawSecret = {
  accessKeyId: " AKIA ",
  secretAccessKey: " secret ",
  sessionToken: " token ",
  sessionExpiresAt: " 2026-06-08T12:00:00+00:00 ",
};
const normalizedSecret = {
  accessKeyId: "AKIA",
  secretAccessKey: "secret",
  sessionToken: "token",
  sessionExpiresAt: "2026-06-08T12:00:00.000Z",
};
const blankExpirySecret = {
  accessKeyId: " AKIA_BLANK ",
  secretAccessKey: " blank-secret ",
  sessionToken: " blank-token ",
  sessionExpiresAt: " ",
};
const normalizedBlankExpirySecret = {
  accessKeyId: "AKIA_BLANK",
  secretAccessKey: "blank-secret",
  sessionToken: "blank-token",
};
const malformedExpirySecret = {
  accessKeyId: " AKIA_BAD_EXPIRY ",
  secretAccessKey: " malformed-secret ",
  sessionToken: " malformed-token ",
  sessionExpiresAt: "not-a-date",
};
const normalizedMalformedExpirySecret = {
  accessKeyId: "AKIA_BAD_EXPIRY",
  secretAccessKey: "malformed-secret",
  sessionToken: "malformed-token",
};

const storedSecretShapes: [string, Partial<ConnectionMetadata>][] = [
  [
    "a keyring connection holding credentials",
    { secretStorage: "keyring", maskedAccessKeyId: "AKIA" },
  ],
  [
    "a plaintext fallback connection",
    {
      secretStorage: "plaintext",
      maskedAccessKeyId: "",
      plaintextSecret: {
        accessKeyId: "AKIA",
        secretAccessKey: 123,
        sessionToken: "token",
        disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
      } as unknown as ConnectionMetadata["plaintextSecret"],
    },
  ],
];

async function register(context: IpcContext): Promise<void> {
  const { registerIpc } = await import("./ipc.js");
  registerIpc(context);
}

const mainWindowWebContents = Symbol("main-window-web-contents");
const call = async (channel: string, ...args: unknown[]) =>
  getIpcHandler(channel)({ sender: mainWindowWebContents }, ...args);

function createTlsInput(overrides: Partial<CreateConnectionInput> = {}): CreateConnectionInput {
  return {
    displayName: "TLS-disabled endpoint",
    provider: "custom",
    endpoint: "https://objects.example.test",
    region: "us-east-1",
    addressing: "path",
    skipTlsVerify: true,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
    ...overrides,
  };
}

describe("IPC connection handlers", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  describe("create and update normalization", () => {
    it("normalizes optional connection metadata updates before store writes", async () => {
      const connection = makeConnection({
        displayName: "Object storage",
        endpoint: "https://objects.example.test",
      });
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

      await register(context);

      await call("connection:update", {
        id: " conn ",
        displayName: " Regional storage ",
        provider: "aws-s3",
        endpoint: " https://regional.example.test ",
        region: " eu-west-1 ",
        addressing: "virtual",
        skipTlsVerify: "true",
        acceptedHttpWarning: true,
        acceptedTlsWarning: "true",
      });

      expect(configStore.upsertConnection).toHaveBeenCalledWith({
        id: connection.id,
        displayName: "Regional storage",
        provider: "aws-s3",
        endpoint: "https://regional.example.test",
        region: "eu-west-1",
        addressing: "virtual",
        skipTlsVerify: false,
        acceptedHttpWarning: true,
        acceptedTlsWarning: false,
      });
      expect(secretStore.saveSecret).not.toHaveBeenCalled();
      expect(context.broadcast).toHaveBeenCalled();
    });

    it("normalizes connection secrets before create and update store writes", async () => {
      const { configStore, connection, context, secretStore } = makeIpcConnectionInputHarness();

      await register(context);

      await call("connection:create", {
        displayName: " Object storage ",
        provider: "custom",
        endpoint: " https://objects.example.test ",
        region: " us-east-1 ",
        addressing: "path",
        customCaBundlePath: "/etc/ssl/custom-ca.pem",
        skipTlsVerify: "false",
        acceptedHttpWarning: "true",
        pinnedBuckets: [" logs ", "logs", "reports"],
        secret: rawSecret,
      });
      await call("connection:update", {
        id: connection.id,
        customCaBundlePath: " ",
        pinnedBuckets: [" media ", "media"],
        secret: rawSecret,
      });
      await call("connection:update", { id: connection.id, secret: blankExpirySecret });
      await call("connection:update", { id: connection.id, secret: malformedExpirySecret });

      expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          displayName: "Object storage",
          endpoint: "https://objects.example.test",
          region: "us-east-1",
          skipTlsVerify: false,
          acceptedHttpWarning: false,
          customCaBundlePath: "/etc/ssl/custom-ca.pem",
          pinnedBuckets: ["logs", "reports"],
          secret: normalizedSecret,
        }),
      );
      expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          id: connection.id,
          customCaBundlePath: undefined,
          pinnedBuckets: ["media"],
          secret: normalizedSecret,
        }),
      );
      expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
        3,
        expect.objectContaining({ id: connection.id, secret: normalizedBlankExpirySecret }),
      );
      expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
        4,
        expect.objectContaining({ id: connection.id, secret: normalizedMalformedExpirySecret }),
      );
      expect(secretStore.saveSecret).toHaveBeenNthCalledWith(1, connection, normalizedSecret, {
        allowPlaintextFallback: false,
      });
      expect(secretStore.saveSecret).toHaveBeenNthCalledWith(2, connection, normalizedSecret, {
        allowPlaintextFallback: false,
      });
      expect(secretStore.saveSecret).toHaveBeenNthCalledWith(
        3,
        connection,
        normalizedBlankExpirySecret,
        { allowPlaintextFallback: false },
      );
      expect(secretStore.saveSecret).toHaveBeenNthCalledWith(
        4,
        connection,
        normalizedMalformedExpirySecret,
        { allowPlaintextFallback: false },
      );
    });

    it("removes created metadata when saving secrets requires plaintext consent", async () => {
      const connection = makeConnection();
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });
      secretStore.saveSecret.mockRejectedValueOnce(new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR));

      await register(context);

      await expect(call("connection:create", validCreateInput)).rejects.toThrow(
        PLAINTEXT_CONSENT_REQUIRED_ERROR,
      );

      expect(configStore.upsertConnection).toHaveBeenCalledWith(
        expect.objectContaining({ ...validCreateInput, acceptPlaintextStorage: false }),
      );
      expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, validCreateInput.secret, {
        allowPlaintextFallback: false,
      });
      expect(configStore.removeConnection).toHaveBeenCalledExactlyOnceWith(connection.id);
      expect(context.broadcast).not.toHaveBeenCalled();
    });
  });

  describe("existing connection credential failures", () => {
    it.each([PLAINTEXT_CONSENT_REQUIRED_ERROR, "Credential write failed"])(
      "does not remove an existing connection when its credential update fails: %s",
      async (message) => {
        const { configStore, context, secretStore } = makeIpcConnectionInputHarness();
        const error = new Error(message);
        secretStore.saveSecret.mockRejectedValueOnce(error);
        await register(context);

        await expect(
          call("connection:update", { id: "conn", secret: validCreateInput.secret }),
        ).rejects.toBe(error);

        expect(configStore.upsertConnection).toHaveBeenCalledOnce();
        expect(configStore.removeConnection).not.toHaveBeenCalled();
        expect(secretStore.deleteSecret).not.toHaveBeenCalled();
        expect(context.broadcast).not.toHaveBeenCalled();
      },
    );
  });

  describe("input validation", () => {
    it.each([
      ["connection:create", undefined, "Connection input must be an object"],
      ["connection:update", [], "Connection input must be an object"],
      ["connection:update", { id: " " }, "Connection update requires a string connection id"],
      [
        "connection:create",
        { ...validCreateInput, provider: "legacy" },
        "Connection provider is not supported",
      ],
      [
        "connection:create",
        { ...validCreateInput, addressing: "website" },
        "Connection addressing mode is not supported",
      ],
      [
        "connection:create",
        { ...validCreateInput, displayName: 42 },
        "Connection display name must be a string",
      ],
      [
        "connection:create",
        { ...validCreateInput, displayName: " " },
        "Connection display name must not be empty",
      ],
      [
        "connection:create",
        { ...validCreateInput, pinnedBuckets: "logs" },
        "Pinned buckets must be an array",
      ],
      [
        "connection:create",
        { ...validCreateInput, pinnedBuckets: ["logs", 7] },
        "Pinned bucket names must be non-empty strings",
      ],
      ["connection:update", { id: "conn", endpoint: 42 }, "Connection endpoint must be a string"],
      ["connection:update", { id: "conn", endpoint: " " }, "Connection endpoint must not be empty"],
      [
        "connection:update",
        { id: "conn", pinnedBuckets: "logs" },
        "Pinned buckets must be an array",
      ],
      [
        "connection:update",
        { id: "conn", customCaBundlePath: 123 },
        "Custom CA bundle path must be a string",
      ],
      ["connection:create", { ...validCreateInput, secret: "secret" }, "credentials require"],
      [
        "connection:create",
        { ...validCreateInput, secret: { accessKeyId: "AKIA" } },
        "credentials require",
      ],
      ["connection:update", { id: "conn", secret: "secret" }, "credentials require"],
      ["connection:update", { id: "conn", secret: { accessKeyId: "AKIA" } }, "credentials require"],
    ])(
      "rejects malformed %s input before touching stores (%#)",
      async (channel, input, message) => {
        const { configStore, context, secretStore } = makeIpcConnectionInputHarness();

        await register(context);

        await expect(call(channel, input)).rejects.toThrow(message);

        expect(configStore.findConnection).not.toHaveBeenCalled();
        expect(configStore.upsertConnection).not.toHaveBeenCalled();
        expect(secretStore.saveSecret).not.toHaveBeenCalled();
        expect(context.broadcast).not.toHaveBeenCalled();
      },
    );
  });

  describe("HTTP warning gate", () => {
    it("requires explicit HTTP warning acceptance for manually created connections with secrets", async () => {
      const inputSecret = { accessKeyId: "AKIA", secretAccessKey: "secret" };
      const connection = makeConnection({
        displayName: "Local endpoint",
        endpoint: HTTP_ENDPOINT,
        acceptedHttpWarning: true,
      });
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({
        connection,
        findConnection: vi.fn(),
      });
      const input = {
        displayName: "Local endpoint",
        provider: "custom",
        endpoint: HTTP_ENDPOINT,
        region: "us-east-1",
        addressing: "path",
        skipTlsVerify: false,
        acceptedHttpWarning: false,
        acceptedTlsWarning: false,
        pinnedBuckets: [],
        secret: inputSecret,
      };

      await register(context);

      await expect(call("connection:create", input)).rejects.toThrow("explicit acceptance");
      expect(configStore.upsertConnection).not.toHaveBeenCalled();
      expect(secretStore.saveSecret).not.toHaveBeenCalled();

      await expect(
        call("connection:create", { ...input, acceptedHttpWarning: "true" }),
      ).rejects.toThrow("explicit acceptance");
      expect(configStore.upsertConnection).not.toHaveBeenCalled();
      expect(secretStore.saveSecret).not.toHaveBeenCalled();

      await call("connection:create", { ...input, acceptedHttpWarning: true });

      expect(configStore.upsertConnection).toHaveBeenCalledWith(
        expect.objectContaining({ endpoint: HTTP_ENDPOINT, acceptedHttpWarning: true }),
      );
      expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, inputSecret, {
        allowPlaintextFallback: false,
      });
      expect(context.broadcast).toHaveBeenCalled();
    });

    it("rejects updates for missing connections before persisting", async () => {
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({
        findConnection: vi.fn(() => undefined),
      });

      await register(context);

      await expect(
        call("connection:update", { id: "missing", endpoint: HTTP_ENDPOINT }),
      ).rejects.toThrow("Connection not found.");

      expect(configStore.findConnection).toHaveBeenCalledWith("missing");
      expect(configStore.upsertConnection).not.toHaveBeenCalled();
      expect(secretStore.saveSecret).not.toHaveBeenCalled();
      expect(context.broadcast).not.toHaveBeenCalled();
    });

    it.each(storedSecretShapes)(
      "requires HTTP warning acceptance before %s moves to HTTP",
      async (_label, overrides) => {
        const connection = makeConnection({ acceptedHttpWarning: false, ...overrides });
        const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

        await register(context);

        await expect(
          call("connection:update", { id: " conn ", endpoint: HTTP_ENDPOINT }),
        ).rejects.toThrow("explicit acceptance");
        expect(configStore.upsertConnection).not.toHaveBeenCalled();

        await call("connection:update", {
          id: " conn ",
          endpoint: HTTP_ENDPOINT,
          acceptedHttpWarning: true,
        });

        expect(configStore.upsertConnection).toHaveBeenCalledWith({
          id: connection.id,
          endpoint: HTTP_ENDPOINT,
          acceptedHttpWarning: true,
        });
        expect(configStore.findConnection).toHaveBeenCalledWith(connection.id);
        expect(secretStore.saveSecret).not.toHaveBeenCalled();
        expect(context.broadcast).toHaveBeenCalled();
      },
    );

    it("allows metadata-only keyring connections to move to HTTP without warning acceptance", async () => {
      const connection = makeConnection({
        displayName: "Metadata-only endpoint",
        acceptedHttpWarning: false,
        secretStorage: "keyring",
        maskedAccessKeyId: "",
      });
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

      await register(context);

      await call("connection:update", { id: " conn ", endpoint: HTTP_ENDPOINT });

      expect(configStore.findConnection).toHaveBeenCalledWith(connection.id);
      expect(configStore.upsertConnection).toHaveBeenCalledWith({
        id: connection.id,
        endpoint: HTTP_ENDPOINT,
      });
      expect(secretStore.saveSecret).not.toHaveBeenCalled();
      expect(context.broadcast).toHaveBeenCalled();
    });

    it("allows partial non-credential updates on accepted HTTP connections", async () => {
      const connection = makeConnection({
        displayName: "Local endpoint",
        endpoint: HTTP_ENDPOINT,
        acceptedHttpWarning: true,
        secretStorage: "keyring",
        pinnedBuckets: ["logs"],
      });
      const { configStore, context } = makeIpcConnectionInputHarness({ connection });

      await register(context);

      await call("connection:update", {
        id: connection.id,
        pinnedBuckets: ["logs", "reports"],
      });

      expect(configStore.upsertConnection).toHaveBeenCalledWith({
        id: connection.id,
        pinnedBuckets: ["logs", "reports"],
      });
    });

    it("uses persisted HTTP warning acceptance when accepted connections rotate secrets", async () => {
      const connection = makeConnection({
        displayName: "Local endpoint",
        endpoint: HTTP_ENDPOINT,
        acceptedHttpWarning: true,
        secretStorage: "keyring",
      });
      const rotatedSecret = { accessKeyId: "NEWKEY", secretAccessKey: "new-secret" };
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

      await register(context);

      await expect(
        call("connection:update", {
          id: connection.id,
          acceptedHttpWarning: false,
          secret: rotatedSecret,
        }),
      ).rejects.toThrow("explicit acceptance");
      expect(configStore.upsertConnection).not.toHaveBeenCalled();
      expect(secretStore.saveSecret).not.toHaveBeenCalled();

      await call("connection:update", { id: connection.id, secret: rotatedSecret });

      expect(configStore.upsertConnection).toHaveBeenCalledWith({
        id: connection.id,
        secret: rotatedSecret,
      });
      expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, rotatedSecret, {
        allowPlaintextFallback: false,
      });
      expect(context.broadcast).toHaveBeenCalled();
    });
  });

  describe("TLS warning gate", () => {
    it("requires explicit TLS warning acceptance for credentialed create inputs", () => {
      const input = createTlsInput();

      expect(() => assertAcceptedTlsWarningForCreate(input)).toThrow(
        "explicit acceptance of the disabled TLS verification warning",
      );
      expect(() =>
        assertAcceptedTlsWarningForCreate({ ...input, acceptedTlsWarning: true }),
      ).not.toThrow();
    });

    it("allows create inputs when TLS verification remains enabled or secrets are absent", () => {
      expect(() =>
        assertAcceptedTlsWarningForCreate(createTlsInput({ skipTlsVerify: false })),
      ).not.toThrow();
      expect(() =>
        assertAcceptedTlsWarningForCreate(
          createTlsInput({ secret: { accessKeyId: "", secretAccessKey: "" } }),
        ),
      ).not.toThrow();
      expect(requiresTlsCredentialWarning(true, true)).toBe(true);
      expect(requiresTlsCredentialWarning(true, false)).toBe(false);
      expect(requiresTlsCredentialWarning(false, true)).toBe(false);
    });

    it("gates relevant updates without blocking unrelated metadata changes", () => {
      const connection = makeConnection({ acceptedTlsWarning: false, skipTlsVerify: false });
      const skipTlsConnection = makeConnection({
        acceptedTlsWarning: false,
        skipTlsVerify: true,
      });

      expect(() =>
        assertAcceptedTlsWarningForUpdate({ id: connection.id, skipTlsVerify: true }, connection),
      ).toThrow("explicit acceptance of the disabled TLS verification warning");
      expect(() =>
        assertAcceptedTlsWarningForUpdate(
          {
            id: skipTlsConnection.id,
            secret: { accessKeyId: "ROTATED", secretAccessKey: "rotated-secret" },
          },
          skipTlsConnection,
        ),
      ).toThrow("explicit acceptance of the disabled TLS verification warning");
      expect(() =>
        assertAcceptedTlsWarningForUpdate(
          { id: skipTlsConnection.id, displayName: "Renamed connection" },
          skipTlsConnection,
        ),
      ).not.toThrow();
      expect(() =>
        assertAcceptedTlsWarningForUpdate(
          { id: connection.id, skipTlsVerify: true, acceptedTlsWarning: true },
          connection,
        ),
      ).not.toThrow();
    });

    it("rejects credentialed create handlers before persistence until acceptance is explicit", async () => {
      const connection = makeConnection({ acceptedTlsWarning: true, skipTlsVerify: true });
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({
        connection,
        findConnection: vi.fn(),
      });
      const input = createTlsInput();

      await register(context);

      await expect(call("connection:create", input)).rejects.toThrow(
        "explicit acceptance of the disabled TLS verification warning",
      );
      expect(configStore.upsertConnection).not.toHaveBeenCalled();
      expect(secretStore.saveSecret).not.toHaveBeenCalled();

      await call("connection:create", { ...input, acceptedTlsWarning: true });

      expect(configStore.upsertConnection).toHaveBeenCalledWith(
        expect.objectContaining({ skipTlsVerify: true, acceptedTlsWarning: true }),
      );
      expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, input.secret, {
        allowPlaintextFallback: false,
      });
    });

    it("rejects skip-TLS updates before persistence and secret storage", async () => {
      const connection = makeConnection({ acceptedTlsWarning: false, skipTlsVerify: false });
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

      await register(context);

      await expect(
        call("connection:update", { id: connection.id, skipTlsVerify: true }),
      ).rejects.toThrow("explicit acceptance of the disabled TLS verification warning");
      expect(configStore.upsertConnection).not.toHaveBeenCalled();
      expect(secretStore.saveSecret).not.toHaveBeenCalled();
    });
  });

  describe("renderer snapshots", () => {
    it("strips plaintext fallback secrets from renderer snapshots", async () => {
      const state: AppState = {
        schemaVersion: 1,
        tabs: [],
        layout: {
          inspectorOpen: true,
          transferDrawerOpen: true,
          diagnosticsOpen: false,
        },
        recentReports: [],
      };
      const configStore = {
        snapshot: {
          schemaVersion: 1,
          rowSoftCeiling: 250_000,
          alwaysAskDownloadDirectory: false,
          verboseLogging: false,
          connections: [
            {
              id: "conn_plaintext" as ConnectionId,
              displayName: "Plaintext fallback",
              provider: "custom",
              endpoint: "https://objects.example.test",
              region: "us-east-1",
              addressing: "path",
              maskedAccessKeyId: "AKIA...TEST",
              skipTlsVerify: false,
              acceptedHttpWarning: false,
              pinnedBuckets: [],
              bucketRegions: {},
              status: "unverified",
              secretStorage: "plaintext",
              safeStorageSecret: {
                version: 1,
                ciphertext: Buffer.from("encrypted-secret").toString("base64"),
              },
              plaintextSecret: {
                accessKeyId: "AKIA_SECRET",
                secretAccessKey: "raw-secret",
                sessionToken: "raw-token",
                disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
              },
              createdAt: "2026-06-06T00:00:00.000Z",
              updatedAt: "2026-06-06T00:00:00.000Z",
            },
          ],
        },
      };
      const context = {
        configStore,
        stateStore: { snapshot: state },
        queue: { transfers: [] },
        logger: { diagnostics: [] },
        capabilities: vi.fn(async () => ({
          keyringAvailable: false,
          importAwsReadable: false,
          importRcloneReadable: false,
          desktopIntegration: "electron-shell",
          warnings: [],
        })),
      } as unknown as IpcContext;

      await register(context);

      const result = await call("snapshot");

      expect(result).toMatchObject({
        config: {
          connections: [
            expect.objectContaining({
              id: "conn_plaintext",
              secretStorage: "plaintext",
            }),
          ],
        },
      });
      expect(result).not.toHaveProperty("config.connections.0.plaintextSecret");
      expect(result).not.toHaveProperty("config.connections.0.safeStorageSecret");
      expect(JSON.stringify(result)).not.toContain(
        Buffer.from("encrypted-secret").toString("base64"),
      );
      expect(JSON.stringify(result)).not.toContain("raw-secret");
      expect(JSON.stringify(result)).not.toContain("raw-token");
    });
  });

  describe("connection selection", () => {
    it("normalizes connection selection IPC ids before store or adapter calls", async () => {
      const { configStore, connection, context, s3, secretStore } = makeIpcConnectionInputHarness();

      await register(context);

      await call("connection:test", " conn ");
      await call("bucket:list", " conn ");
      await call("connection:remove", " conn ");

      expect(s3.testConnection).toHaveBeenCalledWith("conn");
      expect(s3.listBuckets).toHaveBeenCalledWith("conn");
      expect(configStore.findConnection).toHaveBeenCalledWith("conn");
      expect(secretStore.deleteSecret).toHaveBeenCalledWith(connection);
      expect(configStore.removeConnection).toHaveBeenCalledWith("conn");
      expect(context.broadcast).toHaveBeenCalledTimes(2);
    });

    it("does not delete legacy credential material when config removal fails", async () => {
      const { configStore, context, secretStore } = makeIpcConnectionInputHarness();
      configStore.removeConnection.mockRejectedValueOnce(new Error("disk full"));

      await register(context);

      await expect(call("connection:remove", "conn")).rejects.toThrow("disk full");
      expect(secretStore.deleteSecret).not.toHaveBeenCalled();
      expect(context.broadcast).not.toHaveBeenCalled();
    });

    it.each([
      ["connection:test", " ", "Connection id must not be empty"],
      ["bucket:list", 123, "Connection id must be a string"],
      ["connection:remove", {}, "Connection id must be a string"],
    ])("rejects malformed %s ids before store or adapter calls", async (channel, id, message) => {
      const { configStore, context, s3, secretStore } = makeIpcConnectionInputHarness();

      await register(context);

      await expect(call(channel, id)).rejects.toThrow(message);

      expect(s3.testConnection).not.toHaveBeenCalled();
      expect(s3.listBuckets).not.toHaveBeenCalled();
      expect(configStore.findConnection).not.toHaveBeenCalled();
      expect(configStore.removeConnection).not.toHaveBeenCalled();
      expect(secretStore.deleteSecret).not.toHaveBeenCalled();
      expect(context.broadcast).not.toHaveBeenCalled();
    });
  });
});
