import { describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../../../shared/constants.js";
import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";
import type { DialogState } from "../../state/dialogStore.js";
import type {
  ConnectionEditorActionRunnerOptions,
  ConnectionEditorActions,
  ConnectionEditorApi,
} from "./connectionEditorActionRunner.js";
import {
  connectionId,
  connectionMetadata,
  createHarness,
  rendererSnapshot,
  type CreateConnection,
  type UpdateConnection,
} from "./connectionEditorActionRunnerTestHelpers.js";

describe("connectionEditorActionRunner", () => {
  it("opens connection editor dialogs", () => {
    const exportedTypes = {} as Partial<{
      actions: ConnectionEditorActions;
      api: ConnectionEditorApi;
      options: ConnectionEditorActionRunnerOptions;
    }>;
    const connection = connectionMetadata();
    const harness = createHarness();

    harness.actions.openConnectionEditor(connection);

    expect(harness.dialog).toEqual({
      kind: "connection",
      connection,
      validation: connection.lastValidation,
    });
    expect(exportedTypes).toEqual({});
  });

  it("creates new connections from form values and closes the dialog", async () => {
    const snapshot = rendererSnapshot([connectionMetadata({ displayName: "Created" })]);
    const harness = createHarness({
      api: { createConnection: vi.fn<CreateConnection>(async () => snapshot) },
      dialog: { kind: "connection" },
    });

    await harness.actions.saveConnection(formValues({ displayName: "Created" }));

    expect(harness.api.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        displayName: "Created",
        secret: expect.objectContaining({
          accessKeyId: "MINIO_ACCESS",
          secretAccessKey: "MINIO_SECRET",
        }),
      }),
    );
    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([snapshot]);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("updates edited connections without replacement secrets unless both key fields are present", async () => {
    const snapshot = rendererSnapshot([connectionMetadata({ displayName: "Updated" })]);
    const harness = createHarness({
      api: { updateConnection: vi.fn<UpdateConnection>(async () => snapshot) },
      dialog: { kind: "connection", connection: connectionMetadata() },
    });

    await harness.actions.saveConnection(
      formValues({ displayName: "Updated", accessKeyId: "", secretAccessKey: "" }),
    );

    expect(harness.api.updateConnection).toHaveBeenCalledWith(
      expect.not.objectContaining({ secret: expect.anything() }),
    );
    expect(harness.api.updateConnection).toHaveBeenCalledWith(
      expect.objectContaining({ id: connectionId, displayName: "Updated" }),
    );
    expect(harness.api.createConnection).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([snapshot]);
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("records connection save failures without closing the dialog", async () => {
    const dialog = { kind: "connection" } satisfies DialogState;
    const harness = createHarness({
      api: {
        createConnection: vi.fn<CreateConnection>(async () => {
          throw new Error("Keyring locked.");
        }),
      },
      dialog,
    });

    await harness.actions.saveConnection(formValues());

    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Connection save failed: Keyring locked.",
    });
    expect(harness.page.status).toBe("Connection save failed: Keyring locked.");
  });

  it("records edited connection update failures without closing the dialog", async () => {
    const dialog = {
      kind: "connection",
      connection: connectionMetadata(),
    } satisfies DialogState;
    const harness = createHarness({
      api: {
        updateConnection: vi.fn<UpdateConnection>(async () => {
          throw new Error("Config store locked.");
        }),
      },
      dialog,
    });

    await harness.actions.saveConnection(formValues({ displayName: "Updated" }));

    expect(harness.api.createConnection).not.toHaveBeenCalled();
    expect(harness.api.updateConnection).toHaveBeenCalledWith(
      expect.objectContaining({ id: connectionId, displayName: "Updated" }),
    );
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Connection save failed: Config store locked.",
    });
    expect(harness.page.status).toBe("Connection save failed: Config store locked.");
  });

  it("keeps the editor open and requests plaintext consent after a keyring fallback rejection", async () => {
    const dialog = { kind: "connection" } satisfies DialogState;
    const harness = createHarness({
      api: {
        createConnection: vi.fn<CreateConnection>(async () => {
          throw new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`);
        }),
      },
      dialog,
    });

    await harness.actions.saveConnection(formValues());

    expect(harness.dialog).toEqual({
      kind: "connection",
      plaintextConsentRequired: true,
      error: `Connection save failed: Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`,
    });
    expect(harness.page.status).toContain(PLAINTEXT_CONSENT_REQUIRED_ERROR);
  });
});

function formValues(overrides: Partial<ConnectionFormValues> = {}): ConnectionFormValues {
  return {
    displayName: "Local MinIO",
    provider: "minio",
    endpoint: "https://minio.example.test",
    region: "us-east-1",
    addressing: "path",
    accessKeyId: "MINIO_ACCESS",
    secretAccessKey: "MINIO_SECRET",
    sessionToken: "",
    sessionExpiresAt: "",
    customCaBundlePath: "",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    acceptPlaintextStorage: false,
    pinnedBuckets: "backups\nlogs",
    ...overrides,
  };
}
