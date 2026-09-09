/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  CONNECTION_CREATION_ROLLBACK_FAILED_ERROR,
  PLAINTEXT_CONSENT_REQUIRED_ERROR,
} from "../../../../shared/constants.js";
import type { ConnectionId, NormalizedError, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  baseConnection,
  lastUpdateConnectionInput,
  openActiveConnectionEditor,
  saveConnection,
} from "./connectionEditorFlowTestHelpers.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
  saveNewConnectionForm,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

type StoredConnection = RendererSnapshot["config"]["connections"][number];

interface PendingDismissalCase {
  name: string;
  api(pending: Promise<never>): Partial<BuckyApi>;
  start(user: UserEvent): Promise<void>;
  dialogRole: "alertdialog" | "dialog";
  dialogName: string;
  busyLabel: string;
  idleLabel: string;
  overlaySlot: "alert-dialog-overlay" | "dialog-overlay";
  failure: string;
  whileBusy?(dialog: HTMLElement): void;
  whenIdle?(dialog: HTMLElement): Promise<void> | void;
  finish(context: {
    dialog: HTMLElement;
    editConnection: HTMLElement;
    user: UserEvent;
  }): Promise<void>;
}

const pendingDismissalCases: PendingDismissalCase[] = [
  {
    name: "blocks Escape and backdrop dismissal while saving, then restores idle dismissal and focus",
    api: (pending) => ({ updateConnection: vi.fn(() => pending) }),
    start: saveConnection,
    dialogRole: "dialog",
    dialogName: "Edit Connection",
    busyLabel: "Saving connection",
    idleLabel: "Save connection",
    overlaySlot: "dialog-overlay",
    failure: "Save failed.",
    whileBusy(dialog) {
      expect(
        within(dialog).queryByRole("button", { name: "Close dialog" }),
      ).not.toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
      expect(within(dialog).getByLabelText("Display name")).toBeDisabled();
      const skipTlsVerification = within(dialog).getByRole("checkbox", {
        name: "Skip TLS verification",
      });
      expect(skipTlsVerification).toHaveAttribute("aria-disabled", "true");
      expect(skipTlsVerification).toHaveAttribute("tabindex", "-1");
    },
    async whenIdle(dialog) {
      expect(within(dialog).getByLabelText("Display name")).toBeEnabled();
      const skipTlsVerification = within(dialog).getByRole("checkbox", {
        name: "Skip TLS verification",
      });
      expect(skipTlsVerification).not.toHaveAttribute("aria-disabled");
      expect(skipTlsVerification).toHaveAttribute("tabindex", "0");
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Connection save failed: Save failed.",
      );
    },
    async finish({ dialog, editConnection, user }) {
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Edit Connection" })).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(editConnection).toHaveFocus());
    },
  },
  {
    name: "blocks Escape and backdrop dismissal while testing, then restores idle dismissal and focus",
    api: (pending) => ({ testConnection: vi.fn(() => pending) }),
    async start(user) {
      await user.click(screen.getByRole("button", { name: "Test connection" }));
    },
    dialogRole: "dialog",
    dialogName: "Edit Connection",
    busyLabel: "Testing connection",
    idleLabel: "Test connection",
    overlaySlot: "dialog-overlay",
    failure: "Test failed.",
    whileBusy(dialog) {
      expect(within(dialog).getByLabelText("Custom CA bundle path")).toBeDisabled();
    },
    whenIdle(dialog) {
      expect(within(dialog).getByLabelText("Custom CA bundle path")).toBeEnabled();
    },
    async finish({ editConnection, user }) {
      await user.keyboard("{Escape}");
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Edit Connection" })).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(editConnection).toHaveFocus());
    },
  },
  {
    name: "blocks Escape dismissal while removing, then restores idle dismissal",
    api: (pending) => ({ removeConnection: vi.fn(() => pending) }),
    async start(user) {
      await user.click(screen.getByRole("button", { name: "Remove connection" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Remove Connection" });
      await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));
    },
    dialogRole: "alertdialog",
    dialogName: "Remove Connection",
    busyLabel: "Removing connection",
    idleLabel: "Confirm remove connection",
    overlaySlot: "alert-dialog-overlay",
    failure: "Removal failed.",
    async finish({ user }) {
      await user.keyboard("{Escape}");
      await waitFor(() =>
        expect(
          screen.queryByRole("alertdialog", { name: "Remove Connection" }),
        ).not.toBeInTheDocument(),
      );
    },
  },
];

describe("connection editor flow", () => {
  installAppTestHooks();

  it("retries new connection creation with the same credentials after reactive plaintext consent", async () => {
    const { api } = await renderWithMockApi({ capabilities: { keyringAvailable: true } });
    vi.mocked(api.createConnection).mockRejectedValueOnce(
      new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
    );
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Reactive consent retry",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      accessKeyId: "AKIA_RETRY",
      secretAccessKey: "retry-secret",
      sessionToken: "retry-session-token",
    });
    expect(
      screen.queryByRole("checkbox", {
        name: "I understand and accept plaintext credential storage",
      }),
    ).not.toBeInTheDocument();
    await saveNewConnectionForm(user);

    const acceptance = await screen.findByRole("checkbox", {
      name: "I understand and accept plaintext credential storage",
    });
    expect(api.createConnection).toHaveBeenCalledOnce();
    const initialInput = vi.mocked(api.createConnection).mock.calls[0]![0];
    expect(initialInput).toEqual(
      expect.objectContaining({
        acceptPlaintextStorage: false,
        secret: {
          accessKeyId: "AKIA_RETRY",
          secretAccessKey: "retry-secret",
          sessionToken: "retry-session-token",
          sessionExpiresAt: undefined,
        },
      }),
    );
    expect(initialInput).not.toHaveProperty("id");
    expect(screen.getByRole("dialog", { name: "New Connection" })).toBeInTheDocument();
    expect(acceptance).not.toBeChecked();

    await saveNewConnectionForm(user);
    expect(api.createConnection).toHaveBeenCalledOnce();
    await user.click(acceptance);
    await saveNewConnectionForm(user);

    await waitFor(() => expect(api.createConnection).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.createConnection).mock.calls[1]![0]).toEqual({
      ...initialInput,
      acceptPlaintextStorage: true,
    });
    expect(api.updateConnection).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    expect(
      screen.getAllByRole("button", { name: "Select connection Reactive consent retry" }),
    ).toHaveLength(1);
  });

  it.each([
    { name: "initial save", retryAfterConsent: false },
    { name: "consented retry", retryAfterConsent: true },
  ])(
    "reports failed creation cleanup without claiming nothing was stored on $name",
    async ({ retryAfterConsent }) => {
      const { api } = await renderWithMockApi({ capabilities: { keyringAvailable: true } });
      const saveFailure = retryAfterConsent
        ? "Credential write failed."
        : PLAINTEXT_CONSENT_REQUIRED_ERROR;
      if (retryAfterConsent) {
        vi.mocked(api.createConnection).mockRejectedValueOnce(
          new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
        );
      }
      vi.mocked(api.createConnection).mockRejectedValueOnce(
        new Error(
          `Error invoking remote method: ${saveFailure} ${CONNECTION_CREATION_ROLLBACK_FAILED_ERROR} Config directory is read-only.`,
        ),
      );
      const user = userEvent.setup();

      await openNewConnectionForm(user);
      await fillNewConnectionForm(user, {
        displayName: "Cleanup failed",
        endpoint: "https://objects.example.test",
        region: "us-east-1",
        accessKeyId: "AKIA_CLEANUP",
        secretAccessKey: "cleanup-secret",
      });
      await saveNewConnectionForm(user);
      if (retryAfterConsent) {
        const acceptance = await screen.findByRole("checkbox", {
          name: "I understand and accept plaintext credential storage",
        });
        await user.click(acceptance);
        await saveNewConnectionForm(user);
      }

      const dialog = screen.getByRole("dialog", { name: "New Connection" });
      const failure = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(failure).toHaveTextContent(saveFailure);
      expect(failure).toHaveTextContent(CONNECTION_CREATION_ROLLBACK_FAILED_ERROR);
      expect(failure).toHaveTextContent("Config directory is read-only.");
      expect(failure).toHaveTextContent("Connection save failed:");
      expect(dialog).not.toHaveTextContent("Nothing was stored");
      expect(
        within(dialog).queryByRole("alert", { name: "Plaintext credential storage required" }),
      ).not.toBeInTheDocument();
      expect(
        within(dialog).queryByRole("checkbox", {
          name: "I understand and accept plaintext credential storage",
        }),
      ).not.toBeInTheDocument();
      expect(within(dialog).getByLabelText("Access key ID")).toHaveValue("AKIA_CLEANUP");
      expect(within(dialog).getByLabelText("Secret access key")).toHaveValue("cleanup-secret");
      expect(api.createConnection).toHaveBeenCalledTimes(retryAfterConsent ? 2 : 1);
      expect(api.updateConnection).not.toHaveBeenCalled();
    },
  );

  it("tests an existing connection from the connection editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    expect(await screen.findByRole("heading", { name: "Edit Connection" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(api.testConnection).toHaveBeenCalledWith(connectionId));
    const validationAlert = (await screen.findByText("Connection verified")).closest(
      '[data-slot="alert"]',
    );
    expect(validationAlert).toHaveTextContent("Connected. 1 bucket(s) visible or pinned.");
    expect(validationAlert).toHaveTextContent("Saved settings checked 2026-06-06 00:00:00 UTC");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Test connection" })).toHaveFocus(),
    );
    await waitFor(() => expect(api.snapshot).toHaveBeenCalled());
    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(connectionId));
  });

  it("shows the active connection row as loading while validation is running", async () => {
    type Validation = Awaited<ReturnType<BuckyApi["testConnection"]>>;
    const validation = Promise.withResolvers<Validation>();
    const testConnection = vi.fn(async () => validation.promise);
    await renderWithMockApi({ api: { testConnection } });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    const testButton = screen.getByRole("button", { name: "Test connection" });
    await user.click(testButton);

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    const connectionRow = screen.getByRole("button", {
      hidden: true,
      name: "Select connection AWS",
    });
    expect(connectionRow).toHaveTextContent("AKIA...TEST");
    expect(screen.getByText("Testing saved connection")).toBeInTheDocument();
    expect(connectionRow).toHaveAccessibleDescription("AWS S3 · us-east-1 · AKIA...TEST Testing");

    validation.resolve({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    });

    expect(await screen.findByText("Connection verified")).toBeInTheDocument();
    await waitFor(() => expect(testButton).toHaveFocus());
    await waitFor(() =>
      expect(connectionRow).toHaveAccessibleDescription(
        "AWS S3 · us-east-1 · AKIA...TEST Verified",
      ),
    );
  });

  it("surfaces snapshot refresh failures after successful connection tests", async () => {
    await withoutUnhandledRejections(async () => {
      const snapshot = makeSnapshot(makeState());
      const snapshotRequest = vi
        .fn()
        .mockResolvedValueOnce(snapshot)
        .mockRejectedValueOnce(new Error("Snapshot refresh failed."));
      const testConnection = vi.fn(async () => verifiedValidation);
      const { api } = await renderWithMockApi({
        api: {
          snapshot: snapshotRequest,
          testConnection,
        },
      });
      const user = userEvent.setup();

      await screen.findByText("manifest.json");
      vi.mocked(api.listBuckets).mockClear();
      await openActiveConnectionEditor(user);
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
      const validationAlert = (await screen.findByText("Connection verified")).closest<HTMLElement>(
        '[data-slot="alert"]',
      );
      expect(validationAlert).toHaveTextContent("Connected.");
      const refreshAlert = screen
        .getByText("Workspace refresh failed")
        .closest<HTMLElement>('[data-slot="alert"]');
      expect(refreshAlert).toBeInTheDocument();
      const feedbackRegion = screen.getByRole("region", { name: "Connection test feedback" });
      expect(feedbackRegion.querySelector('[data-slot="scroll-area"]')).toHaveClass(
        "max-h-[min(12rem,30vh)]",
      );
      const feedbackScrollTarget = screen.getByRole("group", {
        name: "Scrollable connection test feedback",
      });
      expect(feedbackScrollTarget).toHaveAttribute("tabindex", "0");
      expect(feedbackRegion).toContainElement(validationAlert);
      expect(feedbackRegion).toContainElement(refreshAlert);
      expect(
        screen.getByText("Test succeeded, but workspace data could not be refreshed."),
      ).toBeInTheDocument();
      expect(refreshAlert).toHaveTextContent(
        "Connection snapshot refresh failed: Snapshot refresh failed.",
      );
      const testButton = screen.getByRole("button", { name: "Test connection" });
      expect(testButton).toBeEnabled();
      await waitFor(() => expect(testButton).toHaveFocus());
      feedbackScrollTarget.focus();
      expect(feedbackScrollTarget).toHaveFocus();
      const connectionRow = screen.getByRole("button", {
        hidden: true,
        name: "Select connection AWS",
      });
      expect(connectionRow).toHaveAccessibleDescription(
        "AWS S3 · us-east-1 · AKIA...TEST Verified",
      );
      expect(api.listBuckets).not.toHaveBeenCalled();
    });
  });

  it("surfaces failed connection tests from the editor without leaving loading state", async () => {
    await withoutUnhandledRejections(async () => {
      const testError: NormalizedError = {
        category: "tls",
        title: "TLS validation failed",
        message: "Certificate rejected.",
        hint: "Check the custom CA bundle path.",
      };
      const testConnection = vi.fn(async () => {
        throw testError;
      });
      const { api } = await renderWithMockApi({ api: { testConnection } });
      const user = userEvent.setup();

      await screen.findByText("manifest.json");
      vi.mocked(api.snapshot).mockClear();
      vi.mocked(api.listBuckets).mockClear();

      await openActiveConnectionEditor(user);
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
      const validationAlert = (await screen.findByText("TLS validation failed")).closest(
        '[data-slot="alert"]',
      );
      expect(validationAlert).toHaveTextContent("Certificate rejected.");
      expect(validationAlert).toHaveTextContent("Check the custom CA bundle path.");
      expect(screen.getByText("Connection test failed: Certificate rejected.")).toBeInTheDocument();
      const testButton = screen.getByRole("button", { name: "Test connection" });
      expect(testButton).toBeEnabled();
      await waitFor(() => expect(testButton).toHaveFocus());
      const connectionRow = screen.getByRole("button", {
        hidden: true,
        name: "Select connection AWS",
      });
      expect(connectionRow).toHaveAccessibleDescription(
        "AWS S3 · us-east-1 · AKIA...TEST Verified",
      );
      expect(api.snapshot).not.toHaveBeenCalled();
      expect(api.listBuckets).not.toHaveBeenCalled();
      expect(api.createConnection).not.toHaveBeenCalled();
      expect(api.updateConnection).not.toHaveBeenCalled();
    });
  });

  it("does not refresh tested-connection buckets after validation switches to another active tab", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const base = baseConnection();
    const archiveConnection: StoredConnection = {
      ...base,
      id: backupConnectionId,
      displayName: "Archive Account",
      provider: "backblaze-b2",
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      maskedAccessKeyId: "B2...TEST",
    };
    const connections: RendererSnapshot["config"]["connections"] = [base, archiveConnection];
    const initialSnapshot = makeSnapshot(makeState());
    initialSnapshot.config.connections = connections;
    const archiveSnapshot = makeSnapshot(
      makeState({
        connectionId: backupConnectionId,
        bucket: "archive",
        prefix: "archive/",
        loaded: false,
      }),
    );
    archiveSnapshot.config.connections = connections;
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(initialSnapshot)
      .mockResolvedValueOnce(archiveSnapshot);
    const testConnection = vi.fn(async () => verifiedValidation);
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      api: {
        snapshot: snapshotRequest,
        testConnection,
        listBuckets,
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();
    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    const validationAlert = (await screen.findByText("Connection verified")).closest(
      '[data-slot="alert"]',
    );
    expect(validationAlert).toHaveTextContent("Connected.");
    await nextTick();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("does not refresh tested-connection buckets after live active tab changes during validation", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const snapshotRefresh = Promise.withResolvers<RendererSnapshot>();
    const initialState = makeState();
    const initialSnapshot = makeSnapshot(initialState);
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(initialSnapshot)
      .mockImplementationOnce(() => snapshotRefresh.promise);
    const testConnection = vi.fn(async () => verifiedValidation);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        snapshot: snapshotRequest,
        testConnection,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();
    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(snapshotRequest).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      snapshotRefresh.resolve(initialSnapshot);
      await snapshotRefresh.promise;
    });

    const validationAlert = (await screen.findByText("Connection verified")).closest(
      '[data-slot="alert"]',
    );
    expect(validationAlert).toHaveTextContent("Connected.");
    await nextTick();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("blocks partial replacement credentials in the connection editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_PARTIAL");

    expect(
      await screen.findByText(
        "Enter both access key ID and secret access key to replace stored credentials.",
      ),
    ).toBeInTheDocument();

    await saveConnection(user);

    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("sends replacement credentials when credential fields are filled in the editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_REPLACED");
    await user.type(screen.getByLabelText("Secret access key"), "replacement-secret");
    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          secret: {
            accessKeyId: "AKIA_REPLACED",
            secretAccessKey: "replacement-secret",
            sessionToken: undefined,
            sessionExpiresAt: undefined,
          },
        }),
      ),
    );
  });

  it("preserves existing credentials when saving connection edits with blank credential fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.clear(await screen.findByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "AWS Work");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://s3.us-east-1.amazonaws.com");
    await saveConnection(user);

    await waitFor(() => expect(api.updateConnection).toHaveBeenCalled());
    const update = lastUpdateConnectionInput(api);
    expect(update).toEqual(
      expect.objectContaining({
        id: connectionId,
        displayName: "AWS Work",
        endpoint: "https://s3.us-east-1.amazonaws.com",
      }),
    );
    expect(update).not.toHaveProperty("secret");
  });

  it("clears custom CA and updates pinned buckets when editing a connection", async () => {
    const { api } = await renderStoredConnection({
      customCaBundlePath: "/etc/ssl/minio-ca.pem",
      pinnedBuckets: ["example-backups", "media"],
    });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.clear(await screen.findByLabelText("Custom CA bundle path"));
    await user.clear(screen.getByLabelText("Pinned buckets"));
    await user.type(screen.getByLabelText("Pinned buckets"), "logs\nreports");
    await saveConnection(user);

    await waitFor(() => expect(api.updateConnection).toHaveBeenCalled());
    const update = lastUpdateConnectionInput(api);
    expect(update).toEqual(
      expect.objectContaining({
        id: connectionId,
        customCaBundlePath: undefined,
        pinnedBuckets: ["logs", "reports"],
      }),
    );
    expect(update).not.toHaveProperty("secret");
  });

  it("requires HTTP warning acceptance when editing a stored-credential connection to HTTP", async () => {
    const { api } = await renderStoredConnection({
      endpoint: "https://objects.example.test",
      acceptedHttpWarning: false,
      secretStorage: "keyring",
    });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.clear(await screen.findByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "http://127.0.0.1:9000");

    expect(
      await screen.findByRole("alert", { name: "Unencrypted credential transport" }),
    ).toHaveTextContent("sends credentials and data without transport encryption");

    await saveConnection(user);
    expect(api.updateConnection).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("checkbox", {
        name: "I understand and accept sending credentials over HTTP",
      }),
    );
    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          endpoint: "http://127.0.0.1:9000",
          acceptedHttpWarning: true,
        }),
      ),
    );
  });

  it("does not warn for HTTP metadata-only connections without stored credential material", async () => {
    const { api } = await renderStoredConnection({
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: false,
      maskedAccessKeyId: "",
      secretStorage: "keyring",
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    expect(
      screen.queryByText("This endpoint sends credentials over unencrypted HTTP."),
    ).not.toBeInTheDocument();

    await openActiveConnectionEditor(user);

    expect(
      screen.queryByRole("alert", { name: "Unencrypted credential transport" }),
    ).not.toBeInTheDocument();

    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          endpoint: "http://127.0.0.1:9000",
          acceptedHttpWarning: false,
        }),
      ),
    );
  });

  it("allows existing connections to disable skip TLS verification", async () => {
    const { api } = await renderStoredConnection({ skipTlsVerify: true });
    const user = userEvent.setup();

    expect(
      await screen.findByText("TLS verification is disabled for this connection."),
    ).toBeInTheDocument();

    await openActiveConnectionEditor(user);
    expect(screen.getByRole("checkbox", { name: "Skip TLS verification" })).toBeChecked();
    expect(
      await screen.findByRole("alert", { name: "TLS verification disabled" }),
    ).toHaveTextContent("Server certificates will not be verified");

    await user.click(screen.getByRole("checkbox", { name: "Skip TLS verification" }));
    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          skipTlsVerify: false,
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByText("TLS verification is disabled for this connection.")).toBeNull(),
    );
  });

  it("keeps existing plaintext credential storage explicit during metadata edits", async () => {
    await renderStoredConnection({ secretStorage: "plaintext" });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);

    expect(
      screen.getByRole("alert", { name: "Credentials stored in plaintext" }),
    ).toHaveTextContent("current credentials are readable from the local config file");
    expect(
      screen.queryByRole("checkbox", {
        name: "I understand and accept plaintext credential storage",
      }),
    ).not.toBeInTheDocument();
  });

  it.each(pendingDismissalCases)("$name", async (pendingCase) => {
    const pending = Promise.withResolvers<never>();
    await renderWithMockApi({ api: pendingCase.api(pending.promise) });
    const user = userEvent.setup();
    const editConnection = await screen.findByRole("button", { name: "Edit active connection" });

    await openActiveConnectionEditor(user);
    await pendingCase.start(user);

    const dialog = await screen.findByRole(pendingCase.dialogRole, {
      name: pendingCase.dialogName,
    });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: pendingCase.busyLabel })).toBeDisabled(),
    );
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "true");
    pendingCase.whileBusy?.(dialog);

    await user.keyboard("{Escape}");
    expect(
      screen.getByRole(pendingCase.dialogRole, { name: pendingCase.dialogName }),
    ).toBeInTheDocument();

    await user.click(dialogOverlay(pendingCase.overlaySlot));
    expect(
      screen.getByRole(pendingCase.dialogRole, { name: pendingCase.dialogName }),
    ).toBeInTheDocument();

    await act(async () => {
      pending.reject(new Error(pendingCase.failure));
    });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: pendingCase.idleLabel })).toBeEnabled(),
    );
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "false");
    await pendingCase.whenIdle?.(dialog);

    await pendingCase.finish({ dialog, editConnection, user });
  });
});

const verifiedValidation = {
  ok: true,
  checkedAt: "2026-06-06T00:00:00.000Z",
  message: "Connected.",
};

async function renderStoredConnection(
  patch: Partial<StoredConnection>,
): Promise<{ api: BuckyApi }> {
  return renderWithMockApi({
    config: { connections: [{ ...baseConnection(), ...patch }] },
  });
}

async function withoutUnhandledRejections(run: () => Promise<void>): Promise<void> {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await nextTick();
    expect(unhandled).toEqual([]);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
}

function dialogOverlay(slot: "alert-dialog-overlay" | "dialog-overlay"): HTMLElement {
  const overlay = document.querySelector(`[data-slot="${slot}"]`);
  expect(overlay).toBeInstanceOf(HTMLElement);
  return overlay as HTMLElement;
}
