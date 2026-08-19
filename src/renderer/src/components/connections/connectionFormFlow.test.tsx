/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../../../shared/constants.js";
import type { ConnectionId } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
  saveNewConnectionForm,
  type NewConnectionFormFields,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

interface SecurityGateCase {
  name: string;
  fields: NewConnectionFormFields;
  riskAlertName: string;
  riskText: string;
  acceptLabel: string;
  gateId: string;
  gateInputName: string;
  descriptionId: string;
  descriptionPattern: RegExp;
  errorText: string;
  acceptedAlertName: string;
  acceptedText: string;
  expectedCreate: Record<string, unknown>;
  assertTrigger?(): void;
  enableGate(user: UserEvent): Promise<void>;
  disableGate(user: UserEvent): Promise<void>;
}

const securityGateCases: SecurityGateCase[] = [
  {
    name: "requires HTTP warning acceptance when creating credentialed HTTP connections",
    fields: {
      displayName: "Local MinIO",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
    },
    riskAlertName: "Unencrypted credential transport",
    riskText: "This HTTP endpoint sends credentials and data without transport encryption",
    acceptLabel: "I understand and accept sending credentials over HTTP",
    gateId: "connection-accept-http-warning",
    gateInputName: "acceptedHttpWarning",
    descriptionId: "connection-http-warning-description",
    descriptionPattern: /sends credentials and data without transport encryption/u,
    errorText: "Accept the HTTP credential warning to save this connection.",
    acceptedAlertName: "Unencrypted credential transport accepted",
    acceptedText: "HTTP credential risk accepted",
    expectedCreate: {
      displayName: "Local MinIO",
      endpoint: "HTTP://127.0.0.1:9000",
      region: "us-east-1",
      acceptedHttpWarning: true,
      secret: expect.objectContaining({
        accessKeyId: "minioadmin",
        secretAccessKey: "minioadmin",
      }),
    },
    async enableGate(user) {
      await setEndpoint(user, "HTTP://127.0.0.1:9000");
    },
    async disableGate(user) {
      await setEndpoint(user, "https://localhost:9000");
    },
  },
  {
    name: "requires TLS warning acceptance when skip TLS verification is enabled",
    fields: {
      displayName: "Internal endpoint",
      endpoint: "https://objects.internal.test",
      region: "us-east-1",
      accessKeyId: "access-key",
      secretAccessKey: "secret-key",
    },
    riskAlertName: "TLS verification disabled",
    riskText: "Server certificates will not be verified",
    acceptLabel: "I understand and accept the TLS verification risk",
    gateId: "connection-accept-tls-warning",
    gateInputName: "acceptedTlsWarning",
    descriptionId: "connection-tls-warning-description",
    descriptionPattern: /Server certificates will not be verified/u,
    errorText: "Accept the TLS verification warning to save this connection.",
    acceptedAlertName: "TLS verification risk accepted",
    acceptedText: "TLS verification risk accepted",
    expectedCreate: {
      acceptedTlsWarning: true,
      endpoint: "https://objects.internal.test",
      skipTlsVerify: true,
    },
    assertTrigger() {
      expect(screen.getByRole("checkbox", { name: "Skip TLS verification" })).toHaveAttribute(
        "data-slot",
        "checkbox",
      );
      expect(screen.getByText("Skip TLS verification", { selector: "label" })).toHaveAttribute(
        "for",
        "connection-skip-tls-verify",
      );
      expect(document.querySelector("input#connection-skip-tls-verify")).toHaveAttribute(
        "name",
        "skipTlsVerify",
      );
    },
    async enableGate(user) {
      await user.click(screen.getByRole("checkbox", { name: "Skip TLS verification" }));
    },
    async disableGate(user) {
      await user.click(screen.getByRole("checkbox", { name: "Skip TLS verification" }));
    },
  },
];

interface ValidationFocusCase {
  name: string;
  fields?: NewConnectionFormFields;
  prepare?(user: UserEvent): Promise<void>;
  target(): HTMLElement;
  initialScrollTop: number;
  fieldRect: [number, number];
  expectedScrollTop: number;
  submit(user: UserEvent): Promise<void>;
  assertTarget?(target: HTMLElement): void;
}

const validationFocusCases: ValidationFocusCase[] = [
  {
    name: "focuses and reveals the first invalid control after a sticky-footer submission",
    target: () => screen.getByLabelText("Display name"),
    initialScrollTop: 250,
    fieldRect: [20, 80],
    expectedScrollTop: 162,
    submit: submitWithFocusedSaveKey,
    assertTarget(target) {
      expect(target).toBeEnabled();
    },
  },
  {
    name: "scrolls the form body when the first invalid credential is below the viewport",
    fields: {
      accessKeyId: "FAKE_ACCESS_KEY",
      displayName: "Archive",
      endpoint: "https://objects.example.test",
    },
    target: () => screen.getByLabelText("Secret access key"),
    initialScrollTop: 0,
    fieldRect: [620, 690],
    expectedScrollTop: 298,
    async submit(user) {
      await user.click(screen.getByRole("button", { name: "Save connection" }));
    },
  },
  {
    name: "focuses the first invalid security gate and keeps its risk description attached",
    fields: {
      accessKeyId: "MINIO_ACCESS",
      displayName: "Risky MinIO",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      secretAccessKey: "MINIO_SECRET",
    },
    async prepare(user) {
      await user.click(screen.getByRole("checkbox", { name: "Skip TLS verification" }));
    },
    target: () =>
      screen.getByRole("checkbox", {
        name: "I understand and accept the TLS verification risk",
      }),
    initialScrollTop: 0,
    fieldRect: [620, 690],
    expectedScrollTop: 298,
    submit: submitWithFocusedSaveKey,
    assertTarget(target) {
      expect(target).not.toHaveAttribute("aria-disabled");
      expect(target).toHaveAttribute(
        "aria-describedby",
        "connection-tls-warning-description connection-accept-tls-warning-error",
      );
    },
  },
];

describe("connection form flow", () => {
  installAppTestHooks();

  it.each(securityGateCases)("$name", async (gate) => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    expectGateAbsent(gate);
    await fillNewConnectionForm(user, gate.fields);
    expectGateAbsent(gate);
    gate.assertTrigger?.();

    await gate.enableGate(user);

    expect(await screen.findByRole("alert", { name: gate.riskAlertName })).toHaveTextContent(
      gate.riskText,
    );
    const acceptance = screen.getByRole("checkbox", { name: gate.acceptLabel });
    expect(acceptance).toHaveAttribute("data-slot", "checkbox");
    expect(acceptance).toHaveAttribute("aria-required", "true");
    expect(screen.getByText(gate.acceptLabel, { selector: "label" })).toHaveAttribute(
      "for",
      gate.gateId,
    );
    expect(acceptance).toHaveAccessibleDescription(gate.descriptionPattern);
    const acceptanceInput = document.querySelector(`input#${gate.gateId}`);
    expect(acceptanceInput).toBeInstanceOf(HTMLInputElement);
    expect(acceptanceInput).toHaveAttribute("name", gate.gateInputName);
    expect(acceptanceInput).toBeRequired();

    await saveNewConnectionForm(user);

    expect(api.createConnection).not.toHaveBeenCalled();
    const acceptanceError = await screen.findByText(gate.errorText);
    expect(acceptance).toHaveAttribute("aria-invalid", "true");
    expect(acceptance).toHaveAttribute(
      "aria-describedby",
      `${gate.descriptionId} ${gate.gateId}-error`,
    );
    expect(acceptanceError).toHaveAttribute("id", `${gate.gateId}-error`);
    expect(acceptance.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");

    await user.click(acceptance);
    expect(screen.getByRole("alert", { name: gate.acceptedAlertName })).toHaveTextContent(
      gate.acceptedText,
    );

    await gate.disableGate(user);
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: gate.acceptLabel })).not.toBeInTheDocument(),
    );

    await gate.enableGate(user);
    const renewedAcceptance = await screen.findByRole("checkbox", { name: gate.acceptLabel });
    expect(renewedAcceptance).not.toBeChecked();
    await user.click(renewedAcceptance);
    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining(gate.expectedCreate),
      ),
    );
  });

  it("requires plaintext storage consent when the keyring capability is unavailable", async () => {
    const { api } = await renderWithMockApi({ capabilities: { keyringAvailable: false } });
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    expect(
      screen.getByRole("checkbox", {
        name: "I understand and accept plaintext credential storage",
      }),
    ).not.toHaveFocus();
    await fillNewConnectionForm(user, {
      displayName: "Local MinIO",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
    });

    const acceptance = screen.getByRole("checkbox", {
      name: "I understand and accept plaintext credential storage",
    });
    expect(
      screen.getByRole("alert", { name: "Plaintext credential storage required" }),
    ).toHaveTextContent("stores the credentials unencrypted");
    expect(acceptance).toHaveAccessibleDescription(/unencrypted in Bucky's local config file/u);
    await saveNewConnectionForm(user);
    expect(api.createConnection).not.toHaveBeenCalled();
    expect(
      await screen.findByText("Accept plaintext credential storage to save this connection."),
    ).toBeInTheDocument();

    await user.click(acceptance);
    await saveNewConnectionForm(user);
    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({ acceptPlaintextStorage: true }),
      ),
    );
  });

  it("preserves entered credentials after a reactive plaintext-consent rejection", async () => {
    const { api } = await renderWithMockApi();
    vi.mocked(api.createConnection).mockRejectedValueOnce(
      new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
    );
    const user = userEvent.setup();
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Reactive consent",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "AKIA_REACTIVE",
      secretAccessKey: "reactive-secret",
    });
    const save = screen.getByRole("button", { name: "Save connection" });
    save.focus();
    expect(save).toHaveFocus();
    scrollIntoView.mockClear();
    await user.keyboard("{Enter}");

    const acceptance = await screen.findByRole("checkbox", {
      name: "I understand and accept plaintext credential storage",
    });
    await waitFor(() => expect(acceptance).toHaveFocus());
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    expect(screen.getByLabelText("Access key ID")).toHaveValue("AKIA_REACTIVE");
    expect(screen.getByLabelText("Secret access key")).toHaveValue("reactive-secret");
    expect(
      screen.getByRole("alert", { name: "Plaintext credential storage required" }),
    ).toHaveTextContent("Secure storage rejected this save. Nothing was stored");
    expect(screen.queryByRole("alert", { name: "Action failed" })).not.toBeInTheDocument();

    await user.click(acceptance);
    expect(
      screen.getByRole("alert", { name: "Plaintext credential storage accepted" }),
    ).toHaveTextContent("Plaintext credential storage accepted");
  });

  it("saves custom CA bundle paths while leaving skip TLS verification off", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      provider: "minio",
      displayName: "MinIO Lab",
      endpoint: "https://minio.internal.test",
      accessKeyId: "MINIO_ACCESS",
      secretAccessKey: "MINIO_SECRET",
    });
    const customCaBundlePath = screen.getByLabelText("Custom CA bundle path") as HTMLInputElement;
    expect(customCaBundlePath).toHaveAttribute("id", "connection-custom-ca-bundle-path");
    expect(customCaBundlePath.labels?.[0]).toHaveTextContent("Custom CA bundle path");
    expect(customCaBundlePath).toHaveAccessibleDescription(
      "PEM bundle for this HTTPS endpoint; blank uses the system trust store.",
    );
    await user.type(customCaBundlePath, "/etc/ssl/minio-ca.pem");
    await user.type(screen.getByLabelText("Pinned buckets"), "backups\nmedia");

    expect(screen.getByRole("checkbox", { name: "Skip TLS verification" })).not.toBeChecked();
    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "MinIO Lab",
          provider: "minio",
          endpoint: "https://minio.internal.test",
          region: "us-east-1",
          addressing: "path",
          customCaBundlePath: "/etc/ssl/minio-ca.pem",
          skipTlsVerify: false,
          pinnedBuckets: ["backups", "media"],
          secret: expect.objectContaining({
            accessKeyId: "MINIO_ACCESS",
            secretAccessKey: "MINIO_SECRET",
          }),
        }),
      ),
    );
  });

  it("applies new connection snapshots to the sidebar", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    expect(await screen.findByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    await fillNewConnectionForm(user, {
      displayName: "Local MinIO",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
    });

    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Local MinIO",
          endpoint: "https://127.0.0.1:9000",
          region: "us-east-1",
          secret: {
            accessKeyId: "minioadmin",
            secretAccessKey: "minioadmin",
            sessionToken: undefined,
          },
        }),
      ),
    );
    expect(await screen.findByLabelText("Select connection AWS")).toBeInTheDocument();
    const createdConnection = await screen.findByLabelText("Select connection Local MinIO");
    expect(createdConnection).toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 2")).toHaveTextContent("2");
    expect(createdConnection).toHaveTextContent("mini...dmin");
    expect(createdConnection).toHaveAccessibleDescription(
      "Custom S3-compatible · us-east-1 · mini...dmin Not tested",
    );
  });

  it("does not restore stale active tabs after connection save snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = staleSnapshot.config.connections[0]!;
    staleSnapshot.config.connections = [
      ...staleSnapshot.config.connections,
      {
        ...baseConnection,
        id: "conn_local" as ConnectionId,
        displayName: "Local Lab",
        provider: "minio",
        endpoint: "https://minio.local.test",
        region: "us-east-1",
        addressing: "path",
        maskedAccessKeyId: "MINI...TEST",
        pinnedBuckets: [],
        status: "unverified",
      },
    ];
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        createConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      provider: "minio",
      displayName: "Local Lab",
      endpoint: "https://minio.local.test",
      accessKeyId: "MINI_ACCESS",
      secretAccessKey: "mini-secret",
    });
    await saveNewConnectionForm(user);

    await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
    expect(await screen.findByLabelText("Select connection Local Lab")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("submits temporary credential expiration for presign clamping", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Temporary credentials",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      accessKeyId: "AKIA_TEMP",
      secretAccessKey: "secret-temp",
      sessionToken: "session-token",
      sessionExpiresAt: "2026-06-06T12:30:00.000Z",
    });

    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Temporary credentials",
          endpoint: "https://objects.example.test",
          secret: expect.objectContaining({
            accessKeyId: "AKIA_TEMP",
            secretAccessKey: "secret-temp",
            sessionToken: "session-token",
            sessionExpiresAt: "2026-06-06T12:30:00.000Z",
          }),
        }),
      ),
    );
  });

  it("surfaces new connection save failures without closing the form", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        createConnection: vi.fn(async () => {
          throw new Error("Keyring is locked.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await openNewConnectionForm(user);
      await fillNewConnectionForm(user, {
        displayName: "Locked account",
        endpoint: "https://objects.example.test",
        region: "us-east-1",
        accessKeyId: "LOCKED_ACCESS",
        secretAccessKey: "locked-secret",
      });

      await saveNewConnectionForm(user);

      await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
      const dialog = screen.getByRole("dialog", { name: "New Connection" });
      const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(alert).toHaveTextContent("Action failed");
      expect(alert).toHaveTextContent("Connection save failed: Keyring is locked.");
      expect(screen.getByLabelText("Display name")).toHaveValue("Locked account");
      expect(screen.queryByLabelText("Select connection Locked account")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("applies provider template hints without overwriting edited endpoint values", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);

    const provider = screen.getByLabelText("Provider");
    expect(provider).toHaveAccessibleDescription(
      "Use for endpoints that do not match a built-in provider profile. Switching updates only untouched endpoint fields.",
    );
    expect(screen.getByRole("status", { name: "Template application feedback" }).textContent).toBe(
      "",
    );

    await user.selectOptions(provider, "cloudflare-r2");
    expect(provider).toHaveFocus();
    expect(screen.getByLabelText("Endpoint URL")).toHaveValue(
      "https://<account-id>.r2.cloudflarestorage.com",
    );
    expect(screen.getByLabelText("Region")).toHaveValue("auto");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("path");
    expect(provider).toHaveAccessibleDescription(
      "R2 signs with region auto and the account endpoint; path-style is the safest default. Switching updates only untouched endpoint fields.",
    );
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Endpoint URL, Region, and Addressing style. Replace <account-id> in Endpoint URL before saving.",
    );

    await setEndpoint(user, "https://objects.example.test");
    await user.selectOptions(provider, "aws-s3");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://objects.example.test");
    expect(screen.getByLabelText("Region")).toHaveValue("us-east-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Region and Addressing style. Kept Endpoint URL.",
    );
  });

  it("does not overwrite edited region or addressing values when provider changes", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await user.selectOptions(screen.getByLabelText("Provider"), "cloudflare-r2");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "eu-custom-1");
    await user.selectOptions(screen.getByLabelText("Addressing style"), "virtual");

    await user.selectOptions(screen.getByLabelText("Provider"), "minio");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://minio.example.local");
    expect(screen.getByLabelText("Region")).toHaveValue("eu-custom-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Endpoint URL. Kept Region and Addressing style.",
    );

    await setEndpoint(user, "https://objects.example.test");
    await user.selectOptions(screen.getByLabelText("Provider"), "aws-s3");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://objects.example.test");
    expect(screen.getByLabelText("Region")).toHaveValue("eu-custom-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Kept Endpoint URL, Region, and Addressing style.",
    );
  });

  it.each(validationFocusCases)("$name", async (focusCase) => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    if (focusCase.fields) {
      await fillNewConnectionForm(user, focusCase.fields);
    }
    await focusCase.prepare?.(user);

    const target = focusCase.target();
    const viewport = target.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
    const field = target.closest<HTMLElement>('[data-slot="field"]');
    const dialog = screen.getByRole("dialog", { name: "New Connection" });
    expect(viewport).toBeInTheDocument();
    expect(field).toBeInTheDocument();
    viewport!.scrollTop = focusCase.initialScrollTop;
    vi.spyOn(viewport!, "getBoundingClientRect").mockReturnValue(verticalRect(100, 400));
    vi.spyOn(field!, "getBoundingClientRect").mockReturnValue(
      verticalRect(focusCase.fieldRect[0], focusCase.fieldRect[1]),
    );

    await focusCase.submit(user);

    await waitFor(() => expect(target).toHaveFocus());
    focusCase.assertTarget?.(target);
    expect(target).toHaveAttribute("aria-invalid", "true");
    expect(viewport).toHaveProperty("scrollTop", focusCase.expectedScrollTop);
    expect(dialog).toHaveProperty("scrollTop", 0);
    expect(api.createConnection).not.toHaveBeenCalled();
  });
});

function expectGateAbsent(gate: SecurityGateCase): void {
  expect(screen.queryByRole("alert", { name: gate.riskAlertName })).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { name: gate.acceptLabel })).not.toBeInTheDocument();
}

async function setEndpoint(user: UserEvent, endpoint: string): Promise<void> {
  await user.clear(screen.getByLabelText("Endpoint URL"));
  await user.type(screen.getByLabelText("Endpoint URL"), endpoint);
}

async function submitWithFocusedSaveKey(user: UserEvent): Promise<void> {
  const save = screen.getByRole("button", { name: "Save connection" });
  save.focus();
  expect(save).toHaveFocus();
  await user.keyboard("{Enter}");
}

function verticalRect(top: number, bottom: number): DOMRect {
  return {
    bottom,
    height: bottom - top,
    left: 0,
    right: 600,
    top,
    width: 600,
    x: 0,
    y: top,
    toJSON: () => ({}),
  };
}
